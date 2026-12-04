import { consume } from "../economy/wallet";
import type { PracticeReward } from "@arena/domain/schemas";
import type { RequestContext } from "../server/context";
import { HttpError } from "../server/http";
import { grantXp } from "../server/learning";
import { LATENCY_GRACE_MS, TABLE_LIVES, tableScore, WEDGE_TARGET } from "./engine";
import { QUESTION_CATEGORIES, shuffleOptions, toPublic, type ArenaQuestion, type PublicQuestion, type QuestionCategory } from "@arena/domain/arena/questions";
import { questionPool } from "./service";
import { nowIso, nowMs } from "@arena/domain/clock";

export const TABLE_QUESTION_MS = 30_000;
export const WHEEL_SECTORS = [...QUESTION_CATEGORIES, "joker"] as const;
export type WheelSector = (typeof WHEEL_SECTORS)[number];

interface TableState {
  wedges: Record<QuestionCategory, number>;
  lives: number;
  turns: number;
  finished: boolean;
  won: boolean;
  score: number;
  usedIds: string[];
  secondChanceUsed: boolean;
  pendingSecondChance: boolean;
  current: { sector: WheelSector; category: QuestionCategory | null; question: ArenaQuestion | null; servedAt: string | null; removed: number[] } | null;
  last: { correct: boolean; answer: number; explanation: string; category: QuestionCategory; wedgeWon: boolean } | null;
  rewarded: boolean;
}

export interface TableView {
  id: string;
  wedges: Record<QuestionCategory, number>;
  target: number;
  lives: number;
  maxLives: number;
  turns: number;
  finished: boolean;
  won: boolean;
  score: number;
  canSecondChance: boolean;
  current: { sector: WheelSector; category: QuestionCategory | null; question: PublicQuestion | null; deadline: number | null; removed: number[] } | null;
  last: TableState["last"];
  serverNow: number;
  reward: PracticeReward | null;
}

const emptyWedges = () => Object.fromEntries(QUESTION_CATEGORIES.map((c) => [c, 0])) as Record<QuestionCategory, number>;

function toView(id: string, s: TableState, reward: PracticeReward | null = null): TableView {
  return {
    id,
    wedges: s.wedges,
    target: WEDGE_TARGET,
    lives: s.lives,
    maxLives: TABLE_LIVES,
    turns: s.turns,
    finished: s.finished,
    won: s.won,
    score: s.score,
    canSecondChance: s.pendingSecondChance && !s.secondChanceUsed,
    current: s.current
      ? {
          sector: s.current.sector,
          category: s.current.category,
          question: s.current.question ? toPublic(s.current.question) : null,
          deadline: s.current.servedAt ? Date.parse(s.current.servedAt) + TABLE_QUESTION_MS : null,
          removed: s.current.removed,
        }
      : null,
    last: s.last,
    serverNow: nowMs(),
    reward,
  };
}

async function load(ctx: RequestContext, id: string) {
  const record = await ctx.store.getPractice<TableState>(ctx.user.id, id, "table");
  if (!record) throw new HttpError(404, "Partie introuvable");
  return record;
}

export async function startTable(ctx: RequestContext): Promise<TableView> {
  const state: TableState = {
    wedges: emptyWedges(),
    lives: TABLE_LIVES,
    turns: 0,
    finished: false,
    won: false,
    score: 0,
    usedIds: [],
    secondChanceUsed: false,
    pendingSecondChance: false,
    current: null,
    last: null,
    rewarded: false,
  };
  const id = await ctx.store.createPractice(ctx.user.id, "table", { status: "active", level: "intermediaire", meta: {}, data: state });
  return toView(id, state);
}

export async function getTable(ctx: RequestContext, id: string) {
  return toView(id, (await load(ctx, id)).data);
}

async function serveQuestion(ctx: RequestContext, s: TableState, category: QuestionCategory) {
  const pool = (await questionPool(ctx)).filter((q) => q.category === category);
  const target = s.wedges[category] >= 1 ? 2 : 1;
  const fresh = pool.filter((q) => !s.usedIds.includes(q.id));
  const candidates = fresh.length ? fresh : pool;
  const preferred = candidates.filter((q) => (target === 1 ? q.difficulty <= 2 : q.difficulty >= 2));
  const list = preferred.length ? preferred : candidates;
  const question = shuffleOptions(list[Math.floor(Math.random() * list.length)], Math.random);
  s.usedIds.push(question.id);
  s.current = { sector: s.current?.sector ?? category, category, question, servedAt: nowIso(), removed: [] };
}

/** Le serveur tire le secteur de la roue (seuls les quartiers encore incomplets et le joker sont possibles). */
export async function spinTable(ctx: RequestContext, id: string): Promise<TableView> {
  const record = await load(ctx, id);
  const s = record.data;
  if (s.finished) throw new HttpError(409, "La partie est terminée.");
  if (s.current?.question) throw new HttpError(409, "Répondez d'abord à la question en cours.");
  if (s.current?.sector === "joker" && !s.current.category) return toView(id, s);
  const open = QUESTION_CATEGORIES.filter((c) => s.wedges[c] < WEDGE_TARGET);
  const sectors: WheelSector[] = [...open, "joker"];
  const sector = sectors[Math.floor(Math.random() * sectors.length)];
  s.turns++;
  s.pendingSecondChance = false;
  s.current = { sector, category: null, question: null, servedAt: null, removed: [] };
  if (sector !== "joker") await serveQuestion(ctx, s, sector);
  await ctx.store.updatePractice(id, { data: s });
  return toView(id, s);
}

