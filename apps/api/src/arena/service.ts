import { createHash, randomInt, randomUUID } from "node:crypto";
import { getAi } from "../ai";
import { consume, getProfile } from "../economy/wallet";
import { DAILY_THRONE_BASE, DAILY_THRONE_TABLE, deliverReward, drawReward, listRewardNotices, mergeBundles, SEASON_THRONE_BASE, SEASON_THRONE_TABLE } from "../economy/rewards";
import { emitEvent } from "../integrations/webhooks";
import { effectiveEnd, getActiveSeason, type SeasonDoc } from "../seasons/service";
import type { Level, PracticeReward } from "@arena/domain/schemas";
import type { RequestContext } from "../server/context";
import { HttpError } from "../server/http";
import { grantXp } from "../server/learning";
import { COUNTDOWN_MS, LATENCY_GRACE_MS, pointsFor, QUESTION_MS, questionStart, roomCode, roomPhase, type RoomPhase } from "./engine";
import { CATEGORY_META, pickQuestions, QUESTION_BANK, seededRandom, shuffleOptions, shuffleWith, toPublic, type ArenaQuestion, type PublicQuestion, type QuestionCategory } from "@arena/domain/arena/questions";
import { now as clockNow, nowIso, nowMs } from "@arena/domain/clock";

export type ArenaCategory = QuestionCategory | "mix";

/* ------------------------------------------------------------------ */
/* Approvisionnement en questions (IA si disponible, banque sinon)     */
/* ------------------------------------------------------------------ */

async function questionPool(ctx: RequestContext): Promise<ArenaQuestion[]> {
  const pool = await ctx.store.docList<ArenaQuestion>("question_pool", { limit: 600 });
  return [...QUESTION_BANK, ...pool.map((d) => d.data)];
}

export { questionPool };

const random = () => randomInt(0x100000000) / 0x100000000;
const questionText = (text: string) => text.trim().toLocaleLowerCase("fr").replace(/\s+/g, " ");
interface QuestionHistory { seen: string[] }

/** Questions inédites en priorité, avec un niveau comparable et un repli explicite sur la banque. */
export async function sourceQuestions(ctx: RequestContext, input: { category: ArenaCategory; level: Level; count: number }): Promise<ArenaQuestion[]> {
  const pool = await questionPool(ctx);
  const history = (await ctx.store.docGet<QuestionHistory>("arena_question_history", ctx.user.id))?.data.seen ?? [];
  let generated: ArenaQuestion[] = [];
  if (ctx.llmMode === "litellm") {
    try {
      generated = await getAi(ctx.llmMode).generateQuestions({ ...input, avoid: history.slice(-20) });
    } catch (error) {
      console.warn("[arena] questions IA indisponibles, banque utilisée", error instanceof Error ? error.message : error);
    }
  }
  const unique = new Map<string, ArenaQuestion>();
  for (const q of [...generated, ...pool]) {
    if (input.category !== "mix" && q.category !== input.category) continue;
    const text = questionText(q.question);
    if (!unique.has(text)) unique.set(text, q);
  }
  const seen = new Set(history.map(questionText));
  const fresh = new Set(generated.map((q) => questionText(q.question)));
  const difficulty = { debutant: 1, intermediaire: 2, avance: 3 }[input.level];
  const candidates = shuffleWith([...unique.values()], random).sort((a, b) =>
    Math.abs(a.difficulty - difficulty) - Math.abs(b.difficulty - difficulty) ||
    Number(seen.has(questionText(a.question))) - Number(seen.has(questionText(b.question))) ||
    Number(fresh.has(questionText(b.question))) - Number(fresh.has(questionText(a.question))),
  );
  const selected = candidates.slice(0, input.count);
  if (selected.length !== input.count) throw new HttpError(503, "Pas assez de questions distinctes pour cette partie. Réessayez plus tard.");
  for (const q of generated) {
    const id = `pool-${createHash("sha256").update(questionText(q.question)).digest("hex").slice(0, 16)}`;
    await ctx.store.docPut("question_pool", id, { ...q, id });
  }
  await ctx.store.atomic(async (tx) => {
    const previous = (await tx.get<QuestionHistory>("arena_question_history", ctx.user.id))?.data.seen ?? [];
    await tx.put("arena_question_history", ctx.user.id, { seen: [...previous, ...selected.map((q) => q.question)].slice(-200) }, ctx.user.id);
  });
  return selected.sort((a, b) => a.difficulty - b.difficulty).map((q) => shuffleOptions(q, random));
}

/* ------------------------------------------------------------------ */
/* Salles en direct                                                    */
/* ------------------------------------------------------------------ */

interface RoomPlayer {
  name: string;
  avatar: string;
  joinedAt: string;
  score: number;
  answers: Record<string, { choice: number; correct: boolean; points: number }>;
  rewarded: boolean;
  usedJokers?: RoomJokerKind[];
  effect?: { index: number; kind: "freeze" | "slow"; until: number; from: string };
  shieldIndex?: number;
}

export type RoomJokerKind = "freeze" | "slow" | "shield";
const FREEZE_MS = 3_000;
const playerKey = (code: string, id: string) => createHash("sha1").update(`${code}:${id}`).digest("hex").slice(0, 10);

