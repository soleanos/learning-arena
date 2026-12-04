import { z } from "zod";
import { ITEMS_BY_ID } from "@arena/domain/economy/catalog";
import { deliverReward, seasonRankReward } from "../economy/rewards";
import { getProfiles } from "../economy/wallet";
import { emitEvent } from "../integrations/webhooks";
import { HttpError } from "../server/http";
import { withoutBanned } from "../server/bans";
import type { Store } from "@arena/db/types";
import { nowIso, nowMs } from "@arena/domain/clock";

export type SeasonStatus = "scheduled" | "active" | "ended" | "cancelled";

export interface SeasonStanding {
  rank: number;
  userId: string;
  name: string;
  avatar: string;
  xp: number;
}

export interface SeasonDoc {
  name: string;
  emoji: string;
  description: string;
  startsAt: string;
  endsAt: string;
  stoppedAt: string | null;
  createdAt: string;
  createdBy: string;
  finalized: { at: string; participants: number; standings: SeasonStanding[] } | null;
}

const MAX_SEASON_DAYS = 366;
const STANDINGS_SNAPSHOT = 50;
const REWARDED_PARTICIPANTS = 1000;

export const SEASON_REWARD_TIERS = [
  { ranks: "1er", reward: "500 💎 + titre « Champion·ne de saison » + cadre Lauriers" },
  { ranks: "2e – 3e", reward: "300 / 200 💎 + titre « Podium de saison » + cadre Lauriers" },
  { ranks: "4e – 10e", reward: "120 💎" },
  { ranks: "11e – 50e", reward: "50 💎" },
  { ranks: "Tous les participants", reward: "20 💎" },
];

const isoDate = z.string().trim().refine((v) => !Number.isNaN(Date.parse(v)), "Date invalide").transform((v) => new Date(v).toISOString());

export const SeasonInputSchema = z.object({
  name: z.string().trim().min(3).max(60),
  emoji: z.string().trim().min(1).max(8).catch("🌟"),
  description: z.string().trim().max(280).catch(""),
  startsAt: isoDate,
  endsAt: isoDate,
});

export const SeasonPatchSchema = z.object({
  name: z.string().trim().min(3).max(60).optional(),
  emoji: z.string().trim().min(1).max(8).optional(),
  description: z.string().trim().max(280).optional(),
  startsAt: isoDate.optional(),
  endsAt: isoDate.optional(),
});

export function effectiveEnd(s: Pick<SeasonDoc, "endsAt" | "stoppedAt">): string {
  return s.stoppedAt && s.stoppedAt < s.endsAt ? s.stoppedAt : s.endsAt;
}

export function seasonStatus(s: Pick<SeasonDoc, "startsAt" | "endsAt" | "stoppedAt">, now = nowMs()): SeasonStatus {
  if (s.stoppedAt && Date.parse(s.stoppedAt) <= Date.parse(s.startsAt)) return "cancelled";
  if (now < Date.parse(s.startsAt)) return "scheduled";
  return now < Date.parse(effectiveEnd(s)) ? "active" : "ended";
}

/** Contrôles communs à la création et à la modification : bornes cohérentes et aucun chevauchement avec une saison non terminée. */
export function validateSeasonWindow(
  window: { startsAt: string; endsAt: string },
  others: { id: string; data: Pick<SeasonDoc, "startsAt" | "endsAt" | "stoppedAt"> }[],
  now = nowMs(),
) {
  const start = Date.parse(window.startsAt);
  const end = Date.parse(window.endsAt);
  if (end <= start) throw new HttpError(400, "La date de fin doit être postérieure à la date de début.");
  if (end <= now) throw new HttpError(400, "La date de fin doit être dans le futur.");
  if (end - start < 3_600_000) throw new HttpError(400, "Une saison dure au moins une heure.");
  if (end - start > MAX_SEASON_DAYS * 86_400_000) throw new HttpError(400, `Une saison dure au plus ${MAX_SEASON_DAYS} jours.`);
  for (const other of others) {
    const status = seasonStatus(other.data, now);
    if (status === "ended" || status === "cancelled") continue;
    if (start < Date.parse(effectiveEnd(other.data)) && Date.parse(other.data.startsAt) < end) {
      throw new HttpError(409, "Ces dates chevauchent une autre saison en cours ou programmée.");
    }
  }
}

