import { randomUUID } from "node:crypto";
import { cookies, headers } from "../http/request-context";
import { z } from "zod";
import { usageToday, guardStatus } from "../ai/guarded-service";
import { guardUserText } from "../ai/guardrails";
import { CATEGORY_META, QUESTION_CATEGORIES } from "@arena/domain/arena/questions";
import {
  answerChallenge,
  answerRoom,
  challengeJoker,
  createCustomChallenge,
  createRoom,
  dailyChallengeId,
  findChallengeByCode,
  getChallengeView,
  getRoomView,
  joinRoom,
  listMyChallenges,
  listSpecialThrones,
  listThrones,
  nextChallengeQuestion,
  roomJoker,
  startRoom,
  THRONE_CATEGORIES,
} from "../arena/service";
import { answerTable, chooseTableCategory, getTable, spinTable, startTable, tableJoker, tableSecondChance } from "../arena/table";
import { answerMillion, getMillion, millionJoker, startMillion, stopMillion } from "../arena/million";
import { MILLION_JOKERS } from "@arena/domain/arena/million";
import { CARDS, DOMAIN_META, FAMILY_META, RARITY_META, STAT_LABELS, STATS } from "@arena/domain/cards/catalog";
import {
  answerCardQuiz,
  claimDailyBooster,
  createTrade,
  getBattle,
  getCollection,
  listTrades,
  openBooster,
  playBattle,
  QuizAnswerSchema,
  recycleDuplicates,
  respondTrade,
  startBattle,
  startCardQuiz,
  TradeRequestSchema,
} from "../cards/service";
import { getConfig } from "../config";
import { CourseCutoffSchema, CourseImportSchema, coursesBefore, deleteAdminCourse, exportAdminCourse, importAdminCourse, importCourse, launchAdminCourse, purgeAdminCourses } from "../courses/administration";
import { AnnouncementInputSchema } from "@arena/domain/announcements";
import { getAnnouncement, publishAnnouncement, removeAnnouncement } from "../server/announcements";
import {
  adoptPublicCourse,
  findSimilarCourses,
  getCourseForAdmin,
  listCoursesForAdmin,
  listPublicCourses,
  pendingPublicationCount,
  PublicationRequestSchema,
  publicationStatus,
  requestPublication,
  ReviewSchema,
  reviewCourse,
  SimilarRequestSchema,
} from "../courses/publication";
import { CATEGORY_LABELS, EquipRequestSchema, isEventOpen, PurchaseRequestSchema, SHOP_EVENTS, SHOP_ITEMS, type ShopEvent } from "@arena/domain/economy/catalog";
import { claimAdvent, eventNow, getAdvent } from "../events/advent";
import { getLeaderboard, knownTeams, LEADERBOARDS, LeaderboardQuerySchema, weeklyDigest } from "../economy/leaderboards";
import { adjustBalance, consume, credit, equip, getInventory, getProfile, getProfiles, getWallet, listLedger, purchase, updateProfile } from "../economy/wallet";
import { listRewardNotices } from "../economy/rewards";
import { deleteChatMessage, getSeasonChat, postSeasonChat } from "../seasons/chat";
import { adjustSeasonXp, playerSeasonStanding, createSeason, getActiveSeason, listSeasonViews, SeasonInputSchema, SeasonPatchSchema, seasonStandings, seasonView, stopSeason, updateSeason } from "../seasons/service";
import { createWebhook, deleteWebhook, emitEvent, EVENT_TYPES, listWebhooks, testWebhook, WebhookInputSchema } from "../integrations/webhooks";
import { LevelSchema } from "@arena/domain/schemas";
import { levelFromXp, levelTitle, xpForLevel } from "@arena/domain/gamification";
import { getContext, type RequestContext } from "../server/context";
import { isAdminUser } from "../server/admin";
import { BAN_REQUIRES_SSO, banMode, bannedIds, invalidateBans, type BanDoc } from "../server/bans";
import { clockView, setSimulatedDate } from "../server/clock";
import { DEMO_ADMIN_COOKIE, demoAdminAllowed } from "../server/demo-admin";
import { HttpError } from "../server/http";
import { resetDemoProgress } from "../server/demo";
import { toUserView } from "../server/learning";
import { awardNewBadges } from "../server/progress";
import { getStore } from "../store";
import { route } from "./router";

const ArenaCategorySchema = z.enum(["mix", ...QUESTION_CATEGORIES]);
const need = (ctx: RequestContext | null): RequestContext => {
  if (!ctx) throw new HttpError(401, "Session utilisateur requise");
  return ctx;
};
/** Ajoute les badges débloqués par une action hors parcours (achat, booster, événement). */
const withBadges = async <T extends object>(ctx: RequestContext, result: T) => ({ ...result, newBadges: await awardNewBadges(ctx, ctx.user) });
const feature = (flag: keyof ReturnType<typeof getConfig>["features"], label: string) => {
  if (!getConfig().features[flag]) throw new HttpError(404, `${label} est désactivé sur cette instance.`);
};

/* ------------------------------------------------------------------ */
/* Profil, portefeuille, boutique                                      */
/* ------------------------------------------------------------------ */

route({
  method: "GET",
  path: "/health",
  summary: "État du service",
  tags: ["Système"],
  auth: "public",
  handler: async () => ({ status: (await getStore().health()) ? "ok" : "degraded", time: new Date().toISOString() }),
});

route({
  method: "GET",
  path: "/me",
  summary: "Profil complet de l'utilisateur courant",
  description: "Niveau, série, solde de gemmes, inventaire et éléments équipés.",
  tags: ["Profil"],
  auth: "user",
  handler: async (c) => {
    const ctx = need(c);
    const isAdmin = await isAdminUser(ctx);
    // Dotation unique des administrateurs (rejouée après une remise à zéro de démo) pour tester boutique et boosters.
    const starter = getConfig().adminStarterGems;
    if (isAdmin && starter > 0) await credit(ctx.store, ctx.user.id, starter, "Dotation administrateur", null, "admin-starter-gems");
    const [wallet, profile, inventory] = await Promise.all([getWallet(ctx.store, ctx.user.id), getProfile(ctx.store, ctx.user.id), getInventory(ctx.store, ctx.user.id)]);
    return {
      user: toUserView(ctx.user),
      wallet,
      profile,
      inventory: inventory.items,
      isAdmin,
      adminPending: isAdmin ? await pendingPublicationCount(ctx.store) : 0,
      identity: { via: ctx.authVia ?? "browser", email: ctx.email ?? null },
      demoAdmin: { available: demoAdminAllowed(getConfig(), await headers()), active: !!ctx.demoAdmin },
    };
  },
});

