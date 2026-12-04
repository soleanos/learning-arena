import { randomInt, randomUUID } from "node:crypto";
import { nowMs } from "@arena/domain/clock";
import { MILLION_LADDER, type MillionJoker, type MillionStatus, type MillionView } from "@arena/domain/arena/million";
import { ArenaQuestionSchema, shuffleOptions, toPublic, type ArenaQuestion } from "@arena/domain/arena/questions";
import type { Level } from "@arena/domain/schemas";
import type { DocTx } from "@arena/db/types";
import { getAi } from "../ai";
import type { RequestContext } from "../server/context";
import { HttpError } from "../server/http";
import { sourceQuestions } from "./service";

type Answer = NonNullable<MillionView["last"]>;
type MillionState = {
  id: string;
  previousId: string | null;
  status: MillionStatus;
  mode: MillionView["mode"];
  preparedAt: number;
  questions: ArenaQuestion[];
  answers: Answer[];
  correctCount: number;
  gain: number;
  removed: number[];
  used: Record<MillionJoker, number | null>;
  audience: { index: number; percentages: number[] } | null;
  expert: { index: number; choice: number } | null;
  error: string | null;
};

const COLLECTION = "million_games";
const PREPARATION_LEASE_MS = 180_000;
const random = () => randomInt(0x1000000) / 0x1000000;
const guaranteed = (correct: number) => correct >= 10 ? MILLION_LADDER[9] : correct >= 5 ? MILLION_LADDER[4] : 0;
const terminal = (status: MillionStatus) => status === "lost" || status === "stopped" || status === "won" || status === "error";

function view(s: MillionState): MillionView {
  const index = s.answers.length;
  return {
    id: s.id, status: s.status, mode: s.mode, total: 15, index,
    correctCount: s.correctCount, gain: s.gain, guaranteed: guaranteed(s.correctCount),
    question: s.status === "playing" ? toPublic(s.questions[index]) : null,
    removed: s.status === "playing" ? [...s.removed] : [],
    jokers: { fifty: s.used.fifty === null, audience: s.used.audience === null, expert: s.used.expert === null },
    audience: s.audience?.index === index && s.status === "playing" ? { label: "Public simulé · avis non garanti", percentages: [...s.audience.percentages] } : null,
    expert: s.expert?.index === index && s.status === "playing" ? { label: "Expert virtuel · avis non garanti", choice: s.expert.choice } : null,
    last: s.answers.at(-1) ?? null,
    error: s.error,
  };
}

async function load(tx: DocTx, ctx: RequestContext, id: string): Promise<MillionState> {
  const doc = await tx.get<MillionState>(COLLECTION, ctx.user.id);
  if (!doc || doc.owner !== ctx.user.id || doc.data.id !== id) throw new HttpError(404, "Partie introuvable.");
  return doc.data;
}

async function update(ctx: RequestContext, id: string, change: (state: MillionState) => void): Promise<MillionView> {
  return ctx.store.atomic(async (tx) => {
    const state = await load(tx, ctx, id);
    change(state);
    await tx.put(COLLECTION, ctx.user.id, state, ctx.user.id);
    return view(state);
  });
}

function active(s: MillionState, index: number): void {
  if (s.status !== "playing") throw new HttpError(409, "Cette partie n'est pas en cours.");
  if (!Number.isInteger(index) || index !== s.answers.length) throw new HttpError(409, "La question a changé. Rechargez la partie.");
}