interface RoomDoc {
  code: string;
  hostId: string;
  hostName: string;
  category: ArenaCategory;
  level: Level;
  status: "lobby" | "playing" | "finished";
  questions: ArenaQuestion[];
  startedAt: string | null;
  createdAt: string;
  players: Record<string, RoomPlayer>;
  announced: boolean;
}

export interface RoomView {
  code: string;
  isHost: boolean;
  hostName: string;
  category: ArenaCategory;
  categoryLabel: string;
  level: Level;
  phase: RoomPhase;
  index: number;
  total: number;
  endsAt: number | null;
  serverNow: number;
  question: PublicQuestion | null;
  reveal: { answer: number; explanation: string; distribution: number[] } | null;
  players: { key: string; name: string; avatar: string; score: number; answered: boolean; lastCorrect: boolean | null; isMe: boolean; rank: number; shielded: boolean; attacked: boolean }[];
  me: { joined: boolean; score: number; answered: boolean; choice: number | null; lastPoints: number | null; rank: number | null; jokers: Record<RoomJokerKind, boolean>; effect: RoomPlayer["effect"] | null; shielded: boolean };
  reward: PracticeReward | null;
}

const MAX_PLAYERS = 40;

async function findRoom(ctx: RequestContext, code: string) {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(normalized)) throw new HttpError(404, "Salle introuvable");
  const doc = (await ctx.store.docFind<RoomDoc>("rooms", { code: normalized }, 1))[0];
  if (!doc) throw new HttpError(404, "Salle introuvable. Vérifiez le code.");
  return doc;
}

export async function createRoom(ctx: RequestContext, input: { category: ArenaCategory; level: Level; questionCount: number }) {
  const questions = await sourceQuestions(ctx, { category: input.category, level: input.level, count: input.questionCount });
  let code = roomCode();
  for (let i = 0; i < 5 && (await ctx.store.docFind("rooms", { code }, 1)).length; i++) code = roomCode();
  const id = `room-${code}-${nowMs().toString(36)}`;
  const doc: RoomDoc = {
    code,
    hostId: ctx.user.id,
    hostName: ctx.user.displayName,
    category: input.category,
    level: input.level,
    status: "lobby",
    questions,
    startedAt: null,
    createdAt: nowIso(),
    players: { [ctx.user.id]: { name: ctx.user.displayName, avatar: ctx.user.avatar, joinedAt: nowIso(), score: 0, answers: {}, rewarded: false } },
    announced: false,
  };
  await ctx.store.docPut("rooms", id, doc, ctx.user.id);
  return { code };
}

export async function joinRoom(ctx: RequestContext, code: string) {
  const found = await findRoom(ctx, code);
  await ctx.store.atomic(async (tx) => {
    const room = (await tx.get<RoomDoc>("rooms", found.id))!.data;
    if (room.players[ctx.user.id]) return;
    if (room.status === "finished") throw new HttpError(409, "Cette partie est terminée.");
    if (Object.keys(room.players).length >= MAX_PLAYERS) throw new HttpError(409, "La salle est complète.");
    room.players[ctx.user.id] = { name: ctx.user.displayName, avatar: ctx.user.avatar, joinedAt: nowIso(), score: 0, answers: {}, rewarded: false };
    await tx.put("rooms", found.id, room);
  });
  return getRoomView(ctx, code);
}

export async function startRoom(ctx: RequestContext, code: string) {
  const found = await findRoom(ctx, code);
  await ctx.store.atomic(async (tx) => {
    const room = (await tx.get<RoomDoc>("rooms", found.id))!.data;
    if (room.hostId !== ctx.user.id) throw new HttpError(403, "Seul l'hôte peut lancer la partie.");
    if (room.status !== "lobby") throw new HttpError(409, "La partie a déjà commencé.");
    room.status = "playing";
    room.startedAt = new Date(nowMs() + COUNTDOWN_MS).toISOString();
    await tx.put("rooms", found.id, room);
  });
  return getRoomView(ctx, code);
}

export async function answerRoom(ctx: RequestContext, code: string, input: { index: number; choice: number }) {
  const found = await findRoom(ctx, code);
  await ctx.store.atomic(async (tx) => {
    const room = (await tx.get<RoomDoc>("rooms", found.id))!.data;
    const player = room.players[ctx.user.id];
    if (!player) throw new HttpError(403, "Rejoignez d'abord la salle.");
    const now = nowMs();
    const { phase, index } = roomPhase(room.startedAt, room.questions.length, now);
    if (phase !== "question" && !(phase === "reveal" && index === input.index && now - questionStart(room.startedAt!, index) <= QUESTION_MS + LATENCY_GRACE_MS)) {
      throw new HttpError(409, "Le temps de réponse est écoulé.");
    }
    if (index !== input.index) throw new HttpError(409, "Cette question n'est plus active.");
    if (player.answers[String(index)]) throw new HttpError(409, "Vous avez déjà répondu.");
    if (player.effect?.index === index && player.effect.kind === "freeze" && player.effect.until > now) throw new HttpError(409, "Vous êtes gelé : attendez la fin du gel ou activez votre bouclier.");
    const q = room.questions[index];
    const correct = input.choice === q.answer;
    const final = index === room.questions.length - 1;
    let points = pointsFor(correct, now - questionStart(room.startedAt!, index), final);
    if (correct && player.effect?.index === index && player.effect.kind === "slow") {
      const base = 500 * (final ? 2 : 1);
      points = base + Math.round((points - base) / 2);
    }
    player.answers[String(index)] = { choice: input.choice, correct, points };
    player.score += points;
    await tx.put("rooms", found.id, room);
  });
  return getRoomView(ctx, code);
}

