import { z } from "zod";
import { dailyLeaderboard, listSpecialThrones, listThrones } from "../arena/service";
import { tableLeaderboard } from "../arena/table";
import { cardsLeaderboard } from "../cards/service";
import { levelFromXp, levelTitle } from "@arena/domain/gamification";
import { listSeasonViews, seasonStandings } from "../seasons/service";
import type { RequestContext } from "../server/context";
import type { Store } from "@arena/db/types";
import { ITEMS_BY_ID } from "@arena/domain/economy/catalog";
import { getProfiles } from "./wallet";
import { nowMs } from "@arena/domain/clock";
import { withoutBanned } from "../server/bans";

export const LEADERBOARDS = ["xp", "season", "teams", "daily", "table", "cards", "thrones"] as const;
export const LeaderboardQuerySchema = z.object({
  period: z.enum(["week", "month", "all"]).catch("week"),
  limit: z.coerce.number().int().min(3).max(100).catch(20),
});

function since(period: "week" | "month" | "all"): string | null {
  if (period === "all") return null;
  return new Date(nowMs() - (period === "week" ? 7 : 30) * 86_400_000).toISOString();
}

export async function xpLeaderboard(ctx: RequestContext, period: "week" | "month" | "all", limit: number) {
  const rows = await withoutBanned(ctx.store, await ctx.store.xpSince(since(period), 1000));
  const top = rows.slice(0, limit);
  const myIndex = rows.findIndex((r) => r.userId === ctx.user.id);
  const ids = [...new Set([...top.map((r) => r.userId), ctx.user.id])];
  const [users, profiles] = await Promise.all([ctx.store.listUsers(ids), getProfiles(ctx.store, ids)]);
  const byId = new Map(users.map((u) => [u.id, u]));
  const view = (r: { userId: string; xp: number }, rank: number) => {
    const u = byId.get(r.userId);
    const p = profiles.get(r.userId);
    const level = levelFromXp(u?.xp ?? 0).level;
    return {
      rank,
      name: u?.displayName ?? "—",
      avatar: u?.avatar ?? "🙂",
      xp: r.xp,
      level,
      levelTitle: levelTitle(level),
      streak: u?.streak ?? 0,
      team: p?.team ?? null,
      title: p?.title ? (ITEMS_BY_ID.get(p.title)?.name ?? null) : null,
      frame: p?.frame ? (ITEMS_BY_ID.get(p.frame)?.preview ?? null) : null,
      isMe: r.userId === ctx.user.id,
    };
  };
  return {
    period,
    rows: top.map((r, i) => view(r, i + 1)),
    me: myIndex >= 0 ? view(rows[myIndex], myIndex + 1) : null,
  };
}

export async function teamLeaderboard(ctx: RequestContext, period: "week" | "month" | "all") {
  const rows = await withoutBanned(ctx.store, await ctx.store.xpSince(since(period), 5000));
  const profiles = await getProfiles(ctx.store, rows.map((r) => r.userId));
  const myTeam = (await getProfiles(ctx.store, [ctx.user.id])).get(ctx.user.id)?.team ?? null;
  const teams = new Map<string, { xp: number; members: number }>();
  for (const r of rows) {
    const team = profiles.get(r.userId)?.team;
    if (!team) continue;
    const t = teams.get(team) ?? { xp: 0, members: 0 };
    t.xp += r.xp;
    t.members++;
    teams.set(team, t);
  }
  return {
    period,
    rows: [...teams.entries()]
      .sort((a, b) => b[1].xp - a[1].xp)
      .slice(0, 30)
      .map(([team, t], i) => ({ rank: i + 1, team, xp: t.xp, members: t.members, average: Math.round(t.xp / t.members), isMine: team === myTeam })),
    myTeam,
  };
}

export async function getLeaderboard(ctx: RequestContext, board: (typeof LEADERBOARDS)[number], query: z.infer<typeof LeaderboardQuerySchema>) {
  switch (board) {
    case "xp":
      return xpLeaderboard(ctx, query.period, query.limit);
    case "season": {
      const seasons = await listSeasonViews(ctx.store);
      const focus = seasons.current ?? seasons.past[0] ?? null;
      const standings = focus ? await seasonStandings(ctx.store, focus.id, ctx.user.id, query.limit) : null;
      return { ...seasons, standings };
    }
    case "thrones":
      return { rows: await listThrones(ctx), special: await listSpecialThrones(ctx) };
    case "teams":
      return teamLeaderboard(ctx, query.period);
    case "daily":
      return { rows: await dailyLeaderboard(ctx) };
    case "table":
      return { rows: await tableLeaderboard(ctx) };
    case "cards":
      return { rows: await cardsLeaderboard(ctx) };
  }
}

/** Liste des équipes déjà utilisées, pour suggérer une saisie cohérente. */
export async function knownTeams(ctx: RequestContext): Promise<string[]> {
  const docs = await ctx.store.docList<{ team: string | null }>("profiles", { limit: 2000 });
  return [...new Set(docs.map((d) => d.data.team).filter((t): t is string => !!t))].sort((a, b) => a.localeCompare(b, "fr")).slice(0, 100);
}

/** Données du récapitulatif hebdomadaire : seuls les profils ayant accepté le partage sont nommés. */
export async function weeklyDigest(store: Store, limit = 5) {
  const rows = await withoutBanned(store, await store.xpSince(since("week"), 5000));
  const profiles = await getProfiles(store, rows.map((r) => r.userId));
  const top = rows.slice(0, limit);
  const users = new Map((await store.listUsers(top.map((r) => r.userId))).map((u) => [u.id, u]));
  const teams = new Map<string, { xp: number; members: number }>();
  for (const r of rows) {
    const team = profiles.get(r.userId)?.team;
    if (!team) continue;
    const t = teams.get(team) ?? { xp: 0, members: 0 };
    teams.set(team, { xp: t.xp + r.xp, members: t.members + 1 });
  }
  const bestTeam = [...teams.entries()].sort((a, b) => b[1].xp - a[1].xp)[0] ?? null;
  return {
    participants: rows.length,
    totalXp: rows.reduce((s, r) => s + r.xp, 0),
    top: top.map((r) => {
      const u = users.get(r.userId);
      const share = profiles.get(r.userId)?.shareAchievements ?? false;
      return { label: share && u ? `${u.avatar} ${u.displayName}` : "Participant·e anonyme", xp: r.xp };
    }),
    bestTeam: bestTeam ? { team: bestTeam[0], ...bestTeam[1] } : null,
  };
}