route({
  method: "POST",
  path: "/demo/admin",
  summary: "Activer ou désactiver le rôle administrateur de démo (poste local uniquement)",
  description:
    "Refusé (403) dès qu'une condition manque : DEMO_ADMIN=true, stockage memory/pglite, AUTH_MODE=browser, serveur et PUBLIC_URL en boucle locale, requête adressée à localhost. N'est donc jamais disponible sur une instance déployée.",
  tags: ["Profil"],
  auth: "user",
  body: z.object({ active: z.boolean() }),
  rate: { key: "demo-admin", limit: 10 },
  handler: async (c, { body }) => {
    const config = getConfig();
    if (!demoAdminAllowed(config, await headers())) throw new HttpError(403, "Le mode administrateur de démo n'est disponible qu'en local (npm run start:local).");
    const jar = await cookies();
    if (body.active) jar.set(DEMO_ADMIN_COOKIE, "1", { httpOnly: true, sameSite: "strict", secure: false, path: "/", maxAge: 60 * 60 * 12 });
    else jar.delete(DEMO_ADMIN_COOKIE);
    console.warn(`[arena] admin de démo ${body.active ? "activé" : "désactivé"} pour ${need(c).user.id}`);
    return { active: body.active };
  },
});

route({
  method: "POST",
  path: "/me/reset",
  summary: "Réinitialiser sa progression en mode démo",
  description: "Efface ses parcours, entraînements, XP, badges, gemmes, achats, cartes et scores. Conserve son identité et la progression des autres utilisateurs. Refusé hors démo.",
  tags: ["Profil"],
  auth: "user",
  body: z.object({ confirmation: z.literal("RESET") }),
  rate: { key: "demo-reset", limit: 3 },
  handler: async (c) => {
    await resetDemoProgress(need(c));
    return { reset: true };
  },
});

route({
  method: "PATCH",
  path: "/me/profile",
  summary: "Mettre à jour son équipe et ses préférences de partage",
  tags: ["Profil"],
  auth: "user",
  body: z.object({ team: z.string().trim().min(2).max(60).nullable().optional(), shareAchievements: z.boolean().optional() }),
  handler: async (c, { body }) => {
    const ctx = need(c);
    const team = body.team === undefined ? undefined : body.team === null ? null : guardUserText(body.team, { moderate: true, maxLength: 60 });
    return { profile: await updateProfile(ctx.store, ctx.user.id, { ...(team !== undefined ? { team } : {}), ...(body.shareAchievements !== undefined ? { shareAchievements: body.shareAchievements } : {}) }) };
  },
});

route({
  method: "GET",
  path: "/me/wallet",
  summary: "Solde de gemmes et historique des mouvements",
  tags: ["Économie"],
  auth: "user",
  query: z.object({ limit: z.coerce.number().int().min(1).max(200).catch(50) }),
  handler: async (c, { query }) => {
    const ctx = need(c);
    return { wallet: await getWallet(ctx.store, ctx.user.id), ledger: await listLedger(ctx.store, ctx.user.id, query.limit) };
  },
});

route({
  method: "POST",
  path: "/me/inventory/consume",
  summary: "Consommer un objet (ex. Joker 50/50 dans un quiz de parcours)",
  tags: ["Économie"],
  auth: "user",
  body: z.object({ itemId: z.enum(["joker-5050"]) }),
  rate: { key: "consume", limit: 30 },
  handler: async (c, { body }) => {
    const ctx = need(c);
    const consumed = await consume(ctx.store, ctx.user.id, body.itemId);
    return { consumed, remaining: (await getInventory(ctx.store, ctx.user.id)).items[body.itemId] ?? 0 };
  },
});

route({
  method: "POST",
  path: "/me/equip",
  summary: "Équiper (ou retirer) un avatar, un cadre, un titre, une palette, un accessoire ou choisir son compagnon",
  tags: ["Économie"],
  auth: "user",
  body: EquipRequestSchema,
  handler: async (c, { body }) => {
    const ctx = need(c);
    const result = await equip(ctx.store, ctx.user.id, body);
    if (result.avatar) ctx.user = await ctx.store.updateUser(ctx.user.id, { avatar: result.avatar });
    return { profile: result.profile, user: toUserView(ctx.user) };
  },
});

route({
  method: "GET",
  path: "/shop",
  summary: "Catalogue de la boutique avec solde et possessions",
  tags: ["Économie"],
  auth: "user",
  handler: async (c) => {
    feature("shop", "La boutique");
    const ctx = need(c);
    const [wallet, inventory, profile, season] = await Promise.all([getWallet(ctx.store, ctx.user.id), getInventory(ctx.store, ctx.user.id), getProfile(ctx.store, ctx.user.id), getActiveSeason(ctx.store)]);
    const now = eventNow();
    return {
      items: SHOP_ITEMS,
      categories: CATEGORY_LABELS,
      balance: wallet.balance,
      owned: inventory.items,
      equipped: profile,
      level: toUserView(ctx.user).level,
      avatar: ctx.user.avatar,
      season: season ? seasonView(season.id, season.data) : null,
      events: Object.fromEntries(Object.entries(SHOP_EVENTS).map(([id, e]) => [id, { ...e, open: isEventOpen(id as ShopEvent, now) }])),
    };
  },
});

route({
  method: "POST",
  path: "/shop/purchases",
  summary: "Acheter un article",
  description: "Transaction atomique (solde, niveau requis, quantités). Envoyez un en-tête Idempotency-Key pour rejouer sans double débit.",
  tags: ["Économie"],
  auth: "user",
  body: PurchaseRequestSchema,
  idempotent: true,
  rate: { key: "purchase", limit: 20 },
  status: 201,
  handler: async (c, { body, idempotencyKey }) => {
    feature("shop", "La boutique");
    const ctx = need(c);
    const seasonActive = !!(await getActiveSeason(ctx.store));
    return withBadges(ctx, await purchase(ctx.store, ctx.user.id, toUserView(ctx.user).level, body.itemId, body.quantity, idempotencyKey, { seasonActive, now: eventNow() }));
  },
});

/* ------------------------------------------------------------------ */
/* Événements                                                          */
/* ------------------------------------------------------------------ */

route({
  method: "GET",
  path: "/events",
  summary: "Événements en cours et à venir (calendrier de l'Avent…)",
  tags: ["Économie"],
  auth: "user",
  handler: async (c) => {
    feature("shop", "Les événements");
    const ctx = need(c);
    return { advent: await getAdvent(ctx.store, ctx.user.id, eventNow()) };
  },
});