async function allSeasons(store: Store) {
  return (await store.docList<SeasonDoc>("seasons", { limit: 500 })).sort((a, b) => b.data.startsAt.localeCompare(a.data.startsAt));
}

export function seasonView(id: string, s: SeasonDoc, now = nowMs()) {
  return {
    id,
    name: s.name,
    emoji: s.emoji,
    description: s.description,
    startsAt: s.startsAt,
    endsAt: s.endsAt,
    stoppedAt: s.stoppedAt,
    effectiveEndsAt: effectiveEnd(s),
    status: seasonStatus(s, now),
    finalized: !!s.finalized,
    participants: s.finalized?.participants ?? null,
    podium: s.finalized?.standings.slice(0, 3).map(({ rank, name, avatar, xp }) => ({ rank, name, avatar, xp })) ?? [],
  };
}
export type SeasonView = ReturnType<typeof seasonView>;

export async function getActiveSeason(store: Store, now = nowMs()): Promise<{ id: string; data: SeasonDoc } | null> {
  const seasons = await allSeasons(store);
  const active = seasons.find((s) => seasonStatus(s.data, now) === "active");
  return active ? { id: active.id, data: active.data } : null;
}

export async function getSeason(store: Store, id: string) {
  const doc = await store.docGet<SeasonDoc>("seasons", id);
  if (!doc) throw new HttpError(404, "Saison introuvable");
  return doc;
}

export async function listSeasonViews(store: Store) {
  await finalizeDueSeasons(store);
  const now = nowMs();
  const views = (await allSeasons(store)).map((s) => seasonView(s.id, s.data, now));
  return {
    current: views.find((v) => v.status === "active") ?? null,
    upcoming: views.filter((v) => v.status === "scheduled").reverse(),
    past: views.filter((v) => v.status === "ended"),
    cancelled: views.filter((v) => v.status === "cancelled"),
    rewardTiers: SEASON_REWARD_TIERS,
  };
}

export async function createSeason(store: Store, input: z.input<typeof SeasonInputSchema>, createdBy: string) {
  const data = SeasonInputSchema.parse(input);
  validateSeasonWindow(data, await allSeasons(store));
  const id = `season-${nowMs().toString(36)}`;
  const doc: SeasonDoc = { ...data, stoppedAt: null, createdAt: nowIso(), createdBy, finalized: null };
  await store.docPut("seasons", id, doc);
  if (seasonStatus(doc) === "active") announceStart(doc);
  return seasonView(id, doc);
}

function announceStart(s: SeasonDoc) {
  emitEvent({
    type: "season.started",
    title: `${s.emoji} La saison « ${s.name} » commence !`,
    text: `Classement de saison ouvert jusqu'au ${new Date(effectiveEnd(s)).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}. Le Trône de saison est à prendre.`,
    data: { name: s.name, startsAt: s.startsAt, endsAt: s.endsAt },
  });
}

export async function updateSeason(store: Store, id: string, patch: z.input<typeof SeasonPatchSchema>) {
  const input = SeasonPatchSchema.parse(patch);
  const { data: current } = await getSeason(store, id);
  const status = seasonStatus(current);
  if (status === "ended" || status === "cancelled") throw new HttpError(409, "Cette saison est terminée : elle ne peut plus être modifiée.");
  if (status === "active" && input.startsAt && input.startsAt !== current.startsAt) {
    throw new HttpError(409, "La saison a déjà commencé : seule sa date de fin peut changer.");
  }
  const next: SeasonDoc = { ...current, ...input };
  if (input.startsAt || input.endsAt) validateSeasonWindow(next, (await allSeasons(store)).filter((s) => s.id !== id));
  await store.docPut("seasons", id, next);
  return seasonView(id, next);
}