/** Trois jokers gratuits par partie ; une seule attaque reçue par question, jamais cumulée. */
export async function roomJoker(ctx: RequestContext, code: string, input: { index: number; kind: RoomJokerKind; target?: string }) {
  const found = await findRoom(ctx, code);
  await ctx.store.atomic(async (tx) => {
    const room = (await tx.get<RoomDoc>("rooms", found.id))!.data;
    const actor = room.players[ctx.user.id];
    if (!actor) throw new HttpError(403, "Rejoignez d'abord la salle.");
    const now = nowMs();
    const { phase, index, endsAt } = roomPhase(room.startedAt, room.questions.length, now);
    if (phase !== "question" || index !== input.index || actor.answers[String(index)]) throw new HttpError(409, "Utilisez un joker pendant votre question, avant de répondre.");
    if (actor.usedJokers?.includes(input.kind)) throw new HttpError(409, "Ce joker a déjà été utilisé dans cette partie.");
    if (input.kind === "shield") {
      actor.shieldIndex = index;
      if (actor.effect?.index === index) {
        // Garder la trace de l'attaque pour empêcher tout cumul après dissipation.
        actor.effect = { ...actor.effect, until: now, kind: "freeze" };
      }
    } else {
      if (!endsAt || endsAt - now <= FREEZE_MS) throw new HttpError(409, "Trop tard pour attaquer sur cette question.");
      const target = Object.entries(room.players).find(([id]) => playerKey(room.code, id) === input.target);
      if (!target || target[0] === ctx.user.id) throw new HttpError(400, "Choisissez un autre joueur de cette salle.");
      const victim = target[1];
      if (victim.answers[String(index)] || victim.shieldIndex === index || victim.effect?.index === index) throw new HttpError(409, "Ce joueur a déjà répondu, est protégé ou a déjà reçu une attaque.");
      victim.effect = { index, kind: input.kind, until: input.kind === "freeze" ? now + FREEZE_MS : endsAt, from: actor.name };
    }
    actor.usedJokers = [...(actor.usedJokers ?? []), input.kind];
    await tx.put("rooms", found.id, room);
  });
  return getRoomView(ctx, code);
}

export async function getRoomView(ctx: RequestContext, code: string): Promise<RoomView> {
  const found = await findRoom(ctx, code);
  let room = found.data;
  const now = nowMs();
  const timeline = roomPhase(room.startedAt, room.questions.length, now);
  let reward: PracticeReward | null = null;

  if (timeline.phase === "finished" && room.players[ctx.user.id] && !room.players[ctx.user.id].rewarded) {
    let claim: { score: number; rank: number; winner: { id: string; player: RoomPlayer } | null } | null = null;
    room = await ctx.store.atomic(async (tx) => {
      const fresh = (await tx.get<RoomDoc>("rooms", found.id))!.data;
      const me = fresh.players[ctx.user.id];
      if (me && !me.rewarded) {
        me.rewarded = true;
        const ranking = Object.entries(fresh.players).sort((a, b) => b[1].score - a[1].score);
        claim = { score: me.score, rank: ranking.findIndex(([id]) => id === ctx.user.id) + 1, winner: null };
        fresh.status = "finished";
        if (!fresh.announced && ranking[0]) {
          fresh.announced = true;
          claim.winner = { id: ranking[0][0], player: ranking[0][1] };
        }
        await tx.put("rooms", found.id, fresh);
      }
      return fresh;
    });
    if (claim) {
      const c = claim as { score: number; rank: number; winner: { id: string; player: RoomPlayer } | null };
      const extra = c.rank === 1 ? 50 : c.rank === 2 ? 25 : c.rank === 3 ? 10 : 0;
      reward = await grantXp(ctx, "arena_room", 20 + Math.round(c.score / 150), { code: room.code, score: c.score, rank: c.rank }, extra);
      if (c.winner && Object.keys(room.players).length >= 2) {
        const share = (await getProfile(ctx.store, c.winner.id)).shareAchievements;
        emitEvent({
          type: "room.finished",
          title: `🏆 ${share ? `${c.winner.player.avatar} ${c.winner.player.name}` : "Un·e participant·e"} remporte la salle ${room.code}`,
          text: `${Object.keys(room.players).length} joueur·ses · ${room.category === "mix" ? "Culture générale tech" : CATEGORY_META[room.category].label} · ${c.winner.player.score} points`,
          data: { code: room.code, players: Object.keys(room.players).length },
        });
      }
    }
  }

  const { phase, index, endsAt } = timeline;
  const total = room.questions.length;
  const q = room.questions[index];
  const showQuestion = phase === "question" || phase === "reveal" || phase === "finished";
  const revealed = phase === "reveal" || phase === "finished";
  const ranking = Object.entries(room.players).sort((a, b) => b[1].score - a[1].score);
  const me = room.players[ctx.user.id];
  const myAnswer = me?.answers[String(index)];
  const distribution = [0, 1, 2, 3].map((o) => Object.values(room.players).filter((p) => p.answers[String(index)]?.choice === o).length);

  return {
    code: room.code,
    isHost: room.hostId === ctx.user.id,
    hostName: room.hostName,
    category: room.category,
    categoryLabel: room.category === "mix" ? "Culture générale tech" : CATEGORY_META[room.category].label,
    level: room.level,
    phase,
    index,
    total,
    endsAt,
    serverNow: now,
    question: showQuestion && q ? toPublic(q) : null,
    reveal: revealed && q ? { answer: q.answer, explanation: q.explanation, distribution } : null,
    players: ranking.map(([id, p], i) => ({
      key: playerKey(room.code, id),
      name: p.name,
      avatar: p.avatar,
      score: p.score,
      answered: !!p.answers[String(index)],
      lastCorrect: revealed ? (p.answers[String(index)]?.correct ?? false) : null,
      isMe: id === ctx.user.id,
      rank: i + 1,
      shielded: p.shieldIndex === index,
      attacked: p.effect?.index === index,
    })),
    me: {
      joined: !!me,
      score: me?.score ?? 0,
      answered: !!myAnswer,
      choice: myAnswer?.choice ?? null,
      lastPoints: revealed ? (myAnswer?.points ?? 0) : null,
      rank: me ? ranking.findIndex(([id]) => id === ctx.user.id) + 1 : null,
      jokers: { freeze: !me?.usedJokers?.includes("freeze"), slow: !me?.usedJokers?.includes("slow"), shield: !me?.usedJokers?.includes("shield") },
      effect: me?.effect?.index === index && me.effect.until > now ? me.effect : null,
      shielded: me?.shieldIndex === index,
    },
    reward,
  };
}

