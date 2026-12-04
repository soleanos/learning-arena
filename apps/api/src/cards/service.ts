import { randomUUID } from "node:crypto";
import { z } from "zod";
import { consume, credit, getProfile } from "../economy/wallet";
import { emitEvent } from "../integrations/webhooks";
import type { PracticeReward } from "@arena/domain/schemas";
import type { RequestContext } from "../server/context";
import { HttpError } from "../server/http";
import { grantXp } from "../server/learning";
import { CARDS, CARDS_BY_ID, drawCard, drawPack, MASTERY_REWARDS, RARITY_META, STATS, type ConceptCard, type Rarity, type StatKey } from "@arena/domain/cards/catalog";
import { buildCardQuiz, type QuizQuestion } from "@arena/domain/cards/quiz";
import { nowIso, nowMs } from "@arena/domain/clock";

interface CollectionDoc {
  cards: Record<string, number>;
  /** Cartes dont le concept a été validé par le quiz de maîtrise (date ISO). Acquis définitivement. */
  mastered?: Record<string, string>;
  /** Délai avant une nouvelle tentative de quiz après un échec. */
  quizLockedUntil?: Record<string, string>;
  dailyClaimedOn: string | null;
  boostersOpened: number;
  battles: { date: string; rewarded: number };
  name: string;
  avatar: string;
}

interface QuizDoc {
  userId: string;
  cardId: string;
  questions: QuizQuestion[];
  answers: number[];
  status: "active" | "passed" | "failed";
  createdAt: string;
}

export const QuizAnswerSchema = z.object({ index: z.number().int().min(0).max(10), choice: z.number().int().min(0).max(10) });

const QUIZ_RETRY_SECONDS = 30;
const QUIZ_TTL_MS = 30 * 60_000;

interface TradeDoc {
  fromUserId: string;
  fromName: string;
  fromAvatar: string;
  toUserId: string | null;
  toName: string | null;
  offerCardId: string;
  requestCardId: string;
  status: "open" | "accepted" | "declined" | "cancelled";
  createdAt: string;
  resolvedAt: string | null;
}

export const TradeRequestSchema = z.object({
  offerCardId: z.string().max(40),
  requestCardId: z.string().max(40),
  toUserName: z.string().trim().max(40).nullish(),
});

const today = () => nowIso().slice(0, 10);
const DAILY_BATTLE_REWARDS = 5;

function emptyCollection(ctx: RequestContext): CollectionDoc {
  return { cards: {}, dailyClaimedOn: null, boostersOpened: 0, battles: { date: today(), rewarded: 0 }, name: ctx.user.displayName, avatar: ctx.user.avatar };
}

async function addCards(ctx: RequestContext, cards: ConceptCard[], opened: boolean, daily = false) {
  const result = await ctx.store.atomic(async (tx) => {
    const col = (await tx.get<CollectionDoc>("collections", ctx.user.id))?.data ?? emptyCollection(ctx);
    if (daily && col.dailyClaimedOn === today()) throw new HttpError(409, "Le booster quotidien a déjà été ouvert aujourd'hui. Revenez demain !");
    const fresh = cards.map((c) => !col.cards[c.id]);
    for (const c of cards) col.cards[c.id] = (col.cards[c.id] ?? 0) + 1;
    if (opened) col.boostersOpened++;
    if (daily) col.dailyClaimedOn = today();
    col.name = ctx.user.displayName;
    col.avatar = ctx.user.avatar;
    await tx.put("collections", ctx.user.id, col, ctx.user.id);
    return { fresh, mastered: cards.map((c) => Boolean(col.mastered?.[c.id])) };
  });
  const legendary = cards.find((c) => c.rarity === "legendaire");
  if (legendary && (await getProfile(ctx.store, ctx.user.id)).shareAchievements) {
    emitEvent({ type: "card.legendary", title: `✨ ${ctx.user.avatar} ${ctx.user.displayName} obtient une carte légendaire`, text: `« ${legendary.name} » — ${legendary.definition}`, data: { userId: ctx.user.id, card: legendary.id } });
  }
  return cards.map((c, i) => ({ ...c, isNew: result.fresh[i], mastered: result.mastered[i] }));
}