/** Arrêt immédiat : une saison programmée est annulée, une saison en cours est clôturée et récompensée. */
export async function stopSeason(store: Store, id: string) {
  const { data: current } = await getSeason(store, id);
  const status = seasonStatus(current);
  if (status === "ended" || status === "cancelled") throw new HttpError(409, "Cette saison est déjà terminée.");
  await store.docPut("seasons", id, { ...current, stoppedAt: nowIso() });
  await finalizeDueSeasons(store);
  return seasonView(id, (await getSeason(store, id)).data);
}

interface SeasonAdjustDoc {
  seasonId: string;
  userId: string;
  xp: number;
  by: string;
  updatedAt: string;
}

/** XP de saison = XP des activités dans la fenêtre + ajustements administrateur ; les comptes bannis sont exclus. */
async function seasonRows(store: Store, seasonId: string, s: SeasonDoc, limit: number): Promise<{ userId: string; xp: number }[]> {
  const [raw, adjustments] = await Promise.all([store.xpSince(s.startsAt, Math.max(limit, REWARDED_PARTICIPANTS), effectiveEnd(s)), store.docFind<SeasonAdjustDoc>("season_adjust", { seasonId }, 5000)]);
  const totals = new Map(raw.map((r) => [r.userId, r.xp]));
  for (const a of adjustments) totals.set(a.data.userId, (totals.get(a.data.userId) ?? 0) + a.data.xp);
  const rows = [...totals.entries()].map(([userId, xp]) => ({ userId, xp })).filter((r) => r.xp > 0);
  return (await withoutBanned(store, rows)).sort((a, b) => b.xp - a.xp).slice(0, limit);
}

/** Ajuste l'XP de saison d'un joueur (bonus ou pénalité) ; impossible une fois la saison clôturée et récompensée. */
export async function adjustSeasonXp(store: Store, seasonId: string, userId: string, delta: number, by: string) {
  const { data: s } = await getSeason(store, seasonId);
  const status = seasonStatus(s);
  if (s.finalized || status === "cancelled") throw new HttpError(409, "Saison clôturée : son classement est figé et les récompenses sont distribuées.");
  if (status === "scheduled") throw new HttpError(409, "Cette saison n'a pas encore commencé.");
  await store.atomic(async (tx) => {
    const id = `${seasonId}:${userId}`;
    const current = (await tx.get<SeasonAdjustDoc>("season_adjust", id))?.data.xp ?? 0;
    await tx.put<SeasonAdjustDoc>("season_adjust", id, { seasonId, userId, xp: current + delta, by, updatedAt: nowIso() }, userId);
  });
  return playerSeasonStanding(store, seasonId, userId);
}

/** Position d'un joueur dans une saison (XP et rang), ou null s'il n'y participe pas. */
export async function playerSeasonStanding(store: Store, seasonId: string, userId: string) {
  const { data: s } = await getSeason(store, seasonId);
  if (s.finalized) {
    const row = s.finalized.standings.find((r) => r.userId === userId);
    return { seasonId, name: s.name, finalized: true, xp: row?.xp ?? 0, rank: row?.rank ?? null };
  }
  const rows = await seasonRows(store, seasonId, s, REWARDED_PARTICIPANTS);
  const index = rows.findIndex((r) => r.userId === userId);
  return { seasonId, name: s.name, finalized: false, xp: index >= 0 ? rows[index].xp : 0, rank: index >= 0 ? index + 1 : null };
}

async function buildStandings(store: Store, seasonId: string, s: SeasonDoc, limit: number): Promise<{ rows: { userId: string; xp: number }[]; standings: SeasonStanding[] }> {
  const rows = await seasonRows(store, seasonId, s, limit);
  const top = rows.slice(0, STANDINGS_SNAPSHOT);
  const users = new Map((await store.listUsers(top.map((r) => r.userId))).map((u) => [u.id, u]));
  return {
    rows,
    standings: top.map((r, i) => ({ rank: i + 1, userId: r.userId, name: users.get(r.userId)?.displayName ?? "—", avatar: users.get(r.userId)?.avatar ?? "🙂", xp: r.xp })),
  };
}