route({
  method: "POST",
  path: "/events/advent/claim",
  summary: "Ouvrir la case du jour du calendrier de l'Avent",
  description: "Une seule fois par jour, du 1er au 25 décembre (heure de Paris). Une case non ouverte le jour même est perdue.",
  tags: ["Économie"],
  auth: "user",
  rate: { key: "advent", limit: 10 },
  handler: async (c) => {
    feature("shop", "Les événements");
    const ctx = need(c);
    const notice = await claimAdvent(ctx.store, ctx.user.id, eventNow());
    return withBadges(ctx, { notice, advent: await getAdvent(ctx.store, ctx.user.id, eventNow()) });
  },
});

/* ------------------------------------------------------------------ */
/* Parcours : publication, catalogue public, suggestions               */
/* ------------------------------------------------------------------ */

route({
  method: "POST",
  path: "/courses/import",
  summary: "Importer un parcours complet au format JSON (ex. créé avec ChatGPT) dans ses parcours",
  tags: ["Parcours"],
  auth: "user",
  query: z.object({ strict: z.coerce.boolean().catch(false) }),
  body: CourseImportSchema,
  rate: { key: "course-import", limit: 20 },
  status: 201,
  handler: async (c, { query, body }) => {
    const ctx = need(c);
    return importCourse(ctx.store, ctx.user.id, body, { requireComplete: query.strict });
  },
});
route({
  method: "GET",
  path: "/courses/{id}/publication",
  summary: "Statut de publication d'un de ses parcours",
  tags: ["Parcours"],
  auth: "user",
  handler: async (c, { params }) => publicationStatus(need(c), params.id),
});
route({
  method: "POST",
  path: "/courses/{id}/publication",
  summary: "Proposer son parcours à la publication (les administrateurs sont notifiés)",
  tags: ["Parcours"],
  auth: "user",
  body: PublicationRequestSchema,
  rate: { key: "course-publish", limit: 10 },
  handler: async (c, { params, body }) =>
    requestPublication(need(c), params.id, body.message ? guardUserText(body.message, { moderate: true, maxLength: 400 }) : null),
});
route({
  method: "GET",
  path: "/catalog/courses",
  summary: "Parcours publics validés par les administrateurs (recherche par sujet avec q)",
  tags: ["Parcours"],
  auth: "user",
  query: z.object({ q: z.string().trim().max(200).optional().catch(undefined) }),
  handler: async (c, { query }) => {
    const ctx = need(c);
    const adoptions = await ctx.store.docList<{ courseId: string; pubId: string }>("course_adoptions", { owner: ctx.user.id, limit: 500 });
    const adopted = Object.fromEntries(adoptions.map((a) => [a.data.pubId, a.data.courseId]));
    return { courses: await listPublicCourses(ctx.store, query.q), adopted };
  },
});
route({
  method: "POST",
  path: "/catalog/courses/{id}/adopt",
  summary: "Suivre un parcours public (copie personnelle avec sa propre progression)",
  tags: ["Parcours"],
  auth: "user",
  rate: { key: "course-adopt", limit: 20 },
  status: 201,
  handler: async (c, { params }) => adoptPublicCourse(need(c), params.id),
});
route({
  method: "POST",
  path: "/courses/similar",
  summary: "Parcours existants sur le même sujet, à proposer avant toute génération",
  tags: ["Parcours"],
  auth: "user",
  body: SimilarRequestSchema,
  rate: { key: "course-similar", limit: 60 },
  handler: async (c, { body }) => ({ matches: await findSimilarCourses(need(c), body.topic) }),
});

route({
  method: "GET",
  path: "/teams",
  summary: "Équipes connues (suggestions de saisie)",
  tags: ["Profil"],
  auth: "user",
  handler: async (c) => ({ teams: await knownTeams(need(c)) }),
});

route({
  method: "GET",
  path: "/leaderboards/{board}",
  summary: "Classements : xp, season, teams, daily, table, cards, thrones",
  tags: ["Classements"],
  auth: "user",
  query: LeaderboardQuerySchema,
  handler: async (c, { params, query }) => {
    if (!getConfig().features.leaderboard) throw new HttpError(404, "Classements désactivés");
    if (!(LEADERBOARDS as readonly string[]).includes(params.board)) throw new HttpError(404, "Classement inconnu");
    return getLeaderboard(need(c), params.board as (typeof LEADERBOARDS)[number], query);
  },
});

/* ------------------------------------------------------------------ */
/* Arène                                                               */
/* ------------------------------------------------------------------ */

route({
  method: "GET",
  path: "/arena",
  summary: "Tableau de bord de l'arène : trônes, défi du jour, défis personnels",
  tags: ["Arène"],
  auth: "user",
  handler: async (c) => {
    feature("arena", "L'arène");
    const ctx = need(c);
    const dailyId = await dailyChallengeId(ctx);
    const [thrones, special, daily, mine] = await Promise.all([listThrones(ctx), listSpecialThrones(ctx), getChallengeView(ctx, dailyId), listMyChallenges(ctx)]);
    return {
      thrones,
      special,
      daily,
      mine,
      categories: [{ id: "mix", label: "Culture générale tech", emoji: "👑" }, ...QUESTION_CATEGORIES.map((id) => ({ id, label: CATEGORY_META[id].label, emoji: CATEGORY_META[id].emoji }))],
    };
  },
});

const CreateRoomSchema = z.object({ category: ArenaCategorySchema, level: LevelSchema, questionCount: z.number().int().min(5).max(15).catch(8) });

route({
  method: "POST",
  path: "/rooms",
  summary: "Créer une salle de jeu en direct",
  tags: ["Arène"],
  auth: "user",
  body: CreateRoomSchema,
  rate: { key: "room-create", limit: 6 },
  status: 201,
  handler: async (c, { body }) => {
    feature("arena", "L'arène");
    return createRoom(need(c), body);
  },
});

route({ method: "GET", path: "/rooms/{code}", summary: "État d'une salle (à interroger chaque seconde)", tags: ["Arène"], auth: "user", rate: { key: "room-poll", limit: 240 }, handler: async (c, { params }) => getRoomView(need(c), params.code) });
route({ method: "POST", path: "/rooms/{code}/join", summary: "Rejoindre une salle", tags: ["Arène"], auth: "user", rate: { key: "room-join", limit: 20 }, handler: async (c, { params }) => joinRoom(need(c), params.code) });
route({ method: "POST", path: "/rooms/{code}/start", summary: "Lancer la partie (hôte uniquement)", tags: ["Arène"], auth: "user", handler: async (c, { params }) => startRoom(need(c), params.code) });
route({
  method: "POST",
  path: "/rooms/{code}/answers",
  summary: "Répondre à la question en cours",
  tags: ["Arène"],
  auth: "user",
  body: z.object({ index: z.number().int().min(0).max(20), choice: z.number().int().min(0).max(3) }),
  rate: { key: "room-answer", limit: 60 },
  handler: async (c, { params, body }) => answerRoom(need(c), params.code, body),
});
route({
  method: "POST",
  path: "/rooms/{code}/jokers",
  summary: "Utiliser un joker en direct",
  tags: ["Arène"],
  auth: "user",
  body: z.object({ index: z.number().int().min(0), kind: z.enum(["freeze", "slow", "shield"]), target: z.string().min(1).max(20).optional() }),
  rate: { key: "room-joker", limit: 30 },
  handler: async (c, { params, body }) => { feature("arena", "L'arène"); return roomJoker(need(c), params.code, body); },
});

