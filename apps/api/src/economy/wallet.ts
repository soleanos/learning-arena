import { randomUUID } from "node:crypto";
import { HttpError } from "../server/http";
import type { DocTx, Store } from "@arena/db/types";
import { EquipRequestSchema, isEventOpen, ITEMS_BY_ID, SHOP_EVENTS, type ShopItem } from "@arena/domain/economy/catalog";
import { nowIso } from "@arena/domain/clock";
import { COMPANIONS, companionFromItem, DEFAULT_COMPANION } from "@arena/domain/companions";

export interface WalletDoc {
  balance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
}

export interface LedgerEntry {
  amount: number;
  balanceAfter: number;
  reason: string;
  ref: string | null;
  at: string;
}

export interface InventoryDoc {
  items: Record<string, number>;
}

export interface ProfileDoc {
  team: string | null;
  title: string | null;
  frame: string | null;
  palette: string | null;
  mascot: string | null;
  /** Compagnon choisi (« companion-pip ») ; null tant que le joueur n'a pas fait son choix. */
  companion: string | null;
  shareAchievements: boolean;
}

export const DEFAULT_PROFILE: ProfileDoc = { team: null, title: null, frame: null, palette: null, mascot: null, companion: null, shareAchievements: false };

export async function getWallet(store: Store, userId: string): Promise<WalletDoc> {
  return (await store.docGet<WalletDoc>("wallets", userId))?.data ?? { balance: 0, lifetimeEarned: 0, lifetimeSpent: 0 };
}

export async function getInventory(store: Store, userId: string): Promise<InventoryDoc> {
  return (await store.docGet<InventoryDoc>("inventories", userId))?.data ?? { items: {} };
}

export async function getProfile(store: Store, userId: string): Promise<ProfileDoc> {
  return { ...DEFAULT_PROFILE, ...(await store.docGet<ProfileDoc>("profiles", userId))?.data };
}

export async function getProfiles(store: Store, userIds: string[]): Promise<Map<string, ProfileDoc>> {
  const docs = await Promise.all(userIds.map((id) => store.docGet<ProfileDoc>("profiles", id)));
  return new Map(userIds.map((id, i) => [id, { ...DEFAULT_PROFILE, ...docs[i]?.data }]));
}

/** Voix du tuteur IA : celle du compagnon choisi par le joueur. */
export async function companionPersona(store: Store, userId: string): Promise<string> {
  const id = companionFromItem((await getProfile(store, userId)).companion) ?? DEFAULT_COMPANION;
  return COMPANIONS[id].persona;
}

async function applyMovement(tx: DocTx, userId: string, amount: number, reason: string, ref: string | null): Promise<WalletDoc> {
  const wallet = (await tx.get<WalletDoc>("wallets", userId))?.data ?? { balance: 0, lifetimeEarned: 0, lifetimeSpent: 0 };
  if (wallet.balance + amount < 0) throw new HttpError(409, `Solde insuffisant : il vous manque ${-(wallet.balance + amount)} gemmes.`);
  const next: WalletDoc = {
    balance: wallet.balance + amount,
    lifetimeEarned: wallet.lifetimeEarned + Math.max(0, amount),
    lifetimeSpent: wallet.lifetimeSpent + Math.max(0, -amount),
  };
  await tx.put("wallets", userId, next, userId);
  const entry: LedgerEntry = { amount, balanceAfter: next.balance, reason, ref, at: nowIso() };
  await tx.put("ledger", randomUUID(), entry, userId);
  return next;
}

/** Crédit de gemmes, tracé dans le registre ; une clé d'idempotence évite tout double crédit. */
export async function credit(store: Store, userId: string, amount: number, reason: string, ref: string | null = null, idempotencyKey?: string): Promise<WalletDoc> {
  if (amount <= 0) return getWallet(store, userId);
  return store.atomic(async (tx) => {
    if (idempotencyKey) {
      const seen = await tx.get("idempotency", `${userId}:${idempotencyKey}`);
      if (seen) return (await tx.get<WalletDoc>("wallets", userId))!.data;
      await tx.put("idempotency", `${userId}:${idempotencyKey}`, { at: nowIso() }, userId);
    }
    return applyMovement(tx, userId, amount, reason, ref);
  });
}

/** Mouvement administrateur signé (crédit ou débit), tracé et idempotent ; un débit ne rend jamais le solde négatif. */
export async function adjustBalance(store: Store, userId: string, amount: number, reason: string, idempotencyKey?: string): Promise<WalletDoc> {
  if (amount === 0) return getWallet(store, userId);
  return store.atomic(async (tx) => {
    if (idempotencyKey) {
      const seen = await tx.get("idempotency", `${userId}:${idempotencyKey}`);
      if (seen) return (await tx.get<WalletDoc>("wallets", userId))?.data ?? { balance: 0, lifetimeEarned: 0, lifetimeSpent: 0 };
      await tx.put("idempotency", `${userId}:${idempotencyKey}`, { at: nowIso() }, userId);
    }
    const balance = (await tx.get<WalletDoc>("wallets", userId))?.data.balance ?? 0;
    if (balance + amount < 0) throw new HttpError(409, `Solde insuffisant : ce joueur n'a que ${balance} gemmes.`);
    return applyMovement(tx, userId, amount, reason, "admin");
  });
}

export async function listLedger(store: Store, userId: string, limit = 50) {
  return (await store.docList<LedgerEntry>("ledger", { owner: userId, limit })).map((d) => ({ id: d.id, ...d.data }));
}

export interface PurchaseResult {
  item: ShopItem;
  quantity: number;
  wallet: WalletDoc;
  inventory: InventoryDoc;
}