/* ------------------------------------------------------------------ */
/* Défis en différé : défi du jour, Trône, défis entre collègues       */
/* ------------------------------------------------------------------ */

interface ChallengeDoc {
  kind: "daily" | "throne" | "custom";
  title: string;
  category: ArenaCategory;
  level: Level;
  questions: ArenaQuestion[];
  creatorId: string | null;
  creatorName: string | null;
  code: string | null;
  createdAt: string;
  expiresAt: string | null;
  /** Trône concerné (catégorie pour les trônes classiques, clé dédiée pour les trônes du jour et de saison). */
  throneKey?: string;
}

interface AttemptDoc {
  challengeId: string;
  userId: string;
  name: string;
  avatar: string;
  startedAt: string;
  finishedAt: string | null;
  index: number;
  servedAt: string | null;
  score: number;
  answers: { choice: number | null; correct: boolean; points: number; ms: number }[];
  jokers: Record<string, number[]>;
  rewarded: boolean;
  questions?: ArenaQuestion[];
}

export type ThroneKind = "classic" | "daily" | "season";

export interface ThroneDoc {
  category: ArenaCategory;
  holder: { userId: string; name: string; avatar: string } | null;
  score: number;
  since: string | null;
  defenses: number;
  challengeId: string;
  kind?: ThroneKind;
  /** Fin du règne pour les trônes du jour et de saison : le champion en place à cette date est récompensé. */
  endsAt?: string | null;
  seasonId?: string | null;
  label?: string;
  settled?: boolean;
  outcome?: { name: string; avatar: string; score: number; reward: string } | null;
}

const CHALLENGE_SIZE = 10;
export const THRONE_CATEGORIES: ArenaCategory[] = ["mix", "code", "archi", "data", "security", "devops", "agile"];
const today = () => nowIso().slice(0, 10);
const nextUtcMidnight = () => {
  const d = clockNow();
  d.setUTCHours(24, 0, 0, 0);
  return d.toISOString();
};
const dailyThroneKey = (day = today()) => `daily-throne:${day}`;
const seasonThroneKey = (seasonId: string) => `season-throne:${seasonId}`;
const categoryLabel = (category: ArenaCategory) => (category === "mix" ? "Culture générale tech" : CATEGORY_META[category].label);
const throneKeyOf = (ch: ChallengeDoc) => ch.throneKey ?? ch.category;
const throneLabel = (t: ThroneDoc) => t.label ?? categoryLabel(t.category);
const throneEnded = (t: ThroneDoc, now = nowMs()) => !!t.endsAt && Date.parse(t.endsAt) <= now;

async function loadChallenge(ctx: RequestContext, id: string) {
  const doc = await ctx.store.docGet<ChallengeDoc>("challenges", id);
  if (!doc) throw new HttpError(404, "Défi introuvable");
  if (doc.data.expiresAt && Date.parse(doc.data.expiresAt) < nowMs()) throw new HttpError(410, "Ce défi a expiré.");
  return doc;
}

export async function dailyChallengeId(ctx: RequestContext): Promise<string> {
  const id = `daily-${today()}`;
  if (!(await ctx.store.docGet("challenges", id))) {
    const pool = await questionPool(ctx);
    const questions = pickQuestions(pool, { category: "mix", count: CHALLENGE_SIZE, random: seededRandom(id) });
    const doc: ChallengeDoc = { kind: "daily", title: `Défi du jour · ${clockNow().toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}`, category: "mix", level: "intermediaire", questions, creatorId: null, creatorName: null, code: null, createdAt: nowIso(), expiresAt: null };
    await ctx.store.docPut("challenges", id, doc);
  }
  return id;
}