/** Une seule partie courante par propriétaire : la réservation précède tout appel IA. */
export async function startMillion(ctx: RequestContext, input: { previousId?: string } = {}): Promise<MillionView> {
  const reservation = await ctx.store.atomic(async (tx) => {
    const old = await tx.get<MillionState>(COLLECTION, ctx.user.id);
    const s = old?.data;
    if (s) {
      const stale = s.status === "preparing" && nowMs() - s.preparedAt >= PREPARATION_LEASE_MS;
      if (s.status === "preparing" && !stale) throw new HttpError(409, "Les questions sont en préparation. Reprenez dans quelques instants.");
      if (input.previousId && input.previousId === s.previousId && !stale) return { state: s, generate: false };
      if (!input.previousId && !stale) return { state: s, generate: false };
      if (input.previousId !== s.id && !stale) throw new HttpError(409, "La partie a changé. Rechargez la page.");
      if (!terminal(s.status) && !stale) throw new HttpError(409, "Terminez votre partie avant d'en commencer une autre.");
    } else if (input.previousId) {
      throw new HttpError(404, "Partie introuvable.");
    }
    const state: MillionState = {
      id: randomUUID(), previousId: s?.id ?? null, status: "preparing",
      mode: ctx.llmMode === "litellm" ? "ia" : "demo", preparedAt: nowMs(),
      questions: [], answers: [], correctCount: 0, gain: 0, removed: [],
      used: { fifty: null, audience: null, expert: null }, audience: null, expert: null, error: null,
    };
    await tx.put(COLLECTION, ctx.user.id, state, ctx.user.id);
    return { state, generate: true };
  });
  if (!reservation.generate) return view(reservation.state);
  const id = reservation.state.id;
  try {
    const history = (await ctx.store.docGet<{ seen: string[] }>("arena_question_history", ctx.user.id))?.data.seen ?? [];
    const questions: ArenaQuestion[] = [];
    const seen = new Set<string>();
    const levels: Level[] = ["debutant", "intermediaire", "avance"];
    for (const [levelIndex, level] of levels.entries()) {
      // L'accès direct au service gardé conserve les quotas et ne masque pas ses erreurs.
      const batch = ctx.llmMode === "litellm"
        ? await getAi(ctx.llmMode).generateQuestions({ category: "mix", count: 5, level, avoid: [...questions.map((q) => q.question), ...history.slice(-20)] })
        : await sourceQuestions(ctx, { category: "mix", count: 5, level });
      if (batch.length !== 5) throw new HttpError(502, "Le service de questions n'a pas fourni les 15 questions attendues. Réessayez.");
      for (const raw of batch) {
        const parsed = ArenaQuestionSchema.safeParse(raw);
        if (!parsed.success || parsed.data.difficulty !== levelIndex + 1) {
          throw new HttpError(502, "Le lot de questions est incomplet ou incohérent. Réessayez.");
        }
        const key = parsed.data.question.normalize("NFKC").trim().toLocaleLowerCase("fr").replace(/\s+/g, " ");
        if (seen.has(key)) throw new HttpError(502, "Le lot de questions contient des doublons. Réessayez.");
        seen.add(key);
        questions.push(shuffleOptions(parsed.data, random));
      }
    }
    return await ctx.store.atomic(async (tx) => {
      const state = await load(tx, ctx, id);
      state.questions = questions;
      state.status = "playing";
      if (ctx.llmMode === "litellm") {
        const previous = (await tx.get<{ seen: string[] }>("arena_question_history", ctx.user.id))?.data.seen ?? [];
        await tx.put("arena_question_history", ctx.user.id, { seen: [...previous, ...questions.map((q) => q.question)].slice(-200) }, ctx.user.id);
      }
      await tx.put(COLLECTION, ctx.user.id, state, ctx.user.id);
      return view(state);
    });
  } catch (error) {
    await update(ctx, id, (s) => {
      s.status = "error";
      s.error = "Préparation impossible : le service de questions est indisponible ou a renvoyé un lot invalide. Vous pouvez réessayer.";
    }).catch((saveError: unknown) => {
      console.error("[arena] impossible de conserver l'erreur de préparation du Million Tech", saveError);
    });
    throw error;
  }
}