route({
  method: "GET", path: "/million", summary: "Reprendre sa partie du Million Tech",
  tags: ["Arène"], auth: "user", rate: { key: "million-read", limit: 120 },
  handler: async (c) => { feature("arena", "L'arène"); return { game: await getMillion(need(c)) }; },
});
route({
  method: "POST", path: "/million", summary: "Préparer ou reprendre Le Million Tech (points fictifs, sans gemmes)",
  tags: ["Arène"], auth: "user", rate: { key: "million-start", limit: 6 },
  body: z.object({ previousId: z.uuid().optional() }),
  handler: async (c, { body }) => { feature("arena", "L'arène"); return startMillion(need(c), body); },
});
route({
  method: "GET", path: "/million/{id}", summary: "État privé d'une partie du Million Tech",
  tags: ["Arène"], auth: "user", rate: { key: "million-read", limit: 120 },
  handler: async (c, { params }) => { feature("arena", "L'arène"); return getMillion(need(c), params.id); },
});
route({
  method: "POST", path: "/million/{id}/answers", summary: "Valider une réponse du Million Tech",
  tags: ["Arène"], auth: "user", rate: { key: "million-answer", limit: 60 },
  body: z.object({ index: z.number().int().min(0).max(14), choice: z.number().int().min(0).max(3) }),
  handler: async (c, { params, body }) => { feature("arena", "L'arène"); return answerMillion(need(c), params.id, body); },
});
route({
  method: "POST", path: "/million/{id}/stop", summary: "Arrêter et conserver son gain fictif courant",
  tags: ["Arène"], auth: "user", rate: { key: "million-stop", limit: 30 },
  body: z.object({ index: z.number().int().min(0).max(14) }),
  handler: async (c, { params, body }) => { feature("arena", "L'arène"); return stopMillion(need(c), params.id, body); },
});
route({
  method: "POST", path: "/million/{id}/jokers", summary: "Joker gratuit : 50/50, public simulé ou expert virtuel",
  tags: ["Arène"], auth: "user", rate: { key: "million-joker", limit: 30 },
  body: z.object({ index: z.number().int().min(0).max(14), kind: z.enum(MILLION_JOKERS) }),
  handler: async (c, { params, body }) => { feature("arena", "L'arène"); return millionJoker(need(c), params.id, body); },
});

route({ method: "GET", path: "/challenges/daily", summary: "Identifiant du défi du jour", tags: ["Arène"], auth: "user", handler: async (c) => ({ id: await dailyChallengeId(need(c)) }) });
route({
  method: "POST",
  path: "/challenges",
  summary: "Créer un défi à partager entre collègues (valable 7 jours)",
  tags: ["Arène"],
  auth: "user",
  body: z.object({ category: ArenaCategorySchema, level: LevelSchema, title: z.string().trim().min(3).max(80) }),
  rate: { key: "challenge-create", limit: 6 },
  status: 201,
  handler: async (c, { body }) => createCustomChallenge(need(c), { ...body, title: guardUserText(body.title, { moderate: true, maxLength: 80 }) }),
});
route({ method: "GET", path: "/challenges/by-code/{code}", summary: "Retrouver un défi par son code", tags: ["Arène"], auth: "user", handler: async (c, { params }) => findChallengeByCode(need(c), params.code) });
route({ method: "GET", path: "/challenges/{id}", summary: "Détail d'un défi, ma tentative et le classement", tags: ["Arène"], auth: "user", handler: async (c, { params }) => getChallengeView(need(c), params.id) });
route({ method: "POST", path: "/challenges/{id}/next", summary: "Obtenir la question courante (le chronomètre démarre côté serveur)", tags: ["Arène"], auth: "user", rate: { key: "challenge-next", limit: 60 }, handler: async (c, { params }) => nextChallengeQuestion(need(c), params.id) });
route({
  method: "POST",
  path: "/challenges/{id}/answers",
  summary: "Répondre à la question courante (choice null = temps écoulé)",
  tags: ["Arène"],
  auth: "user",
  body: z.object({ index: z.number().int().min(0).max(30), choice: z.number().int().min(0).max(3).nullable() }),
  rate: { key: "challenge-answer", limit: 60 },
  handler: async (c, { params, body }) => answerChallenge(need(c), params.id, body),
});
route({ method: "POST", path: "/challenges/{id}/joker", summary: "Utiliser un Joker 50/50", tags: ["Arène"], auth: "user", handler: async (c, { params }) => challengeJoker(need(c), params.id) });
route({
  method: "GET",
  path: "/thrones",
  summary: "Les trônes et leurs champions (classiques, du jour et de saison)",
  tags: ["Arène"],
  auth: "user",
  handler: async (c) => {
    const ctx = need(c);
    const [thrones, special] = await Promise.all([listThrones(ctx), listSpecialThrones(ctx)]);
    return { thrones, special, categories: THRONE_CATEGORIES };
  },
});

/* ------------------------------------------------------------------ */
/* Saisons                                                             */
/* ------------------------------------------------------------------ */

route({
  method: "GET",
  path: "/seasons",
  summary: "Saison en cours, saisons à venir et palmarès des saisons passées",
  tags: ["Saisons"],
  auth: "user",
  handler: async (c) => {
    const ctx = need(c);
    const seasons = await listSeasonViews(ctx.store);
    return { ...seasons, myRewards: await listRewardNotices(ctx.store, ctx.user.id, 20) };
  },
});
route({
  method: "GET",
  path: "/seasons/{id}",
  summary: "Classement d'une saison (en direct, puis figé à la clôture)",
  tags: ["Saisons"],
  auth: "user",
  query: z.object({ limit: z.coerce.number().int().min(3).max(50).catch(50) }),
  handler: async (c, { params, query }) => {
    const ctx = need(c);
    return seasonStandings(ctx.store, params.id, ctx.user.id, query.limit);
  },
});
route({
  method: "GET",
  path: "/seasons/current/chat",
  summary: "Chat de la saison en cours (100 derniers messages) ; ?since= pour ne récupérer que les nouveaux",
  tags: ["Saisons"],
  auth: "user",
  query: z.object({ since: z.string().max(40).optional().catch(undefined) }),
  handler: async (c, { query }) => getSeasonChat(need(c), undefined, query.since),
});
route({
  method: "POST",
  path: "/seasons/current/chat",
  summary: "Écrire dans le chat de la saison en cours",
  tags: ["Saisons"],
  auth: "user",
  rate: { key: "season-chat", limit: 8 },
  body: z.object({ text: z.string().trim().min(1).max(280) }),
  status: 201,
  handler: async (c, { body }) => postSeasonChat(need(c), guardUserText(body.text, { maxLength: 280 })),
});
route({ method: "GET", path: "/me/rewards", summary: "Mes récompenses de saison et de trônes", tags: ["Saisons"], auth: "user", handler: async (c) => ({ rewards: await listRewardNotices(need(c).store, need(c).user.id, 30) }) });