export async function getCollection(ctx: RequestContext) {
  const col = (await ctx.store.docGet<CollectionDoc>("collections", ctx.user.id))?.data ?? emptyCollection(ctx);
  const owned = Object.values(col.cards).filter((n) => n > 0).length;
  const mastered = Object.fromEntries(Object.entries(col.mastered ?? {}).filter(([id]) => CARDS_BY_ID.has(id)));
  const masteredCount = Object.keys(mastered).length;
  return {
    cards: col.cards,
    mastered,
    owned,
    masteredCount,
    total: CARDS.length,
    completion: Math.round((owned / CARDS.length) * 100),
    mastery: Math.round((masteredCount / CARDS.length) * 100),
    toMaster: Object.entries(col.cards).filter(([id, n]) => n > 0 && !mastered[id]).length,
    dailyAvailable: col.dailyClaimedOn !== today(),
    boostersOpened: col.boostersOpened,
    battleRewardsLeft: Math.max(0, DAILY_BATTLE_REWARDS - (col.battles.date === today() ? col.battles.rewarded : 0)),
  };
}

export async function claimDailyBooster(ctx: RequestContext) {
  return { cards: await addCards(ctx, [drawCard(), drawCard(), drawCard()], false, true) };
}

/** Boosters achetables : article de boutique consommé et rareté minimale garantie. */
export const BOOSTER_KINDS = {
  standard: { item: "card-booster", guaranteed: "rare" },
  prestige: { item: "card-booster-prestige", guaranteed: "epique" },
  festive: { item: "card-booster-festive", guaranteed: "epique" },
} as const satisfies Record<string, { item: string; guaranteed: Rarity }>;
export type BoosterKind = keyof typeof BOOSTER_KINDS;

export async function openBooster(ctx: RequestContext, kind: BoosterKind = "standard") {
  const { item, guaranteed } = BOOSTER_KINDS[kind];
  if (!(await consume(ctx.store, ctx.user.id, item))) throw new HttpError(402, "Aucun booster de ce type disponible : achetez-en un dans la boutique.");
  return { cards: await addCards(ctx, drawPack(5, Math.random, guaranteed), true) };
}

export async function recycleDuplicates(ctx: RequestContext, cardId: string, quantity: number) {
  const card = CARDS_BY_ID.get(cardId);
  if (!card) throw new HttpError(404, "Carte inconnue");
  const removed = await ctx.store.atomic(async (tx) => {
    const col = (await tx.get<CollectionDoc>("collections", ctx.user.id))?.data;
    const owned = col?.cards[cardId] ?? 0;
    const n = Math.min(quantity, owned - 1);
    if (!col || n <= 0) throw new HttpError(409, "Seuls les doublons peuvent être recyclés (vous gardez toujours un exemplaire).");
    col.cards[cardId] = owned - n;
    await tx.put("collections", ctx.user.id, col, ctx.user.id);
    return n;
  });
  const coins = removed * RARITY_META[card.rarity].recycle;
  const wallet = await credit(ctx.store, ctx.user.id, coins, `Recyclage : ${card.name} ×${removed}`, card.id);
  return { recycled: removed, coins, balance: wallet.balance };
}

/* ------------------------------------------------------------------ */
/* Maîtrise : quiz de validation du concept                            */
/* ------------------------------------------------------------------ */

const publicQuestion = (q: QuizQuestion) => ({ kind: q.kind, prompt: q.prompt, options: q.options });