/** Clôture paresseuse des saisons échues : classement figé puis récompenses, une seule fois grâce au verrou `finalized`. */
export async function finalizeDueSeasons(store: Store) {
  const due = (await allSeasons(store)).filter((s) => !s.data.finalized && seasonStatus(s.data) === "ended");
  for (const season of due) {
    const { rows, standings } = await buildStandings(store, season.id, season.data, REWARDED_PARTICIPANTS);
    const claimed = await store.atomic(async (tx) => {
      const fresh = (await tx.get<SeasonDoc>("seasons", season.id))?.data;
      if (!fresh || fresh.finalized) return false;
      await tx.put("seasons", season.id, { ...fresh, finalized: { at: nowIso(), participants: rows.length, standings } });
      return true;
    });
    if (!claimed) continue;
    for (const [i, row] of rows.entries()) {
      const rank = i + 1;
      await deliverReward(
        store,
        row.userId,
        `season:${season.id}`,
        "season",
        `${season.data.emoji} Saison « ${season.data.name} » : ${rank === 1 ? "champion·ne !" : `${rank}e place`}`,
        `${row.xp} XP gagnés pendant la saison, ${rank}e sur ${rows.length}.`,
        seasonRankReward(rank),
      );
    }
    const podium = standings.slice(0, 3);
    const shared = await getProfiles(store, podium.map((p) => p.userId));
    emitEvent({
      type: "season.ended",
      title: `${season.data.emoji} Fin de la saison « ${season.data.name} »`,
      text: rows.length ? `${rows.length} participant·e·s récompensé·e·s. Bravo au podium !` : "Aucun participant cette fois-ci.",
      facts: podium.map((p) => ({ title: ["🥇", "🥈", "🥉"][p.rank - 1], value: `${shared.get(p.userId)?.shareAchievements ? `${p.avatar} ${p.name}` : "Participant·e anonyme"} · ${p.xp} XP` })),
      data: { seasonId: season.id, participants: rows.length },
    });
  }
}

/** Classement d'une saison : en direct pendant la saison, figé une fois clôturée. */
export async function seasonStandings(store: Store, id: string, viewerId: string | null, limit = 50) {
  await finalizeDueSeasons(store);
  const { data: s } = await getSeason(store, id);
  let standings: SeasonStanding[];
  let me: SeasonStanding | null = null;
  if (s.finalized) {
    standings = s.finalized.standings;
    me = standings.find((r) => r.userId === viewerId) ?? null;
  } else {
    const built = await buildStandings(store, id, s, REWARDED_PARTICIPANTS);
    standings = built.standings;
    const myIndex = viewerId ? built.rows.findIndex((r) => r.userId === viewerId) : -1;
    if (viewerId && myIndex >= 0) {
      const u = (await store.listUsers([viewerId]))[0];
      me = { rank: myIndex + 1, userId: viewerId, name: u?.displayName ?? "—", avatar: u?.avatar ?? "🙂", xp: built.rows[myIndex].xp };
    }
  }
  const top = standings.slice(0, limit);
  const profiles = await getProfiles(store, [...new Set([...top.map((r) => r.userId), ...(viewerId ? [viewerId] : [])])]);
  const row = (r: SeasonStanding) => {
    const p = profiles.get(r.userId);
    return {
      rank: r.rank,
      name: r.name,
      avatar: r.avatar,
      xp: r.xp,
      title: p?.title ? (ITEMS_BY_ID.get(p.title)?.name ?? null) : null,
      frame: p?.frame ? (ITEMS_BY_ID.get(p.frame)?.preview ?? null) : null,
      isMe: r.userId === viewerId,
    };
  };
  return { season: seasonView(id, s), rows: top.map(row), me: me ? row(me) : null, rewardTiers: SEASON_REWARD_TIERS };
}