route({ method: "POST", path: "/table", summary: "Nouvelle partie de la Table du Savoir", tags: ["Arène"], auth: "user", rate: { key: "table-start", limit: 20 }, status: 201, handler: async (c) => startTable(need(c)) });
route({ method: "GET", path: "/table/{id}", summary: "État d'une partie", tags: ["Arène"], auth: "user", handler: async (c, { params }) => getTable(need(c), params.id) });
route({ method: "POST", path: "/table/{id}/spin", summary: "Faire tourner la roue", tags: ["Arène"], auth: "user", handler: async (c, { params }) => spinTable(need(c), params.id) });
route({
  method: "POST",
  path: "/table/{id}/choose",
  summary: "Choisir la catégorie après un secteur joker",
  tags: ["Arène"],
  auth: "user",
  body: z.object({ category: z.enum(QUESTION_CATEGORIES) }),
  handler: async (c, { params, body }) => chooseTableCategory(need(c), params.id, body.category),
});
route({
  method: "POST",
  path: "/table/{id}/answers",
  summary: "Répondre à la question",
  tags: ["Arène"],
  auth: "user",
  body: z.object({ choice: z.number().int().min(0).max(3).nullable() }),
  handler: async (c, { params, body }) => answerTable(need(c), params.id, body.choice),
});
route({ method: "POST", path: "/table/{id}/joker", summary: "Utiliser un Joker 50/50", tags: ["Arène"], auth: "user", handler: async (c, { params }) => tableJoker(need(c), params.id) });
route({
  method: "POST",
  path: "/table/{id}/second-chance",
  summary: "Accepter ou refuser une seconde chance",
  tags: ["Arène"],
  auth: "user",
  body: z.object({ accept: z.boolean() }),
  handler: async (c, { params, body }) => tableSecondChance(need(c), params.id, body.accept),
});

/* ------------------------------------------------------------------ */
/* Cartes                                                              */
/* ------------------------------------------------------------------ */

route({
  method: "GET",
  path: "/cards/catalog",
  summary: "Catalogue des cartes concepts",
  tags: ["Cartes"],
  auth: "public",
  handler: async () => ({ cards: CARDS, domains: DOMAIN_META, families: FAMILY_META, rarities: RARITY_META, stats: STATS.map((s) => ({ id: s, label: STAT_LABELS[s] })) }),
});
route({ method: "GET", path: "/cards/collection", summary: "Ma collection", tags: ["Cartes"], auth: "user", handler: async (c) => (feature("cards", "Les cartes"), getCollection(need(c))) });
route({ method: "POST", path: "/cards/daily", summary: "Ouvrir le booster quotidien gratuit (3 cartes)", tags: ["Cartes"], auth: "user", handler: async (c) => withBadges(need(c), await claimDailyBooster(need(c))) });
route({
  method: "POST",
  path: "/cards/boosters/open",
  summary: "Ouvrir un booster acheté (5 cartes dont une rare minimum, ou une épique avec ?kind=prestige)",
  tags: ["Cartes"],
  auth: "user",
  rate: { key: "booster", limit: 20 },
  query: z.object({ kind: z.enum(["standard", "prestige", "festive"]).catch("standard") }),
  handler: async (c, { query }) => withBadges(need(c), await openBooster(need(c), query.kind)),
});
route({
  method: "POST",
  path: "/cards/recycle",
  summary: "Recycler des doublons en gemmes",
  tags: ["Cartes"],
  auth: "user",
  body: z.object({ cardId: z.string().max(40), quantity: z.number().int().min(1).max(50) }),
  handler: async (c, { body }) => recycleDuplicates(need(c), body.cardId, body.quantity),
});
route({ method: "GET", path: "/cards/trades", summary: "Mes échanges, propositions reçues et marché", tags: ["Cartes"], auth: "user", handler: async (c) => listTrades(need(c)) });
route({
  method: "POST",
  path: "/cards/trades",
  summary: "Proposer un échange (à un·e collègue ou au marché)",
  tags: ["Cartes"],
  auth: "user",
  body: TradeRequestSchema,
  rate: { key: "trade-create", limit: 20 },
  status: 201,
  handler: async (c, { body }) => createTrade(need(c), body),
});
route({
  method: "POST",
  path: "/cards/trades/{id}/{action}",
  summary: "Accepter, refuser ou annuler un échange",
  tags: ["Cartes"],
  auth: "user",
  rate: { key: "trade-respond", limit: 40 },
  handler: async (c, { params }) => {
    if (!["accept", "decline", "cancel"].includes(params.action)) throw new HttpError(404, "Action inconnue");
    return respondTrade(need(c), params.id, params.action as "accept" | "decline" | "cancel");
  },
});
route({
  method: "POST",
  path: "/cards/battles",
  summary: "Lancer un Duel de concepts contre l'IA",
  tags: ["Cartes"],
  auth: "user",
  body: z.object({ deck: z.array(z.string().max(40)).max(5).nullish() }),
  rate: { key: "battle", limit: 30 },
  status: 201,
  handler: async (c, { body }) => startBattle(need(c), body.deck ?? null),
});
route({ method: "GET", path: "/cards/battles/{id}", summary: "État d'un duel", tags: ["Cartes"], auth: "user", handler: async (c, { params }) => getBattle(need(c), params.id) });
route({
  method: "POST",
  path: "/cards/battles/{id}/play",
  summary: "Jouer la manche courante (choix de la caractéristique)",
  tags: ["Cartes"],
  auth: "user",
  body: z.object({ stat: z.enum(STATS).nullish() }),
  handler: async (c, { params, body }) => playBattle(need(c), params.id, body.stat ?? null),
});