/** La reprise ne relance jamais l'IA et ne révèle que la question active. */
export async function getMillion(ctx: RequestContext, id?: string): Promise<MillionView | null> {
  const doc = await ctx.store.docGet<MillionState>(COLLECTION, ctx.user.id);
  if (!doc || doc.owner !== ctx.user.id || (id && doc.data.id !== id)) {
    if (id) throw new HttpError(404, "Partie introuvable.");
    return null;
  }
  return view(doc.data);
}

export async function answerMillion(ctx: RequestContext, id: string, input: { index: number; choice: number }): Promise<MillionView> {
  return update(ctx, id, (s) => {
    const previous = s.answers[input.index];
    if (previous) {
      if (previous.choice !== input.choice) throw new HttpError(409, "Vous avez déjà validé une autre réponse.");
      return;
    }
    active(s, input.index);
    if (!Number.isInteger(input.choice) || input.choice < 0 || input.choice > 3 || s.removed.includes(input.choice)) {
      throw new HttpError(400, "Choisissez une réponse encore disponible.");
    }
    const q = s.questions[input.index];
    const correct = q.answer === input.choice;
    s.answers.push({ index: input.index, choice: input.choice, correct, answer: q.answer, explanation: q.explanation, question: q.question, options: [...q.options] });
    if (correct) {
      s.correctCount++;
      s.gain = MILLION_LADDER[s.correctCount - 1];
      if (s.correctCount === 15) s.status = "won";
    } else {
      s.gain = guaranteed(s.correctCount);
      s.status = "lost";
    }
    s.removed = [];
  });
}

export async function stopMillion(ctx: RequestContext, id: string, input: { index: number }): Promise<MillionView> {
  return update(ctx, id, (s) => {
    if (s.status === "stopped" && input.index === s.answers.length) return;
    active(s, input.index);
    s.status = "stopped";
  });
}

function remaining(s: MillionState): number[] {
  return [0, 1, 2, 3].filter((i) => !s.removed.includes(i));
}

function advice(s: MillionState): number {
  const available = remaining(s);
  const answer = s.questions[s.answers.length].answer;
  const wrong = available.filter((i) => i !== answer);
  return randomInt(100) < 65 ? answer : wrong[randomInt(wrong.length)];
}

function percentages(weights: number[], available: number[]): number[] {
  const total = available.reduce((sum, i) => sum + weights[i], 0);
  const values = weights.map((w, i) => available.includes(i) ? Math.floor(w * 100 / total) : 0);
  values[available[0]] += 100 - values.reduce((a, b) => a + b, 0);
  return values;
}

export async function millionJoker(ctx: RequestContext, id: string, input: { index: number; kind: MillionJoker }): Promise<MillionView> {
  return update(ctx, id, (s) => {
    if (!Object.hasOwn(s.used, input.kind)) throw new HttpError(400, "Joker inconnu.");
    if (s.used[input.kind] === input.index) return;
    active(s, input.index);
    if (s.used[input.kind] !== null) throw new HttpError(409, "Ce joker a déjà été utilisé dans cette partie.");
    s.used[input.kind] = input.index;
    if (input.kind === "fifty") {
      const wrong = [0, 1, 2, 3].filter((i) => i !== s.questions[input.index].answer);
      const keep = wrong[randomInt(wrong.length)];
      s.removed = wrong.filter((i) => i !== keep);
      const available = remaining(s);
      if (s.audience?.index === input.index) s.audience.percentages = percentages(s.audience.percentages.map((w) => Math.max(w, 1)), available);
      if (s.expert?.index === input.index && s.removed.includes(s.expert.choice)) s.expert.choice = advice(s);
    } else if (input.kind === "audience") {
      const favorite = advice(s);
      const weights = [0, 1, 2, 3].map((i) => randomInt(5, 25) + (i === favorite ? 35 : 0));
      s.audience = { index: input.index, percentages: percentages(weights, remaining(s)) };
    } else {
      s.expert = { index: input.index, choice: advice(s) };
    }
  });
}
