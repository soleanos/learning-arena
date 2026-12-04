import type { Store } from "@arena/db/types";
import { ITEMS_BY_ID } from "@arena/domain/economy/catalog";
import { credit, getInventory, grantItem, grantUnique } from "./wallet";
import { nowIso } from "@arena/domain/clock";
import type { RewardSource, RewardNotice } from "@arena/domain/views";
export type { RewardSource, RewardNotice } from "@arena/domain/views";


export interface RewardBundle {
  gems: number;
  items: { id: string; qty: number }[];
}

interface DrawEntry {
  weight: number;
  bundle: RewardBundle;
}

const gems = (n: number): RewardBundle => ({ gems: n, items: [] });
const item = (id: string, qty = 1): RewardBundle => ({ gems: 0, items: [{ id, qty }] });

/** Tirage du Trône du jour : bonus aléatoire ajouté à la récompense de base. */
export const DAILY_THRONE_TABLE: DrawEntry[] = [
  { weight: 18, bundle: gems(80) },
  { weight: 14, bundle: gems(120) },
  { weight: 8, bundle: gems(150) },
  { weight: 15, bundle: item("card-booster") },
  { weight: 12, bundle: item("joker-5050", 3) },
  { weight: 10, bundle: item("streak-freeze") },
  { weight: 10, bundle: item("second-chance", 2) },
  { weight: 8, bundle: item("title-throne-daily") },
  { weight: 5, bundle: item("card-booster-prestige") },
];

/** Tirage du Trône de saison. */
export const SEASON_THRONE_TABLE: DrawEntry[] = [
  { weight: 30, bundle: item("frame-throne") },
  { weight: 25, bundle: item("card-booster-prestige", 2) },
  { weight: 25, bundle: gems(400) },
  { weight: 20, bundle: item("card-booster", 3) },
];

export const DAILY_THRONE_BASE: RewardBundle = gems(50);
export const SEASON_THRONE_BASE: RewardBundle = { gems: 300, items: [{ id: "title-throne-season", qty: 1 }] };

export function drawReward(table: DrawEntry[], random: () => number = Math.random): RewardBundle {
  const total = table.reduce((s, e) => s + e.weight, 0);
  let roll = random() * total;
  for (const entry of table) {
    roll -= entry.weight;
    if (roll < 0) return entry.bundle;
  }
  return table[table.length - 1].bundle;
}

export function mergeBundles(...bundles: RewardBundle[]): RewardBundle {
  const items = new Map<string, number>();
  for (const b of bundles) for (const i of b.items) items.set(i.id, (items.get(i.id) ?? 0) + i.qty);
  return { gems: bundles.reduce((s, b) => s + b.gems, 0), items: [...items].map(([id, qty]) => ({ id, qty })) };
}

/** Récompense du classement de saison selon le rang final. */
export function seasonRankReward(rank: number): RewardBundle {
  if (rank === 1) return { gems: 500, items: [{ id: "title-season-champion", qty: 1 }, { id: "frame-season-laurel", qty: 1 }] };
  if (rank <= 3) return { gems: rank === 2 ? 300 : 200, items: [{ id: "title-season-podium", qty: 1 }, { id: "frame-season-laurel", qty: 1 }] };
  if (rank <= 10) return gems(120);
  if (rank <= 50) return gems(50);
  return gems(20);
}

/**
 * Livre une récompense une seule fois par clé : l'avis est réservé atomiquement avant tout crédit.
 * Les objets uniques déjà possédés et les consommables au plafond sont convertis en gemmes.
 */
export async function deliverReward(
  store: Store,
  userId: string,
  key: string,
  source: RewardSource,
  title: string,
  detail: string,
  bundle: RewardBundle,
): Promise<RewardNotice | null> {
  const noticeId = `${key}:${userId}`;
  const claimed = await store.atomic(async (tx) => {
    if (await tx.get("reward_notices", noticeId)) return false;
    await tx.put("reward_notices", noticeId, { source, title, detail, gems: 0, items: [], at: nowIso(), pending: true }, userId);
    return true;
  });
  if (!claimed) return null;

  let totalGems = bundle.gems;
  const delivered: RewardNotice["items"] = [];
  const inventory = await getInventory(store, userId);
  for (const { id, qty } of bundle.items) {
    const shopItem = ITEMS_BY_ID.get(id);
    if (!shopItem) continue;
    if (shopItem.consumable) {
      const room = shopItem.maxQuantity ? Math.max(0, shopItem.maxQuantity - (inventory.items[id] ?? 0)) : qty;
      const granted = Math.min(qty, room);
      if (granted > 0) {
        await grantItem(store, userId, id, granted);
        delivered.push({ id, name: shopItem.name, preview: shopItem.preview, qty: granted });
      }
      totalGems += (qty - granted) * Math.max(40, Math.round(shopItem.price / 2));
    } else if (await grantUnique(store, userId, id)) {
      delivered.push({ id, name: shopItem.name, preview: shopItem.preview, qty: 1 });
    } else {
      totalGems += 100;
    }
  }
  if (totalGems > 0) await credit(store, userId, totalGems, title, key, `reward:${key}`);
  const notice: RewardNotice = { source, title, detail, gems: totalGems, items: delivered, at: nowIso() };
  await store.docPut("reward_notices", noticeId, notice, userId);
  return notice;
}

export async function listRewardNotices(store: Store, userId: string, limit = 20) {
  const docs = await store.docList<RewardNotice & { pending?: boolean }>("reward_notices", { owner: userId, limit });
  return docs
    .filter((d) => !d.data.pending)
    .map((d) => ({ id: d.id, ...d.data }))
    .sort((a, b) => b.at.localeCompare(a.at));
}