export async function startCardQuiz(ctx: RequestContext, cardId: string) {
  const card = CARDS_BY_ID.get(cardId);
  if (!card) throw new HttpError(404, "Carte inconnue");
  const col = (await ctx.store.docGet<CollectionDoc>("collections", ctx.user.id))?.data;
  if (col?.mastered?.[cardId]) throw new HttpError(409, "Vous maîtrisez déjà cette carte.");
  if (!col?.cards[cardId]) throw new HttpError(409, "Obtenez d'abord cette carte pour pouvoir la maîtriser.");
  const lockedUntil = col.quizLockedUntil?.[cardId];
  if (lockedUntil && Date.parse(lockedUntil) > nowMs()) {
    const seconds = Math.ceil((Date.parse(lockedUntil) - nowMs()) / 1000);
    throw new HttpError(429, `Relisez la carte : nouvelle tentative possible dans ${seconds} s.`);
  }
  const id = randomUUID();
  const quiz: QuizDoc = { userId: ctx.user.id, cardId, questions: buildCardQuiz(card), answers: [], status: "active", createdAt: nowIso() };
  await ctx.store.docPut("card-quizzes", id, quiz, ctx.user.id);
  return { id, card, questions: quiz.questions.map(publicQuestion), reward: MASTERY_REWARDS[card.rarity] };
}

export async function answerCardQuiz(ctx: RequestContext, quizId: string, input: z.infer<typeof QuizAnswerSchema>) {
  const outcome = await ctx.store.atomic(async (tx) => {
    const doc = await tx.get<QuizDoc>("card-quizzes", quizId);
    const quiz = doc?.data;
    if (!quiz || quiz.userId !== ctx.user.id) throw new HttpError(404, "Quiz introuvable");
    if (quiz.status !== "active") throw new HttpError(409, "Ce quiz est terminé : relancez-en un nouveau.");
    if (nowMs() - Date.parse(quiz.createdAt) > QUIZ_TTL_MS) throw new HttpError(410, "Ce quiz a expiré : relancez-en un nouveau.");
    if (input.index !== quiz.answers.length) throw new HttpError(409, "Répondez aux questions dans l'ordre.");
    const question = quiz.questions[input.index];
    if (input.choice >= question.options.length) throw new HttpError(400, "Choix invalide");
    const correct = input.choice === question.answer;
    quiz.answers.push(input.choice);
    const done = !correct || quiz.answers.length === quiz.questions.length;
    let newlyMastered = false;
    if (done) {
      quiz.status = correct ? "passed" : "failed";
      const col = (await tx.get<CollectionDoc>("collections", ctx.user.id))?.data;
      if (col) {
        if (correct && !col.mastered?.[quiz.cardId]) {
          col.mastered = { ...col.mastered, [quiz.cardId]: nowIso() };
          newlyMastered = true;
        }
        if (!correct) col.quizLockedUntil = { ...col.quizLockedUntil, [quiz.cardId]: new Date(nowMs() + QUIZ_RETRY_SECONDS * 1000).toISOString() };
        else if (col.quizLockedUntil) delete col.quizLockedUntil[quiz.cardId];
        await tx.put("collections", ctx.user.id, col, ctx.user.id);
      }
    }
    await tx.put("card-quizzes", quizId, quiz, ctx.user.id);
    return { cardId: quiz.cardId, correct, correctChoice: question.answer, done, passed: done && correct, newlyMastered, remaining: quiz.questions.length - quiz.answers.length };
  });
  const card = CARDS_BY_ID.get(outcome.cardId)!;
  let reward: PracticeReward | null = null;
  if (outcome.newlyMastered) {
    const r = MASTERY_REWARDS[card.rarity];
    reward = await grantXp(ctx, "card_mastered", r.xp, { card: card.id }, r.coins);
  }
  return {
    correct: outcome.correct,
    correctChoice: outcome.correctChoice,
    explanation: { definition: card.definition, tip: card.tip },
    done: outcome.done,
    passed: outcome.passed,
    mastered: outcome.passed,
    remaining: outcome.remaining,
    retryInSeconds: outcome.done && !outcome.passed ? QUIZ_RETRY_SECONDS : null,
    reward,
  };
}

/* ------------------------------------------------------------------ */
/* Échanges                                                            */
/* ------------------------------------------------------------------ */