route({
  method: "POST",
  path: "/cards/{id}/quiz",
  summary: "Lancer le quiz de maîtrise d'une carte possédée (3 questions, sans les réponses)",
  tags: ["Cartes"],
  auth: "user",
  rate: { key: "card-quiz", limit: 60 },
  status: 201,
  handler: async (c, { params }) => (feature("cards", "Les cartes"), startCardQuiz(need(c), params.id)),
});
route({
  method: "POST",
  path: "/cards/quizzes/{id}/answer",
  summary: "Répondre à une question du quiz de maîtrise (3/3 requis pour maîtriser la carte)",
  tags: ["Cartes"],
  auth: "user",
  body: QuizAnswerSchema,
  rate: { key: "card-quiz-answer", limit: 120 },
  handler: async (c, { params, body }) => answerCardQuiz(need(c), params.id, body),
});

/* ------------------------------------------------------------------ */
/* Administration & intégrations                                       */
/* ------------------------------------------------------------------ */

route({
  method: "GET",
  path: "/admin/overview",
  summary: "Vue d'ensemble : usage IA du jour, disjoncteur, configuration",
  tags: ["Administration"],
  auth: "admin",
  handler: async () => {
    const config = getConfig();
    const usage = await usageToday(null);
    const users = await getStore().docList<{ requests: number; tokens: number }>("llm_usage", { limit: 500 });
    const day = new Date().toISOString().slice(0, 10);
    return {
      llm: {
        mode: config.llmMode,
        provider: config.llmProvider,
        guard: config.guard,
        status: guardStatus(),
        today: usage.global,
        topUsers: users
          .filter((d) => d.id.startsWith("u:") && d.id.endsWith(day))
          .sort((a, b) => b.data.tokens - a.data.tokens)
          .slice(0, 10)
          .map((d) => ({ userId: d.id.split(":")[1], ...d.data })),
      },
      store: config.storeMode,
      features: config.features,
      eventTypes: EVENT_TYPES,
      pendingCourses: await pendingPublicationCount(getStore()),
    };
  },
});

route({
  method: "GET",
  path: "/admin/courses",
  summary: "Tous les parcours générés, avec leur statut de publication (file des demandes en tête)",
  tags: ["Administration", "Parcours"],
  auth: "admin",
  query: z.object({ status: z.enum(["all", "private", "pending", "public", "rejected", "withdrawn"]).default("all") }),
  handler: async (_c, { query }) => listCoursesForAdmin(getStore(), query.status),
});
route({
  method: "GET",
  path: "/admin/courses/purge",
  summary: "Compter les parcours créés strictement avant une date (minuit UTC)",
  tags: ["Administration", "Parcours"],
  auth: "admin",
  query: CourseCutoffSchema,
  handler: async (_c, { query }) => ({ count: (await coursesBefore(getStore(), query.before)).length }),
});
route({
  method: "POST",
  path: "/admin/courses/purge",
  summary: "Supprimer les parcours créés strictement avant une date (minuit UTC)",
  tags: ["Administration", "Parcours"],
  auth: "admin",
  body: CourseCutoffSchema,
  handler: async (_c, { body }) => purgeAdminCourses(getStore(), body.before),
});
route({
  method: "DELETE",
  path: "/admin/courses/{id}",
  summary: "Supprimer définitivement un parcours et sa publication",
  tags: ["Administration", "Parcours"],
  auth: "admin",
  handler: async (_c, { params }) => deleteAdminCourse(getStore(), params.id),
});
route({
  method: "POST",
  path: "/admin/courses/import",
  summary: "Importer un parcours exporté en JSON (copie dans l'espace de l'administrateur)",
  tags: ["Administration", "Parcours"],
  auth: "admin",
  body: CourseImportSchema,
  handler: async (c, { body }) => importAdminCourse(getStore(), (c ?? await getContext()).user.id, body),
});
route({
  method: "GET",
  path: "/admin/courses/{id}/export",
  summary: "Exporter un parcours complet (structure et contenus) en JSON",
  tags: ["Administration", "Parcours"],
  auth: "admin",
  handler: async (_c, { params }) => exportAdminCourse(getStore(), params.id),
});
route({
  method: "POST",
  path: "/admin/courses/{id}/launch",
  summary: "Lancer une copie personnelle de test sans modifier le parcours de l'auteur",
  tags: ["Administration", "Parcours"],
  auth: "admin",
  handler: async (c, { params }) => launchAdminCourse(getStore(), (c ?? await getContext()).user.id, params.id),
});
route({
  method: "GET",
  path: "/admin/courses/{id}",
  summary: "Plan détaillé d'un parcours pour la revue",
  tags: ["Administration", "Parcours"],
  auth: "admin",
  handler: async (_c, { params }) => getCourseForAdmin(getStore(), params.id),
});
route({
  method: "POST",
  path: "/admin/courses/{id}/review",
  summary: "Publier, refuser une demande ou retirer un parcours public",
  description: "approve fonctionne aussi sans demande préalable (publication à l'initiative de l'admin). L'auteur reçoit une récompense à la première publication.",
  tags: ["Administration", "Parcours"],
  auth: "admin",
  body: ReviewSchema,
  handler: async (c, { params, body }) =>
    reviewCourse(getStore(), params.id, body.decision, body.note ? guardUserText(body.note, { maxLength: 400 }) : null, c?.user.displayName ?? "admin"),
});

route({ method: "GET", path: "/announcements", summary: "Annonce globale active", tags: ["Annonces"], auth: "public", handler: async () => getAnnouncement(getStore()) });
route({ method: "GET", path: "/admin/announcements", summary: "Consulter l'annonce active", tags: ["Administration"], auth: "admin", handler: async () => getAnnouncement(getStore()) });
route({
  method: "POST",
  path: "/admin/announcements",
  summary: "Publier ou remplacer l'annonce globale",
  tags: ["Administration"],
  auth: "admin",
  body: AnnouncementInputSchema,
  handler: async (_c, { body }) => publishAnnouncement(getStore(), body),
});
route({ method: "DELETE", path: "/admin/announcements", summary: "Retirer l'annonce globale", tags: ["Administration"], auth: "admin", handler: async () => removeAnnouncement(getStore()) });

route({ method: "GET", path: "/admin/webhooks", summary: "Lister les webhooks", tags: ["Administration"], auth: "admin", handler: async () => ({ webhooks: await listWebhooks() }) });

route({ method: "GET", path: "/admin/clock", summary: "Horloge métier : date réelle, date simulée et autorisation", tags: ["Administration"], auth: "admin", handler: async () => clockView(getStore()) });
route({
  method: "POST",
  path: "/admin/clock",
  summary: "Simuler la date du jour (saisons, trônes, boosters quotidiens, événements…)",
  description: "Le temps continue de s'écouler à partir de la date choisie. Désactivé si ADMIN_TIME_TRAVEL=false (par défaut sur une base partagée).",
  tags: ["Administration"],
  auth: "admin",
  body: z.object({ at: z.string().min(10).max(40) }),
  handler: async (c, { body }) => setSimulatedDate(getStore(), body.at, c?.user.displayName ?? "api-key"),
});
route({ method: "DELETE", path: "/admin/clock", summary: "Revenir à la date réelle", tags: ["Administration"], auth: "admin", handler: async (c) => setSimulatedDate(getStore(), null, c?.user.displayName ?? "api-key") });