async function newThroneChallenge(ctx: RequestContext, category: ArenaCategory, key: string = category, label = categoryLabel(category)): Promise<string> {
  // Gabarit de compatibilité : la série privée est générée au début de chaque tentative.
  const questions = pickQuestions(QUESTION_BANK, { category, count: CHALLENGE_SIZE, random });
  const id = `throne-${randomUUID()}`;
  const doc: ChallengeDoc = { kind: "throne", title: `Le Trône · ${label}`, category, level: "avance", questions, creatorId: null, creatorName: null, code: null, createdAt: nowIso(), expiresAt: null, throneKey: key };
  await ctx.store.docPut("challenges", id, doc);
  return id;
}

async function ensureThrone(ctx: RequestContext, key: string, init: Omit<ThroneDoc, "holder" | "score" | "since" | "defenses" | "challengeId">): Promise<ThroneDoc> {
  const existing = await ctx.store.docGet<ThroneDoc>("thrones", key);
  if (existing) return existing.data;
  const challengeId = await newThroneChallenge(ctx, init.category, key, init.label ?? categoryLabel(init.category));
  const throne: ThroneDoc = { ...init, holder: null, score: 0, since: null, defenses: 0, challengeId };
  await ctx.store.atomic(async (tx) => {
    if (!(await tx.get("thrones", key))) await tx.put("thrones", key, throne);
  });
  return (await ctx.store.docGet<ThroneDoc>("thrones", key))!.data;
}

export async function getThrone(ctx: RequestContext, category: ArenaCategory): Promise<ThroneDoc> {
  return ensureThrone(ctx, category, { category, kind: "classic" });
}

/** Trône rattaché à un défi ; la fin d'un Trône de saison suit les dates de la saison, modifiables par les administrateurs. */
async function throneFor(ctx: RequestContext, ch: ChallengeDoc): Promise<ThroneDoc | null> {
  if (ch.kind !== "throne") return null;
  const key = throneKeyOf(ch);
  if (key === ch.category) return getThrone(ctx, ch.category);
  const throne = (await ctx.store.docGet<ThroneDoc>("thrones", key))?.data ?? null;
  if (throne?.kind === "season" && throne.seasonId && !throne.settled) {
    const season = await ctx.store.docGet<SeasonDoc>("seasons", throne.seasonId);
    const endsAt = season ? effectiveEnd(season.data) : throne.endsAt;
    if (endsAt !== throne.endsAt) {
      await ctx.store.atomic(async (tx) => {
        const fresh = (await tx.get<ThroneDoc>("thrones", key))?.data;
        if (fresh && !fresh.settled) await tx.put("thrones", key, { ...fresh, endsAt });
      });
      return { ...throne, endsAt };
    }
  }
  return throne;
}

async function dailyThrone(ctx: RequestContext) {
  return ensureThrone(ctx, dailyThroneKey(), { category: "mix", kind: "daily", endsAt: nextUtcMidnight(), label: "Trône du jour", settled: false });
}

async function seasonThrone(ctx: RequestContext) {
  const season = await getActiveSeason(ctx.store);
  if (!season) return null;
  const key = seasonThroneKey(season.id);
  await ensureThrone(ctx, key, { category: "mix", kind: "season", endsAt: effectiveEnd(season.data), seasonId: season.id, label: `Trône de saison · ${season.data.name}`, settled: false });
  return { key, throne: (await throneFor(ctx, { kind: "throne", category: "mix", throneKey: key } as ChallengeDoc))!, season };
}

/** Récompense le champion encore en place à la fin d'un Trône du jour ou de saison (une seule fois, verrou `settled`). */
export async function settleExpiredThrones(store: RequestContext["store"]) {
  const open = await store.docFind<ThroneDoc>("thrones", { settled: false }, 200);
  const now = nowMs();
  for (const doc of open) {
    let endsAt = doc.data.endsAt ?? null;
    if (doc.data.kind === "season" && doc.data.seasonId) {
      const season = await store.docGet<SeasonDoc>("seasons", doc.data.seasonId);
      if (season) endsAt = effectiveEnd(season.data);
    }
    if (!endsAt || Date.parse(endsAt) > now) continue;
    const claimed = await store.atomic(async (tx) => {
      const fresh = (await tx.get<ThroneDoc>("thrones", doc.id))?.data;
      if (!fresh || fresh.settled) return null;
      await tx.put("thrones", doc.id, { ...fresh, endsAt, settled: true });
      return fresh;
    });
    if (!claimed?.holder) continue;
    const isSeason = claimed.kind === "season";
    const bundle = isSeason ? mergeBundles(SEASON_THRONE_BASE, drawReward(SEASON_THRONE_TABLE)) : mergeBundles(DAILY_THRONE_BASE, drawReward(DAILY_THRONE_TABLE));
    const label = throneLabel(claimed);
    const notice = await deliverReward(
      store,
      claimed.holder.userId,
      `throne:${doc.id}`,
      isSeason ? "throne-season" : "throne-daily",
      `👑 ${label} : vous l'avez gardé jusqu'au bout !`,
      `${claimed.score} points, ${claimed.defenses} défense${claimed.defenses > 1 ? "s" : ""} réussie${claimed.defenses > 1 ? "s" : ""}.`,
      bundle,
    );
    const summary = notice ? [notice.gems ? `${notice.gems} 💎` : null, ...notice.items.map((i) => `${i.preview.length <= 4 ? `${i.preview} ` : ""}${i.name}${i.qty > 1 ? ` ×${i.qty}` : ""}`)].filter(Boolean).join(" + ") : "";
    await store.atomic(async (tx) => {
      const fresh = (await tx.get<ThroneDoc>("thrones", doc.id))!.data;
      await tx.put("thrones", doc.id, { ...fresh, outcome: { name: claimed.holder!.name, avatar: claimed.holder!.avatar, score: claimed.score, reward: summary } });
    });
    const share = (await getProfile(store, claimed.holder.userId)).shareAchievements;
    emitEvent({
      type: "throne.reward",
      title: `👑 ${share ? `${claimed.holder.avatar} ${claimed.holder.name}` : "Un·e champion·ne"} garde le ${label} jusqu'au bout`,
      text: `Règne conclu avec ${claimed.score} points et ${claimed.defenses} défense(s). Récompense : ${summary || "—"}.`,
      data: { throne: doc.id, kind: claimed.kind, score: claimed.score },
    });
  }
}