export async function createTrade(ctx: RequestContext, input: z.infer<typeof TradeRequestSchema>) {
  if (!CARDS_BY_ID.has(input.offerCardId) || !CARDS_BY_ID.has(input.requestCardId)) throw new HttpError(404, "Carte inconnue");
  if (input.offerCardId === input.requestCardId) throw new HttpError(400, "Proposez une carte différente de celle demandée.");
  const col = (await ctx.store.docGet<CollectionDoc>("collections", ctx.user.id))?.data;
  if (!col?.cards[input.offerCardId]) throw new HttpError(409, "Vous ne possédez pas la carte proposée.");
  let to: { id: string; name: string } | null = null;
  if (input.toUserName) {
    const matches = await ctx.store.searchUsers(input.toUserName, 5);
    const exact = matches.find((u) => u.displayName.toLowerCase() === input.toUserName!.toLowerCase()) ?? (matches.length === 1 ? matches[0] : null);
    if (!exact) throw new HttpError(404, "Destinataire introuvable : saisissez son pseudo exact.");
    if (exact.id === ctx.user.id) throw new HttpError(400, "Vous ne pouvez pas échanger avec vous-même.");
    to = { id: exact.id, name: exact.displayName };
  }
  const open = await ctx.store.docFind<TradeDoc>("trades", { fromUserId: ctx.user.id, status: "open" }, 50);
  if (open.length >= 10) throw new HttpError(429, "Vous avez déjà 10 propositions ouvertes : annulez-en avant d'en créer une autre.");
  const id = randomUUID();
  const trade: TradeDoc = {
    fromUserId: ctx.user.id,
    fromName: ctx.user.displayName,
    fromAvatar: ctx.user.avatar,
    toUserId: to?.id ?? null,
    toName: to?.name ?? null,
    offerCardId: input.offerCardId,
    requestCardId: input.requestCardId,
    status: "open",
    createdAt: nowIso(),
    resolvedAt: null,
  };
  await ctx.store.docPut("trades", id, trade, ctx.user.id);
  return { id };
}

export async function listTrades(ctx: RequestContext) {
  const [mine, incoming, market] = await Promise.all([
    ctx.store.docFind<TradeDoc>("trades", { fromUserId: ctx.user.id }, 30),
    ctx.store.docFind<TradeDoc>("trades", { toUserId: ctx.user.id, status: "open" }, 30),
    ctx.store.docFind<TradeDoc>("trades", { toUserId: null, status: "open" }, 60),
  ]);
  const view = (d: { id: string; data: TradeDoc }) => ({
    id: d.id,
    from: { name: d.data.fromName, avatar: d.data.fromAvatar },
    toName: d.data.toName,
    offer: CARDS_BY_ID.get(d.data.offerCardId)!,
    request: CARDS_BY_ID.get(d.data.requestCardId)!,
    status: d.data.status,
    createdAt: d.data.createdAt,
    mine: d.data.fromUserId === ctx.user.id,
  });
  return {
    outgoing: mine.map(view),
    incoming: incoming.map(view),
    market: market.filter((d) => d.data.fromUserId !== ctx.user.id).map(view),
  };
}

export async function respondTrade(ctx: RequestContext, id: string, action: "accept" | "decline" | "cancel") {
  return ctx.store.atomic(async (tx) => {
    const doc = await tx.get<TradeDoc>("trades", id);
    if (!doc || doc.data.status !== "open") throw new HttpError(409, "Cette proposition n'est plus disponible.");
    const trade = doc.data;
    if (action === "cancel") {
      if (trade.fromUserId !== ctx.user.id) throw new HttpError(403, "Seul l'auteur peut annuler la proposition.");
      await tx.put("trades", id, { ...trade, status: "cancelled", resolvedAt: nowIso() });
      return { status: "cancelled" };
    }
    if (trade.fromUserId === ctx.user.id) throw new HttpError(400, "Vous ne pouvez pas répondre à votre propre proposition.");
    if (trade.toUserId && trade.toUserId !== ctx.user.id) throw new HttpError(403, "Cette proposition est destinée à quelqu'un d'autre.");
    if (action === "decline") {
      if (!trade.toUserId) throw new HttpError(400, "Les offres publiques ne se refusent pas : ignorez-les simplement.");
      await tx.put("trades", id, { ...trade, status: "declined", resolvedAt: nowIso() });
      return { status: "declined" };
    }
    // Échange atomique : chaque partie doit toujours posséder la carte promise au moment de l'acceptation.
    const fromCol = (await tx.get<CollectionDoc>("collections", trade.fromUserId))?.data;
    const toCol = (await tx.get<CollectionDoc>("collections", ctx.user.id))?.data;
    if (!fromCol || (fromCol.cards[trade.offerCardId] ?? 0) < 1) throw new HttpError(409, "L'auteur ne possède plus la carte proposée.");
    if (!toCol || (toCol.cards[trade.requestCardId] ?? 0) < 1) throw new HttpError(409, "Vous ne possédez pas la carte demandée.");
    fromCol.cards[trade.offerCardId]--;
    fromCol.cards[trade.requestCardId] = (fromCol.cards[trade.requestCardId] ?? 0) + 1;
    toCol.cards[trade.requestCardId]--;
    toCol.cards[trade.offerCardId] = (toCol.cards[trade.offerCardId] ?? 0) + 1;
    await tx.put("collections", trade.fromUserId, fromCol, trade.fromUserId);
    await tx.put("collections", ctx.user.id, toCol, ctx.user.id);
    await tx.put("trades", id, { ...trade, status: "accepted", toUserId: ctx.user.id, toName: ctx.user.displayName, resolvedAt: nowIso() });
    return { status: "accepted" };
  });
}