export async function chooseTableCategory(ctx: RequestContext, id: string, category: QuestionCategory): Promise<TableView> {
  const record = await load(ctx, id);
  const s = record.data;
  if (s.current?.sector !== "joker" || s.current.question) throw new HttpError(409, "Le choix libre n'est possible que sur le secteur joker.");
  if (s.wedges[category] >= WEDGE_TARGET) throw new HttpError(409, "Ce quartier est déjà complet.");
  await serveQuestion(ctx, s, category);
  await ctx.store.updatePractice(id, { data: s });
  return toView(id, s);
}

export async function tableJoker(ctx: RequestContext, id: string): Promise<TableView> {
  const record = await load(ctx, id);
  const s = record.data;
  const q = s.current?.question;
  if (!q || !s.current) throw new HttpError(409, "Aucune question en cours.");
  if (s.current.removed.length) return toView(id, s);
  if (!(await consume(ctx.store, ctx.user.id, "joker-5050"))) throw new HttpError(402, "Vous n'avez plus de Joker 50/50. Rendez-vous à la boutique !");
  s.current.removed = [0, 1, 2, 3]
    .filter((i) => i !== q.answer)
    .sort(() => Math.random() - 0.5)
    .slice(0, 2)
    .sort();
  await ctx.store.updatePractice(id, { data: s });
  return toView(id, s);
}

async function finish(ctx: RequestContext, id: string, s: TableState): Promise<PracticeReward | null> {
  s.finished = true;
  s.score = tableScore(s);
  if (s.rewarded) return null;
  s.rewarded = true;
  await ctx.store.updatePractice(id, { status: "completed", data: s, score: s.score, completed: true });
  await ctx.store.atomic(async (tx) => {
    const prev = (await tx.get<{ best: number; games: number; wins: number; name: string; avatar: string; bestAt: string }>("table_scores", ctx.user.id))?.data;
    const better = !prev || s.score > prev.best;
    await tx.put(
      "table_scores",
      ctx.user.id,
      {
        best: better ? s.score : prev!.best,
        bestAt: better ? nowIso() : prev!.bestAt,
        games: (prev?.games ?? 0) + 1,
        wins: (prev?.wins ?? 0) + (s.won ? 1 : 0),
        name: ctx.user.displayName,
        avatar: ctx.user.avatar,
      },
      ctx.user.id,
    );
  });
  return grantXp(ctx, "table_completed", 20 + Math.round(s.score / 15), { score: s.score, won: s.won }, s.won ? 40 : 10);
}

export async function answerTable(ctx: RequestContext, id: string, choice: number | null): Promise<TableView> {
  const record = await load(ctx, id);
  const s = record.data;
  const cur = s.current;
  if (!cur?.question || !cur.category || !cur.servedAt) throw new HttpError(409, "Aucune question en cours.");
  const timeout = nowMs() - Date.parse(cur.servedAt) > TABLE_QUESTION_MS + LATENCY_GRACE_MS;
  const correct = !timeout && choice === cur.question.answer;
  let wedgeWon = false;
  if (correct) {
    s.wedges[cur.category] = Math.min(WEDGE_TARGET, s.wedges[cur.category] + 1);
    wedgeWon = s.wedges[cur.category] === WEDGE_TARGET;
  } else {
    s.lives--;
    s.pendingSecondChance = s.lives >= 0 && !s.secondChanceUsed;
  }
  s.last = { correct, answer: cur.question.answer, explanation: cur.question.explanation, category: cur.category, wedgeWon };
  s.current = null;
  s.won = QUESTION_CATEGORIES.every((c) => s.wedges[c] >= WEDGE_TARGET);
  let reward: PracticeReward | null = null;
  if (s.won || s.lives <= 0) {
    if (s.lives <= 0 && s.pendingSecondChance) {
      // La partie reste suspendue : l'apprenant·e peut encore utiliser une seconde chance.
    } else {
      reward = await finish(ctx, id, s);
    }
  }
  s.score = tableScore(s);
  if (!s.finished) await ctx.store.updatePractice(id, { data: s });
  return toView(id, s, reward);
}

export async function tableSecondChance(ctx: RequestContext, id: string, accept: boolean): Promise<TableView> {
  const record = await load(ctx, id);
  const s = record.data;
  if (!s.pendingSecondChance || s.secondChanceUsed) throw new HttpError(409, "Aucune seconde chance n'est proposée.");
  let reward: PracticeReward | null = null;
  if (accept) {
    if (!(await consume(ctx.store, ctx.user.id, "second-chance"))) throw new HttpError(402, "Vous n'avez pas de Seconde chance. Rendez-vous à la boutique !");
    s.lives++;
    s.secondChanceUsed = true;
    s.pendingSecondChance = false;
  } else {
    s.pendingSecondChance = false;
    if (s.lives <= 0) reward = await finish(ctx, id, s);
  }
  s.score = tableScore(s);
  if (!s.finished) await ctx.store.updatePractice(id, { data: s });
  return toView(id, s, reward);
}

export async function tableLeaderboard(ctx: RequestContext) {
  const docs = await ctx.store.docList<{ best: number; games: number; wins: number; name: string; avatar: string }>("table_scores", { limit: 500 });
  return docs
    .sort((a, b) => b.data.best - a.data.best)
    .slice(0, 20)
    .map((d, i) => ({ rank: i + 1, name: d.data.name, avatar: d.data.avatar, score: d.data.best, games: d.data.games, wins: d.data.wins, isMe: d.id === ctx.user.id }));
}