async function throneStatusFor(ctx: RequestContext, challengeId: string) {
  const attempt = await ctx.store.docGet<AttemptDoc>("attempts", `${challengeId}:${ctx.user.id}`);
  return attempt ? (attempt.data.finishedAt ? "finished" : "playing") : "none";
}

export async function listThrones(ctx: RequestContext) {
  return Promise.all(
    THRONE_CATEGORIES.map(async (category) => {
      const throne = await getThrone(ctx, category);
      return {
        ...throne,
        key: category,
        kind: "classic" as ThroneKind,
        category,
        label: categoryLabel(category),
        emoji: category === "mix" ? "👑" : CATEGORY_META[category].emoji,
        isMine: throne.holder?.userId === ctx.user.id,
        holder: throne.holder ? { name: throne.holder.name, avatar: throne.holder.avatar } : null,
        myStatus: await throneStatusFor(ctx, throne.challengeId),
      };
    }),
  );
}

const yesterday = () => new Date(nowMs() - 86_400_000).toISOString().slice(0, 10);

/** Trônes à durée limitée : Trône du jour (jusqu'à minuit UTC) et Trône de saison (jusqu'à la fin de la saison). */
export async function listSpecialThrones(ctx: RequestContext) {
  await settleExpiredThrones(ctx.store);
  const view = async (key: string, throne: ThroneDoc, emoji: string, rewardHint: string) => ({
    key,
    kind: throne.kind ?? "classic",
    label: throneLabel(throne),
    emoji,
    holder: throne.holder ? { name: throne.holder.name, avatar: throne.holder.avatar } : null,
    isMine: throne.holder?.userId === ctx.user.id,
    score: throne.score,
    defenses: throne.defenses,
    since: throne.since,
    challengeId: throne.challengeId,
    endsAt: throne.endsAt ?? null,
    ended: throneEnded(throne),
    myStatus: await throneStatusFor(ctx, throne.challengeId),
    rewardHint,
  });
  const daily = await dailyThrone(ctx);
  const season = await seasonThrone(ctx);
  const previousDaily = (await ctx.store.docGet<ThroneDoc>("thrones", dailyThroneKey(yesterday())))?.data.outcome ?? null;
  return {
    daily: await view(dailyThroneKey(), daily, "☀️", "50 💎 + un tirage surprise (gemmes, booster, jokers, gel de série, titre exclusif…)"),
    season: season ? { ...(await view(season.key, season.throne, "🏰", "300 💎 + titre « Monarque de saison » + un tirage (cadre du Trône, boosters Prestige…)")), seasonName: season.season.data.name } : null,
    previousDaily,
    rewards: (await listRewardNotices(ctx.store, ctx.user.id, 10)).filter((n) => n.source !== "season"),
  };
}

export async function createCustomChallenge(ctx: RequestContext, input: { category: ArenaCategory; level: Level; title: string }) {
  const questions = await sourceQuestions(ctx, { category: input.category, level: input.level, count: CHALLENGE_SIZE });
  const code = roomCode();
  const id = `custom-${code}-${nowMs().toString(36)}`;
  const doc: ChallengeDoc = {
    kind: "custom",
    title: input.title,
    category: input.category,
    level: input.level,
    questions,
    creatorId: ctx.user.id,
    creatorName: ctx.user.displayName,
    code,
    createdAt: nowIso(),
    expiresAt: new Date(nowMs() + 7 * 86_400_000).toISOString(),
  };
  await ctx.store.docPut("challenges", id, doc, ctx.user.id);
  return { id, code };
}

export async function findChallengeByCode(ctx: RequestContext, code: string) {
  const doc = (await ctx.store.docFind<ChallengeDoc>("challenges", { code: code.trim().toUpperCase() }, 1))[0];
  if (!doc) throw new HttpError(404, "Aucun défi ne correspond à ce code.");
  return { id: doc.id };
}

async function challengeLeaderboard(ctx: RequestContext, challengeId: string) {
  const attempts = await ctx.store.docFind<AttemptDoc>("attempts", { challengeId }, 500);
  return attempts
    .map((a) => a.data)
    .filter((a) => a.finishedAt)
    .sort((a, b) => b.score - a.score || Date.parse(a.finishedAt!) - Date.parse(b.finishedAt!))
    .slice(0, 50)
    .map((a, i) => ({ rank: i + 1, name: a.name, avatar: a.avatar, score: a.score, correct: a.answers.filter((x) => x.correct).length, isMe: a.userId === ctx.user.id }));
}

