import { ITEMS_BY_ID, isEventOpen, parisDate, SHOP_EVENTS } from "@arena/domain/economy/catalog";
import { deliverReward, type RewardBundle, type RewardNotice } from "../economy/rewards";
import { HttpError } from "../server/http";
import type { Store } from "@arena/db/types";
import { now as clockNow } from "@arena/domain/clock";
import type { AdventDayView, AdventView } from "@arena/domain/views";
export type { AdventDayView, AdventView } from "@arena/domain/views";

/**
 * Horloge des événements : suit l'horloge métier (date simulée par un administrateur).
 * EVENTS_PREVIEW_DATE (AAAA-MM-JJ), si défini, force en priorité la date des seuls événements.
 */
export function eventNow(env: NodeJS.ProcessEnv = process.env): Date {
  const preview = env.EVENTS_PREVIEW_DATE?.trim();
  if (preview && /^\d{4}-\d{2}-\d{2}$/.test(preview)) {
    const d = new Date(`${preview}T12:00:00Z`);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return clockNow();
}

export interface AdventGift {
  day: number;
  label: string;
  emoji: string;
  bundle: RewardBundle;
}

const g = (day: number, emoji: string, label: string, gems: number, items: [string, number][] = []): AdventGift => ({
  day,
  emoji,
  label,
  bundle: { gems, items: items.map(([id, qty]) => ({ id, qty })) },
});

/** Un cadeau différent chaque jour, avec une montée en puissance jusqu'au 25. */
export const ADVENT_GIFTS: AdventGift[] = [
  g(1, "💎", "Une poignée de gemmes pour lancer les fêtes", 60),
  g(2, "🎭", "Deux jokers 50/50", 0, [["joker-5050", 2]]),
  g(3, "🃏", "Un booster de cartes", 0, [["card-booster", 1]]),
  g(4, "🧊", "Un gel de série pour souffler", 0, [["streak-freeze", 1]]),
  g(5, "💡", "Trois indices offerts", 0, [["free-hint", 3]]),
  g(6, "🍪", "L'avatar Pain d'épices, introuvable en boutique", 0, [["avatar-advent-gingerbread", 1]]),
  g(7, "💎", "Un sac de gemmes", 100),
  g(8, "❤️‍🩹", "Deux secondes chances", 0, [["second-chance", 2]]),
  g(9, "🃏", "Un booster et quelques gemmes", 40, [["card-booster", 1]]),
  g(10, "🎅", "L'avatar Père Noël", 0, [["avatar-xmas-santa", 1]]),
  g(11, "🎭", "Jokers et indices", 0, [["joker-5050", 2], ["free-hint", 2]]),
  g(12, "🗓️", "Le titre exclusif « Maître·sse de l'Avent »", 0, [["title-advent", 1]]),
  g(13, "💎", "Un coffret de gemmes", 150),
  g(14, "🧶", "Le bonnet de Père Noël pour la mascotte", 0, [["mascot-santa", 1]]),
  g(15, "🎁", "Un booster de Noël (1 épique garantie)", 0, [["card-booster-festive", 1]]),
  g(16, "🧊", "Deux gels de série", 0, [["streak-freeze", 2]]),
  g(17, "🎄", "Le titre « Esprit de Noël »", 0, [["title-xmas-spirit", 1]]),
  g(18, "💎", "Un coffre de gemmes", 200),
  g(19, "🍬", "Le cadre Sucre d'orge", 0, [["frame-xmas-candy", 1]]),
  g(20, "🃏", "Deux boosters de cartes", 0, [["card-booster", 2]]),
  g(21, "🦌", "Les bois de renne pour la mascotte", 0, [["mascot-antlers", 1]]),
  g(22, "💎", "Un booster Prestige et des gemmes", 100, [["card-booster-prestige", 1]]),
  g(23, "✨", "Le cadre Guirlande", 0, [["frame-xmas-garland", 1]]),
  g(24, "🎁", "La veille de Noël : deux boosters de Noël", 150, [["card-booster-festive", 2]]),
  g(25, "⭐", "Joyeux Noël ! Le cadre exclusif Étoile du Berger", 300, [["frame-advent-star", 1]]),
];

const adventKey = (year: number, day: number) => `advent-${year}-12-${String(day).padStart(2, "0")}`;

function revealItems(bundle: RewardBundle) {
  return bundle.items.flatMap(({ id, qty }) => {
    const item = ITEMS_BY_ID.get(id);
    return item ? [{ id, name: item.name, preview: item.preview, qty }] : [];
  });
}

export async function getAdvent(store: Store, userId: string, now: Date = eventNow()): Promise<AdventView> {
  const d = parisDate(now);
  const open = isEventOpen("christmas", now);
  const today = open ? d.day : null;
  const claimed = await Promise.all(ADVENT_GIFTS.map((gift) => store.docGet("reward_notices", `${adventKey(d.year, gift.day)}:${userId}`)));

  const days = ADVENT_GIFTS.map((gift, i): AdventDayView => {
    const past = d.month === 12 && d.day > gift.day;
    const state = claimed[i] ? "claimed" : today === gift.day ? "today" : past ? "missed" : "locked";
    const reveal = state === "claimed" || state === "missed";
    return {
      day: gift.day,
      emoji: reveal ? gift.emoji : "🎁",
      label: reveal ? gift.label : "Surprise !",
      state,
      items: reveal ? revealItems(gift.bundle) : [],
      gems: reveal ? gift.bundle.gems : 0,
    };
  });

  return {
    id: "advent",
    name: "Calendrier des fêtes de fin d'année",
    description: "Une case à ouvrir chaque jour du 1er au 25 décembre : gemmes, boosters, jokers et cosmétiques exclusifs. Une case non ouverte le jour même est perdue !",
    year: d.year,
    open,
    today,
    claimedCount: claimed.filter(Boolean).length,
    days,
    window: SHOP_EVENTS.christmas.label,
  };
}

export async function claimAdvent(store: Store, userId: string, now: Date = eventNow()): Promise<RewardNotice> {
  if (!isEventOpen("christmas", now)) throw new HttpError(403, "Le calendrier de l'Avent s'ouvre du 1er au 25 décembre.");
  const d = parisDate(now);
  const gift = ADVENT_GIFTS.find((x) => x.day === d.day);
  if (!gift) throw new HttpError(404, "Aucune case pour aujourd'hui.");
  const notice = await deliverReward(store, userId, adventKey(d.year, d.day), "advent", `Calendrier de l'Avent : case du ${d.day} décembre`, gift.label, gift.bundle);
  if (!notice) throw new HttpError(409, "Vous avez déjà ouvert la case du jour : revenez demain !");
  return notice;
}
