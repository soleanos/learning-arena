import { CARDS_BY_ID } from "@arena/domain/cards/catalog";
import { coinsForXp, dailyBonus, ITEMS_BY_ID } from "@arena/domain/economy/catalog";
import { consume, credit, getInventory, getProfile } from "../economy/wallet";
import { BADGES, computeStats, evaluateBadges, levelFromXp, levelTitle, nextStreak, todayIso, type BadgeExtras } from "@arena/domain/gamification";
import { emitEvent } from "../integrations/webhooks";
import type { BadgeView } from "@arena/domain/schemas";
import type { UserRecord } from "@arena/db/types";
import type { RequestContext } from "./context";
import { nowIso } from "@arena/domain/clock";

async function badgeExtras(ctx: RequestContext, user: UserRecord): Promise<BadgeExtras> {
  const [inventory, col] = await Promise.all([getInventory(ctx.store, user.id), ctx.store.docGet<{ cards: Record<string, number> }>("collections", user.id)]);
  const cards = Object.entries(col?.data.cards ?? {}).filter(([, n]) => n > 0);
  const cosmetics = Object.entries(inventory.items).filter(([id, n]) => n > 0 && ITEMS_BY_ID.get(id) && !ITEMS_BY_ID.get(id)!.consumable);
  return {
    level: levelFromXp(user.xp).level,
    bestStreak: user.bestStreak,
    cardsOwned: cards.length,
    legendaryOwned: cards.filter(([id]) => CARDS_BY_ID.get(id)?.rarity === "legendaire").length,
    cosmeticsOwned: cosmetics.length,
    festiveOwned: cosmetics.filter(([id]) => ITEMS_BY_ID.get(id)!.event === "christmas" || id.includes("advent")).length,
  };
}

export async function awardNewBadges(ctx: RequestContext, user: UserRecord): Promise<BadgeView[]> {
  const [activity, owned, extras] = await Promise.all([ctx.store.listActivity(user.id), ctx.store.listBadges(user.id), badgeExtras(ctx, user)]);
  const ids = evaluateBadges(computeStats(activity), user.streak, new Set(owned.keys()), extras);
  if (ids.length === 0) return [];
  await ctx.store.awardBadges(user.id, ids);
  const now = nowIso();
  return BADGES.filter((b) => ids.includes(b.id)).map((b) => ({ id: b.id, name: b.name, description: b.description, emoji: b.emoji, category: b.category, awardedAt: now }));
}

export interface ProgressOutcome {
  user: UserRecord;
  xpGained: number;
  coinsGained: number;
  levelUp: boolean;
  newBadges: BadgeView[];
  streakFrozen: boolean;
}

/**
 * Point d'entrée unique de la progression : XP, série (avec gel de série), gemmes, badges et publications.
 * `activity` est journalisée pour les statistiques et les classements par période.
 */
export async function applyProgress(
  ctx: RequestContext,
  input: { xp: number; activity: { kind: string; meta: Record<string, unknown> } | null; extraCoins?: number; reason: string },
): Promise<ProgressOutcome> {
  const before = ctx.user;
  const today = todayIso();
  let streak = nextStreak(before.lastActiveDate, today, before.streak);
  let streakFrozen = false;
  if (before.lastActiveDate && before.streak > 0) {
    const gap = Math.round((Date.parse(today) - Date.parse(before.lastActiveDate)) / 86_400_000);
    if (gap === 2 && (await getInventory(ctx.store, before.id)).items["streak-freeze"] && (await consume(ctx.store, before.id, "streak-freeze"))) {
      streak = before.streak + 1;
      streakFrozen = true;
    }
  }
  const firstToday = before.lastActiveDate !== today;
  const user = await ctx.store.applyProgress(before.id, { xpDelta: input.xp, streak, bestStreak: Math.max(before.bestStreak, streak), lastActiveDate: today });
  ctx.user = user;
  if (input.activity) await ctx.store.addActivity(user.id, input.activity.kind, input.xp, input.activity.meta);

  const coins = coinsForXp(input.xp) + (firstToday ? dailyBonus(streak) : 0) + (input.extraCoins ?? 0);
  if (coins > 0) await credit(ctx.store, user.id, coins, firstToday ? `${input.reason} + bonus quotidien` : input.reason);

  const newBadges = await awardNewBadges(ctx, user);
  const levelUp = levelFromXp(user.xp).level > levelFromXp(before.xp).level;

  const profile = await getProfile(ctx.store, user.id);
  if (profile.shareAchievements) {
    const who = `${user.avatar} ${user.displayName}`;
    if (levelUp) {
      const level = levelFromXp(user.xp).level;
      emitEvent({ type: "level.up", title: `🚀 ${who} passe au niveau ${level}`, text: `Nouveau titre : « ${levelTitle(level)} ». Bravo !`, data: { userId: user.id, level } });
    }
    for (const badge of newBadges) {
      emitEvent({ type: "badge.earned", title: `${badge.emoji} Badge « ${badge.name} » pour ${who}`, text: badge.description, data: { userId: user.id, badge: badge.id } });
    }
  }
  return { user, xpGained: input.xp, coinsGained: coins, levelUp, newBadges, streakFrozen };
}