route({ method: "GET", path: "/admin/seasons", summary: "Toutes les saisons (en cours, programmées, passées, annulées)", tags: ["Administration", "Saisons"], auth: "admin", handler: async () => listSeasonViews(getStore()) });
route({
  method: "POST",
  path: "/admin/seasons",
  summary: "Créer une saison (sans chevauchement avec une saison en cours ou programmée)",
  tags: ["Administration", "Saisons"],
  auth: "admin",
  body: SeasonInputSchema,
  status: 201,
  handler: async (c, { body }) =>
    createSeason(getStore(), { ...body, name: guardUserText(body.name, { maxLength: 60 }), description: body.description ? guardUserText(body.description, { maxLength: 280 }) : "" }, c?.user.displayName ?? "admin"),
});
route({
  method: "PATCH",
  path: "/admin/seasons/{id}",
  summary: "Modifier le nom ou les dates d'une saison (début modifiable tant qu'elle n'a pas commencé)",
  tags: ["Administration", "Saisons"],
  auth: "admin",
  body: SeasonPatchSchema,
  handler: async (_c, { params, body }) => updateSeason(getStore(), params.id, body),
});
route({
  method: "POST",
  path: "/admin/seasons/{id}/stop",
  summary: "Arrêter une saison maintenant : clôture et distribution des récompenses (ou annulation si elle n'a pas commencé)",
  tags: ["Administration", "Saisons"],
  auth: "admin",
  handler: async (_c, { params }) => stopSeason(getStore(), params.id),
});
route({
  method: "POST",
  path: "/admin/webhooks",
  summary: "Créer un webhook (Teams ou générique signé HMAC-SHA256)",
  description: "Le secret renvoyé (une seule fois) permet de vérifier l'en-tête X-Arena-Signature = sha256=HMAC(secret, `${timestamp}.${body}`).",
  tags: ["Administration"],
  auth: "admin",
  body: WebhookInputSchema,
  status: 201,
  handler: async (_c, { body }) => createWebhook(body),
});
route({ method: "DELETE", path: "/admin/webhooks/{id}", summary: "Supprimer un webhook", tags: ["Administration"], auth: "admin", handler: async (_c, { params }) => void (await deleteWebhook(params.id)) });
route({ method: "POST", path: "/admin/webhooks/{id}/test", summary: "Envoyer un message de test", tags: ["Administration"], auth: "admin", rate: { key: "webhook-test", limit: 10 }, handler: async (_c, { params }) => ({ delivery: await testWebhook(params.id) }) });

route({
  method: "POST",
  path: "/admin/digest",
  summary: "Publier le récapitulatif hebdomadaire des classements (à planifier, ex. chaque lundi)",
  tags: ["Administration"],
  auth: "admin",
  handler: async () => {
    const digest = await weeklyDigest(getStore());
    const medals = ["🥇", "🥈", "🥉", "4ᵉ", "5ᵉ"];
    const facts = digest.top.map((r, i) => ({ title: medals[i] ?? `${i + 1}ᵉ`, value: `${r.label} — ${r.xp} XP` }));
    emitEvent({
      type: "leaderboard.digest",
      title: "📊 Le classement de la semaine",
      text: [
        `${digest.participants} participant·es ont cumulé ${digest.totalXp} XP cette semaine.`,
        digest.bestTeam ? `Équipe en tête : **${digest.bestTeam.team}** (${digest.bestTeam.xp} XP, ${digest.bestTeam.members} membre${digest.bestTeam.members > 1 ? "s" : ""}).` : "Renseignez votre équipe dans votre profil pour participer au classement des équipes.",
      ].join(" "),
      facts,
      data: { participants: digest.participants },
    });
    return { published: true, entries: facts.length };
  },
});

route({
  method: "POST",
  path: "/admin/rewards",
  summary: "Créditer des gemmes à un utilisateur (intégrations : présence en formation, contribution…)",
  tags: ["Administration"],
  auth: "admin",
  body: z.object({ userId: z.string().uuid(), coins: z.number().int().min(1).max(5000), reason: z.string().trim().min(3).max(120) }),
  idempotent: true,
  status: 201,
  handler: async (_c, { body, idempotencyKey }) => {
    const store = getStore();
    if (!(await store.getUser(body.userId))) throw new HttpError(404, "Utilisateur introuvable");
    return { wallet: await credit(store, body.userId, body.coins, guardUserText(body.reason, { maxLength: 120 }), "admin", idempotencyKey ?? undefined) };
  },
});

route({
  method: "POST",
  path: "/admin/me/refill",
  summary: "Recharger son propre solde à la dotation administrateur (ADMIN_STARTER_GEMS)",
  tags: ["Administration"],
  auth: "admin",
  rate: { key: "admin-refill", limit: 20 },
  handler: async (c) => {
    if (!c) throw new HttpError(400, "Réservé à un administrateur connecté (pas à la clé API).");
    const target = getConfig().adminStarterGems;
    const wallet = await getWallet(c.store, c.user.id);
    if (wallet.balance >= target) return { wallet, credited: 0 };
    const missing = target - wallet.balance;
    return { wallet: await credit(c.store, c.user.id, missing, "Recharge administrateur", "admin"), credited: missing };
  },
});

/* ------------------------------------------------------------------ */
/* Administration des joueurs                                          */
/* ------------------------------------------------------------------ */

const UserIdParam = z.string().trim().min(1).max(100);
const adminName = (c: RequestContext | null) => c?.user.displayName ?? "clé API";

async function requireUser(id: string) {
  const user = await getStore().getUser(UserIdParam.parse(id));
  if (!user) throw new HttpError(404, "Joueur introuvable");
  return user;
}

async function audit(c: RequestContext | null, target: string, action: string, detail: string) {
  await getStore().docPut("admin_audit", randomUUID(), { target, action, detail, by: adminName(c), byId: c?.user.id ?? null, at: new Date().toISOString() });
}