export async function getChallengeView(ctx: RequestContext, id: string) {
  const { data: ch } = await loadChallenge(ctx, id);
  const attempt = (await ctx.store.docGet<AttemptDoc>("attempts", `${id}:${ctx.user.id}`))?.data ?? null;
  const throne = await throneFor(ctx, ch);
  return {
    id,
    kind: ch.kind,
    title: ch.title,
    category: ch.category,
    categoryLabel: categoryLabel(ch.category),
    level: ch.level,
    questionCount: ch.questions.length,
    code: ch.code,
    creatorName: ch.creatorName,
    expiresAt: ch.expiresAt,
    questionSeconds: QUESTION_MS / 1000,
    attempt: attempt
      ? { status: attempt.finishedAt ? "finished" : "playing", index: attempt.index, score: attempt.score, answers: attempt.answers.map((a) => ({ correct: a.correct, points: a.points })) }
      : { status: "none", index: 0, score: 0, answers: [] },
    throne:
      throne && throne.challengeId === id
        ? { holder: throne.holder ? { name: throne.holder.name, avatar: throne.holder.avatar } : null, score: throne.score, defenses: throne.defenses, since: throne.since, kind: throne.kind ?? "classic", label: throneLabel(throne), endsAt: throne.endsAt ?? null, ended: throneEnded(throne) }
        : null,
    isThroneCurrent: !throne || throne.challengeId === id,
    leaderboard: await challengeLeaderboard(ctx, id),
  };
}

/** Sert la question courante ; un rechargement de page ne remet pas le chronomètre à zéro. */
export async function nextChallengeQuestion(ctx: RequestContext, id: string) {
  const { data: ch } = await loadChallenge(ctx, id);
  if (ch.kind === "throne") {
    const throne = await throneFor(ctx, ch);
    if (!throne || throne.challengeId !== id) throw new HttpError(410, "Le Trône a changé de champion : un nouveau défi vous attend.");
    if (throneEnded(throne)) throw new HttpError(410, "Ce trône est clos : le règne est terminé.");
    if (throne.holder?.userId === ctx.user.id) throw new HttpError(409, "Vous occupez déjà ce trône : défendez-le en laissant les autres vous défier !");
  }
  const key = `${id}:${ctx.user.id}`;
  const existing = await ctx.store.docGet<AttemptDoc>("attempts", key);
  const questions = ch.kind === "throne" && !existing
    ? await sourceQuestions(ctx, { category: ch.category, level: ch.level, count: ch.questions.length })
    : undefined;
  return ctx.store.atomic(async (tx) => {
    if (ch.kind === "throne") {
      const current = (await tx.get<ThroneDoc>("thrones", throneKeyOf(ch)))?.data;
      if (!current || current.challengeId !== id || throneEnded(current)) throw new HttpError(410, "Le Trône a changé ou est clos : revenez à l'arène.");
    }
    const attempt: AttemptDoc = (await tx.get<AttemptDoc>("attempts", key))?.data ?? {
      challengeId: id,
      userId: ctx.user.id,
      name: ctx.user.displayName,
      avatar: ctx.user.avatar,
      startedAt: nowIso(),
      finishedAt: null,
      index: 0,
      servedAt: null,
      score: 0,
      answers: [],
      jokers: {},
      rewarded: false,
      ...(questions ? { questions } : {}),
    };
    if (attempt.finishedAt) throw new HttpError(409, "Vous avez déjà joué ce défi : une seule tentative par personne.");
    if (!attempt.servedAt) attempt.servedAt = nowIso();
    await tx.put("attempts", key, attempt, ctx.user.id);
    const series = attempt.questions ?? ch.questions;
    const q = series[attempt.index];
    return {
      index: attempt.index,
      total: series.length,
      question: toPublic(q),
      deadline: Date.parse(attempt.servedAt) + QUESTION_MS,
      serverNow: nowMs(),
      removed: attempt.jokers[String(attempt.index)] ?? [],
      score: attempt.score,
    };
  });
}

export async function challengeJoker(ctx: RequestContext, id: string) {
  const { data: ch } = await loadChallenge(ctx, id);
  const key = `${id}:${ctx.user.id}`;
  const attempt = (await ctx.store.docGet<AttemptDoc>("attempts", key))?.data;
  if (!attempt || attempt.finishedAt || !attempt.servedAt) throw new HttpError(409, "Aucune question en cours.");
  if (attempt.jokers[String(attempt.index)]) return { removed: attempt.jokers[String(attempt.index)] };
  if (!(await consume(ctx.store, ctx.user.id, "joker-5050"))) throw new HttpError(402, "Vous n'avez plus de Joker 50/50. Rendez-vous à la boutique !");
  const q = (attempt.questions ?? ch.questions)[attempt.index];
  const wrong = [0, 1, 2, 3].filter((i) => i !== q.answer);
  const removed = wrong.sort(() => Math.random() - 0.5).slice(0, 2).sort();
  await ctx.store.atomic(async (tx) => {
    const fresh = (await tx.get<AttemptDoc>("attempts", key))!.data;
    fresh.jokers[String(fresh.index)] = removed;
    await tx.put("attempts", key, fresh, ctx.user.id);
  });
  return { removed };
}

