import type { Store } from "@arena/db/types";
import { demoAdminAllowed } from "./demo-admin";

/**
 * "durable" : identité SSO obligatoire, le joueur ne peut pas en recréer une autre.
 * "demo"    : poste de démo local isolé, pour tester la fonctionnalité.
 * null      : identités anonymes (AUTH_MODE=browser ou hybrid) ; un bannissement serait contourné en effaçant les cookies.
 */
export type BanMode = "durable" | "demo" | null;

export function banMode(config: Parameters<typeof demoAdminAllowed>[0], headers: Pick<Headers, "get">): BanMode {
  if (config.auth.mode === "sso") return "durable";
  return demoAdminAllowed(config, headers) ? "demo" : null;
}

export const BAN_REQUIRES_SSO =
  "Le bannissement exige des identités durables (AUTH_MODE=sso) : avec des identités anonymes, un joueur banni en recréerait une en effaçant ses cookies.";

export interface BanDoc {
  reason: string;
  by: string;
  at: string;
}

const TTL_MS = 15_000;
const globalForBans = globalThis as unknown as { __arenaBans?: { ids: Set<string>; at: number } | null };

/**
 * Identifiants bannis, mis en cache 15 s par processus (une lecture par requête serait coûteuse).
 * Avec plusieurs instances, un bannissement prend donc effet partout en 15 s maximum.
 */
export async function bannedIds(store: Store): Promise<Set<string>> {
  const cached = globalForBans.__arenaBans;
  if (cached && Date.now() - cached.at < TTL_MS) return cached.ids;
  const docs = await store.docList<BanDoc>("bans", { limit: 10_000 });
  const ids = new Set(docs.map((d) => d.id));
  globalForBans.__arenaBans = { ids, at: Date.now() };
  return ids;
}

export async function isBanned(store: Store, userId: string): Promise<boolean> {
  return (await bannedIds(store)).has(userId);
}

export function invalidateBans() {
  globalForBans.__arenaBans = null;
}

/** Retire les joueurs bannis d'une liste de lignes de classement. */
export async function withoutBanned<T extends { userId: string }>(store: Store, rows: T[]): Promise<T[]> {
  const banned = await bannedIds(store);
  return banned.size ? rows.filter((r) => !banned.has(r.userId)) : rows;
}