/* ------------------------------------------------------------------ */
/* Duel de concepts (bataille de caractéristiques contre un bot)       */
/* ------------------------------------------------------------------ */

interface BattleState {
  player: string[];
  bot: string[];
  round: number;
  rounds: { playerCard: string; botCard: string; stat: StatKey; chooser: "player" | "bot"; winner: "player" | "bot" | "tie" }[];
  finished: boolean;
  rewarded: boolean;
}

export interface BattleView {
  id: string;
  round: number;
  totalRounds: number;
  playerTurn: boolean;
  currentCard: ConceptCard | null;
  rounds: (BattleState["rounds"][number] & { playerCardData: ConceptCard; botCardData: ConceptCard })[];
  score: { player: number; bot: number };
  finished: boolean;
  outcome: "victory" | "defeat" | "draw" | null;
  reward: PracticeReward | null;
}

const BATTLE_ROUNDS = 5;

function battleView(id: string, s: BattleState, reward: PracticeReward | null = null): BattleView {
  const score = { player: s.rounds.filter((r) => r.winner === "player").length, bot: s.rounds.filter((r) => r.winner === "bot").length };
  return {
    id,
    round: s.round,
    totalRounds: BATTLE_ROUNDS,
    playerTurn: s.round % 2 === 0,
    currentCard: s.finished ? null : CARDS_BY_ID.get(s.player[s.round])!,
    rounds: s.rounds.map((r) => ({ ...r, playerCardData: CARDS_BY_ID.get(r.playerCard)!, botCardData: CARDS_BY_ID.get(r.botCard)! })),
    score,
    finished: s.finished,
    outcome: s.finished ? (score.player > score.bot ? "victory" : score.player < score.bot ? "defeat" : "draw") : null,
    reward,
  };
}

export async function startBattle(ctx: RequestContext, deck: string[] | null) {
  const col = (await ctx.store.docGet<CollectionDoc>("collections", ctx.user.id))?.data;
  const usable = (id: string) => Boolean(col?.cards[id] && col.mastered?.[id]);
  const owned = Object.keys(col?.cards ?? {})
    .filter(usable)
    .map((id) => CARDS_BY_ID.get(id)!)
    .filter(Boolean);
  if (owned.length < BATTLE_ROUNDS) throw new HttpError(409, `Il vous faut au moins ${BATTLE_ROUNDS} cartes maîtrisées pour combattre (vous en avez ${owned.length}) : réussissez leur quiz de maîtrise !`);
  const total = (c: ConceptCard) => STATS.reduce((s, k) => s + c.stats[k], 0);
  const player = deck?.length === BATTLE_ROUNDS && new Set(deck).size === BATTLE_ROUNDS && deck.every(usable) ? deck : [...owned].sort((a, b) => total(b) - total(a)).slice(0, BATTLE_ROUNDS).map((c) => c.id);
  const strength = player.reduce((s, id) => s + total(CARDS_BY_ID.get(id)!), 0) / BATTLE_ROUNDS;
  const bot = [...CARDS]
    .sort(() => Math.random() - 0.5)
    .sort((a, b) => Math.abs(total(a) - strength) - Math.abs(total(b) - strength))
    .slice(0, 12)
    .sort(() => Math.random() - 0.5)
    .slice(0, BATTLE_ROUNDS)
    .map((c) => c.id);
  const state: BattleState = { player: [...player].sort(() => Math.random() - 0.5), bot, round: 0, rounds: [], finished: false, rewarded: false };
  const id = await ctx.store.createPractice(ctx.user.id, "battle", { status: "active", level: "intermediaire", meta: {}, data: state });
  return battleView(id, state);
}