export async function answerChallenge(ctx: RequestContext, id: string, input: { index: number; choice: number | null }) {
  const { data: ch } = await loadChallenge(ctx, id);
  const key = `${id}:${ctx.user.id}`;
  const outcome = await ctx.store.atomic(async (tx) => {
    const attempt = (await tx.get<AttemptDoc>("attempts", key))?.data;
    if (!attempt || !attempt.servedAt || attempt.finishedAt) throw new HttpError(409, "Aucune question en cours.");
    if (attempt.index !== input.index) throw new HttpError(409, "Cette question a déjà été traitée.");
    const elapsed = nowMs() - Date.parse(attempt.servedAt);
    const timeout = elapsed > QUESTION_MS + LATENCY_GRACE_MS;
    const series = attempt.questions ?? ch.questions;
    const q = series[attempt.index];
    const choice = timeout ? null : input.choice;
    const correct = choice === q.answer;
    const points = pointsFor(correct, elapsed, attempt.index === series.length - 1);
    attempt.answers.push({ choice, correct, points, ms: Math.min(elapsed, QUESTION_MS) });
    attempt.score += points;
    attempt.index++;
    attempt.servedAt = null;
    const finished = attempt.index >= series.length;
    if (finished) attempt.finishedAt = nowIso();
    await tx.put("attempts", key, attempt, ctx.user.id);
    return { correct, timeout, points, answer: q.answer, explanation: q.explanation, score: attempt.score, finished, attempt };
  });

  let reward: PracticeReward | null = null;
  let throneTaken = false;
  if (outcome.finished) {
    const correctCount = outcome.attempt.answers.filter((a) => a.correct).length;
    if (ch.kind === "throne") throneTaken = await settleThrone(ctx, id, ch, outcome.score);
    const kindBonus = ch.kind === "throne" && throneTaken ? 80 : ch.kind === "daily" ? 15 : 0;
    reward = await grantXp(ctx, "arena_challenge", 15 + correctCount * 4, { challengeId: id, kind: ch.kind, score: outcome.score }, kindBonus);
  }
  const { attempt: _attempt, ...rest } = outcome;
  return { ...rest, reward, throneTaken };
}

/** Règle du Trône : battre le score du champion en place pour prendre sa place ; sinon, le champion gagne une défense. */
async function settleThrone(ctx: RequestContext, challengeId: string, ch: ChallengeDoc, score: number): Promise<boolean> {
  const key = throneKeyOf(ch);
  const current = await throneFor(ctx, ch);
  if (!current || throneEnded(current)) return false;
  const result = await ctx.store.atomic(async (tx) => {
    const throne = (await tx.get<ThroneDoc>("thrones", key))?.data;
    if (!throne || throne.challengeId !== challengeId || throne.settled) return { taken: false, previous: null as ThroneDoc["holder"], throne: null as ThroneDoc | null };
    if (!throne.holder || score > throne.score) {
      const previous = throne.holder;
      const nextId = `throne-${randomUUID()}`;
      await tx.put("challenges", nextId, { ...ch, createdAt: nowIso() });
      const next: ThroneDoc = { ...throne, holder: { userId: ctx.user.id, name: ctx.user.displayName, avatar: ctx.user.avatar }, score, since: nowIso(), defenses: 0, challengeId: nextId };
      await tx.put("thrones", key, next);
      return { taken: true, previous, throne: next };
    }
    await tx.put("thrones", key, { ...throne, defenses: throne.defenses + 1 });
    return { taken: false, previous: null, throne: null };
  });
  if (result.taken && result.throne) {
    const label = throneLabel(result.throne);
    const share = (await getProfile(ctx.store, ctx.user.id)).shareAchievements;
    emitEvent({
      type: "throne.taken",
      title: `👑 ${share ? `${ctx.user.avatar} ${ctx.user.displayName}` : "Un·e challenger"} prend le ${label.startsWith("Trône") ? label : `Trône « ${label} »`}`,
      text: result.previous ? `Avec ${score} points, le champion précédent est détrôné. Qui veut prendre sa place ?` : `Premier champion du Trône avec ${score} points. Qui veut prendre sa place ?`,
      facts: [
        { title: "Trône", value: label },
        { title: "Score", value: String(score) },
      ],
      data: { category: ch.category, throne: key, score },
    });
  }
  return result.taken;
}

export async function listMyChallenges(ctx: RequestContext) {
  const mine = await ctx.store.docList<ChallengeDoc>("challenges", { owner: ctx.user.id, limit: 20 });
  const played = await ctx.store.docList<AttemptDoc>("attempts", { owner: ctx.user.id, limit: 30 });
  const playedChallenges = await Promise.all(played.map((a) => ctx.store.docGet<ChallengeDoc>("challenges", a.data.challengeId)));
  return {
    created: mine.map((d) => ({ id: d.id, title: d.data.title, code: d.data.code, category: d.data.category, expiresAt: d.data.expiresAt, createdAt: d.createdAt })),
    played: played
      .map((a, i) => ({ id: a.data.challengeId, title: playedChallenges[i]?.data.title ?? "Défi", kind: playedChallenges[i]?.data.kind ?? "custom", score: a.data.score, finished: !!a.data.finishedAt, at: a.data.startedAt }))
      .filter((x) => x.kind !== "throne" || x.finished),
  };
}

export async function dailyLeaderboard(ctx: RequestContext) {
  return challengeLeaderboard(ctx, await dailyChallengeId(ctx));
}