async function adminPlayerView(userId: string) {
  const store = getStore();
  const user = await requireUser(userId);
  const [wallet, profiles, ban, season, history] = await Promise.all([
    getWallet(store, userId),
    getProfiles(store, [userId]),
    store.docGet<BanDoc>("bans", userId),
    getActiveSeason(store),
    store.docFind<{ action: string; detail: string; by: string; at: string }>("admin_audit", { target: userId }, 200),
  ]);
  const level = levelFromXp(user.xp);
  return {
    id: user.id,
    displayName: user.displayName,
    avatar: user.avatar,
    xp: user.xp,
    level: level.level,
    levelTitle: levelTitle(level.level),
    streak: user.streak,
    lastActiveDate: user.lastActiveDate,
    createdAt: user.createdAt,
    gems: wallet.balance,
    team: profiles.get(userId)?.team ?? null,
    ban: ban ? ban.data : null,
    banMode: banMode(getConfig(), await headers()),
    season: season ? await playerSeasonStanding(store, season.id, userId) : null,
    history: history
      .map((h) => h.data)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 15),
  };
}

route({
  method: "GET",
  path: "/admin/users",
  summary: "Rechercher les joueurs (nom ou identifiant) ; sans recherche, les plus expérimentés d'abord",
  tags: ["Administration", "Joueurs"],
  auth: "admin",
  query: z.object({ q: z.string().trim().max(60).catch(""), limit: z.coerce.number().int().min(1).max(100).catch(30) }),
  handler: async (_c, { query }) => {
    const store = getStore();
    const [users, banned] = await Promise.all([store.searchUsers(query.q, query.limit), bannedIds(store)]);
    const wallets = await Promise.all(users.map((u) => getWallet(store, u.id)));
    return {
      users: users.map((u, i) => ({
        id: u.id,
        displayName: u.displayName,
        avatar: u.avatar,
        xp: u.xp,
        level: levelFromXp(u.xp).level,
        gems: wallets[i].balance,
        lastActiveDate: u.lastActiveDate,
        banned: banned.has(u.id),
      })),
    };
  },
});
route({ method: "GET", path: "/admin/users/{id}", summary: "Fiche d'un joueur : solde, niveau, saison, bannissement, historique admin", tags: ["Administration", "Joueurs"], auth: "admin", handler: async (_c, { params }) => adminPlayerView(params.id) });
route({
  method: "POST",
  path: "/admin/users/{id}/gems",
  summary: "Créditer (montant positif) ou débiter (montant négatif) des gemmes ; un débit ne rend jamais le solde négatif",
  tags: ["Administration", "Joueurs"],
  auth: "admin",
  body: z.object({ amount: z.number().int().min(-100_000).max(100_000).refine((v) => v !== 0, "Montant nul"), reason: z.string().trim().min(3).max(120) }),
  idempotent: true,
  handler: async (c, { params, body, idempotencyKey }) => {
    const user = await requireUser(params.id);
    const reason = guardUserText(body.reason, { maxLength: 120 });
    await adjustBalance(getStore(), user.id, body.amount, reason, idempotencyKey ?? undefined);
    await audit(c, user.id, "gems", `${body.amount > 0 ? "+" : ""}${body.amount} 💎 — ${reason}`);
    return adminPlayerView(user.id);
  },
});
route({
  method: "POST",
  path: "/admin/users/{id}/level",
  summary: "Fixer le niveau (XP au début du niveau) ou ajouter / retirer de l'XP totale",
  tags: ["Administration", "Joueurs"],
  auth: "admin",
  body: z.union([z.object({ level: z.number().int().min(1).max(200) }), z.object({ xpDelta: z.number().int().min(-1_000_000).max(1_000_000) })]),
  handler: async (c, { params, body }) => {
    const user = await requireUser(params.id);
    const delta = "level" in body ? xpForLevel(body.level) - user.xp : body.xpDelta;
    const updated = await getStore().adjustXp(user.id, delta);
    await audit(c, user.id, "level", `niveau ${levelFromXp(user.xp).level} → ${levelFromXp(updated.xp).level} (${user.xp} → ${updated.xp} XP)`);
    return adminPlayerView(user.id);
  },
});
route({
  method: "POST",
  path: "/admin/users/{id}/season",
  summary: "Ajuster l'XP de saison d'un joueur (bonus ou pénalité) ; saison en cours par défaut",
  tags: ["Administration", "Joueurs", "Saisons"],
  auth: "admin",
  body: z.object({ xpDelta: z.number().int().min(-100_000).max(100_000).refine((v) => v !== 0, "Ajustement nul"), seasonId: z.string().max(100).optional() }),
  handler: async (c, { params, body }) => {
    const user = await requireUser(params.id);
    const store = getStore();
    const seasonId = body.seasonId ?? (await getActiveSeason(store))?.id;
    if (!seasonId) throw new HttpError(409, "Aucune saison en cours.");
    const standing = await adjustSeasonXp(store, seasonId, user.id, body.xpDelta, adminName(c));
    await audit(c, user.id, "season", `${body.xpDelta > 0 ? "+" : ""}${body.xpDelta} XP de saison « ${standing.name} » → ${standing.rank ? `${standing.rank}e` : "hors classement"}`);
    return adminPlayerView(user.id);
  },
});
route({
  method: "POST",
  path: "/admin/users/{id}/ban",
  summary: "Bannir un joueur : accès API refusé et retrait des classements (409 sans identités durables : AUTH_MODE=sso requis hors démo locale)",
  tags: ["Administration", "Joueurs"],
  auth: "admin",
  body: z.object({ reason: z.string().trim().min(3).max(200) }),
  handler: async (c, { params, body }) => {
    const user = await requireUser(params.id);
    if (!banMode(getConfig(), await headers())) throw new HttpError(409, BAN_REQUIRES_SSO);
    if (c && c.user.id === user.id) throw new HttpError(409, "Vous ne pouvez pas vous bannir vous-même.");
    const reason = guardUserText(body.reason, { maxLength: 200 });
    await getStore().docPut<BanDoc>("bans", user.id, { reason, by: adminName(c), at: new Date().toISOString() }, user.id);
    invalidateBans();
    await audit(c, user.id, "ban", reason);
    return adminPlayerView(user.id);
  },
});
route({
  method: "DELETE",
  path: "/admin/users/{id}/ban",
  summary: "Lever le bannissement d'un joueur",
  tags: ["Administration", "Joueurs"],
  auth: "admin",
  handler: async (c, { params }) => {
    const user = await requireUser(params.id);
    await getStore().docDelete("bans", user.id);
    invalidateBans();
    await audit(c, user.id, "unban", "bannissement levé");
    return adminPlayerView(user.id);
  },
});
route({
  method: "DELETE",
  path: "/admin/seasons/{id}/chat/{messageId}",
  summary: "Supprimer un message du chat de saison (modération)",
  tags: ["Administration", "Saisons"],
  auth: "admin",
  handler: async (c, { params }) => {
    const removed = await deleteChatMessage(getStore(), params.id, params.messageId);
    if (removed) await audit(c, removed.userId, "chat", `message supprimé : « ${removed.text.slice(0, 80)} »`);
  },
});