export async function getBattle(ctx: RequestContext, id: string) {
  const record = await ctx.store.getPractice<BattleState>(ctx.user.id, id, "battle");
  if (!record) throw new HttpError(404, "Duel introuvable");
  return battleView(id, record.data);
}

export async function playBattle(ctx: RequestContext, id: string, stat: StatKey | null) {
  const record = await ctx.store.getPractice<BattleState>(ctx.user.id, id, "battle");
  if (!record) throw new HttpError(404, "Duel introuvable");
  const s = record.data;
  if (s.finished) return battleView(id, s);
  const playerCard = CARDS_BY_ID.get(s.player[s.round])!;
  const botCard = CARDS_BY_ID.get(s.bot[s.round])!;
  const chooser = s.round % 2 === 0 ? "player" : "bot";
  const chosen: StatKey = chooser === "player" ? (stat && STATS.includes(stat) ? stat : "impact") : STATS.reduce((best, k) => (botCard.stats[k] > botCard.stats[best] ? k : best), STATS[0]);
  const diff = playerCard.stats[chosen] - botCard.stats[chosen];
  s.rounds.push({ playerCard: playerCard.id, botCard: botCard.id, stat: chosen, chooser, winner: diff > 0 ? "player" : diff < 0 ? "bot" : "tie" });
  s.round++;
  let reward: PracticeReward | null = null;
  if (s.round >= BATTLE_ROUNDS) {
    s.finished = true;
    const view = battleView(id, s);
    const allowed = await ctx.store.atomic(async (tx) => {
      const col = (await tx.get<CollectionDoc>("collections", ctx.user.id))!.data;
      const battles = col.battles.date === today() ? col.battles : { date: today(), rewarded: 0 };
      if (battles.rewarded >= DAILY_BATTLE_REWARDS) return false;
      col.battles = { date: today(), rewarded: battles.rewarded + 1 };
      await tx.put("collections", ctx.user.id, col, ctx.user.id);
      return true;
    });
    if (allowed && !s.rewarded) {
      s.rewarded = true;
      const coins = view.outcome === "victory" ? 25 : view.outcome === "draw" ? 12 : 5;
      reward = await grantXp(ctx, "card_battle", view.outcome === "victory" ? 20 : 8, { outcome: view.outcome }, coins);
    }
    await ctx.store.updatePractice(id, { status: "completed", data: s, score: view.score.player, completed: true });
    return battleView(id, s, reward);
  }
  await ctx.store.updatePractice(id, { data: s });
  return battleView(id, s);
}

export async function cardsLeaderboard(ctx: RequestContext) {
  const docs = await ctx.store.docList<CollectionDoc>("collections", { limit: 1000 });
  return docs
    .map((d) => ({
      id: d.id,
      name: d.data.name,
      avatar: d.data.avatar,
      owned: Object.values(d.data.cards).filter((n) => n > 0).length,
      mastered: Object.keys(d.data.mastered ?? {}).filter((id) => CARDS_BY_ID.has(id)).length,
    }))
    .sort((a, b) => b.mastered - a.mastered || b.owned - a.owned)
    .slice(0, 20)
    .map((r, i) => ({ rank: i + 1, name: r.name, avatar: r.avatar, owned: r.owned, mastered: r.mastered, completion: Math.round((r.owned / CARDS.length) * 100), isMe: r.id === ctx.user.id }));
}