/** Achat atomique : contrôle du niveau, du solde et des quantités ; rejouable sans effet grâce à la clé d'idempotence. */
export async function purchase(
  store: Store,
  userId: string,
  level: number,
  itemId: string,
  quantity: number,
  idempotencyKey: string | null,
  opts: { seasonActive?: boolean; now?: Date } = {},
): Promise<PurchaseResult> {
  const item = ITEMS_BY_ID.get(itemId);
  if (!item) throw new HttpError(404, "Article introuvable");
  if (item.category === "companion") throw new HttpError(409, "Les compagnons sont gratuits : choisissez-le directement.");
  if (item.exclusive) throw new HttpError(403, `Récompense exclusive, non vendue : ${item.exclusive}.`);
  if (item.seasonal && !opts.seasonActive) throw new HttpError(403, "Article de saison : disponible uniquement pendant une saison en cours.");
  if (item.event && !isEventOpen(item.event, opts.now)) {
    const e = SHOP_EVENTS[item.event];
    throw new HttpError(403, `Article ${e.name} : disponible uniquement ${e.label.toLowerCase()}.`);
  }
  if (item.minLevel && level < item.minLevel) throw new HttpError(403, `Cet article se débloque au niveau ${item.minLevel}.`);
  const qty = item.consumable ? quantity : 1;

  return store.atomic(async (tx) => {
    if (idempotencyKey) {
      const previous = await tx.get<PurchaseResult>("idempotency", `${userId}:${idempotencyKey}`);
      if (previous) return previous.data;
    }
    const inventory = (await tx.get<InventoryDoc>("inventories", userId))?.data ?? { items: {} };
    const owned = inventory.items[item.id] ?? 0;
    if (!item.consumable && owned > 0) throw new HttpError(409, "Vous possédez déjà cet article.");
    if (item.maxQuantity && owned + qty > item.maxQuantity) throw new HttpError(409, `Quantité maximale atteinte (${item.maxQuantity}).`);
    const wallet = await applyMovement(tx, userId, -item.price * qty, `Achat : ${item.name}${qty > 1 ? ` ×${qty}` : ""}`, item.id);
    const nextInventory: InventoryDoc = { items: { ...inventory.items, [item.id]: owned + qty } };
    await tx.put("inventories", userId, nextInventory, userId);
    const result: PurchaseResult = { item, quantity: qty, wallet, inventory: nextInventory };
    if (idempotencyKey) await tx.put("idempotency", `${userId}:${idempotencyKey}`, result, userId);
    return result;
  });
}

/** Consomme un objet si disponible ; renvoie false sans erreur s'il n'y en a plus. */
export async function consume(store: Store, userId: string, itemId: string): Promise<boolean> {
  return store.atomic(async (tx) => {
    const inventory = (await tx.get<InventoryDoc>("inventories", userId))?.data ?? { items: {} };
    const owned = inventory.items[itemId] ?? 0;
    if (owned <= 0) return false;
    await tx.put("inventories", userId, { items: { ...inventory.items, [itemId]: owned - 1 } }, userId);
    return true;
  });
}

export async function grantItem(store: Store, userId: string, itemId: string, quantity = 1) {
  await store.atomic(async (tx) => {
    const inventory = (await tx.get<InventoryDoc>("inventories", userId))?.data ?? { items: {} };
    await tx.put("inventories", userId, { items: { ...inventory.items, [itemId]: (inventory.items[itemId] ?? 0) + quantity } }, userId);
  });
}

/** Octroie un objet non consommable s'il n'est pas déjà possédé ; renvoie true si l'objet a été ajouté. */
export async function grantUnique(store: Store, userId: string, itemId: string): Promise<boolean> {
  return store.atomic(async (tx) => {
    const inventory = (await tx.get<InventoryDoc>("inventories", userId))?.data ?? { items: {} };
    if (inventory.items[itemId]) return false;
    await tx.put("inventories", userId, { items: { ...inventory.items, [itemId]: 1 } }, userId);
    return true;
  });
}

export async function equip(store: Store, userId: string, input: { slot: string; itemId: string | null }): Promise<{ profile: ProfileDoc; avatar: string | null }> {
  const { slot, itemId } = EquipRequestSchema.parse(input);
  const item = itemId ? ITEMS_BY_ID.get(itemId) : null;
  if (itemId && (!item || item.category !== slot)) throw new HttpError(400, "Cet article ne correspond pas à cet emplacement.");
  if (slot === "companion" && !itemId) throw new HttpError(400, "Choisissez un compagnon.");
  if (itemId && slot !== "companion") {
    const inventory = await getInventory(store, userId);
    if (!inventory.items[itemId]) throw new HttpError(403, "Achetez d'abord cet article dans la boutique.");
  }
  if (slot === "avatar") return { profile: await getProfile(store, userId), avatar: item?.preview ?? null };
  return store.atomic(async (tx) => {
    const profile = { ...DEFAULT_PROFILE, ...(await tx.get<ProfileDoc>("profiles", userId))?.data, [slot]: itemId };
    await tx.put("profiles", userId, profile, userId);
    return { profile, avatar: null };
  });
}

export async function updateProfile(store: Store, userId: string, patch: Partial<Pick<ProfileDoc, "team" | "shareAchievements">>): Promise<ProfileDoc> {
  return store.atomic(async (tx) => {
    const profile = { ...DEFAULT_PROFILE, ...(await tx.get<ProfileDoc>("profiles", userId))?.data, ...patch };
    await tx.put("profiles", userId, profile, userId);
    return profile;
  });
}
