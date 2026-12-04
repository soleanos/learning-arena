import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { cookies, headers, type CookieJar } from "../http/request-context";
import { getConfig, LLM_MODE_COOKIE, resolveLlmMode, SSO_COOKIE, USER_COOKIE, type AppConfig, type LlmMode } from "../config";
import { randomIdentity } from "@arena/domain/gamification";
import { getStore, type Store } from "../store";
import type { UserRecord } from "@arena/db/types";
import { HttpError } from "./http";
import { isBanned } from "./bans";
import { syncClock } from "./clock";
import { DEMO_ADMIN_COOKIE, demoAdminAllowed } from "./demo-admin";
import { enterRequestScope } from "./request-scope";
import { readSession, type SsoIdentity } from "./sso";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface RequestContext {
  user: UserRecord;
  store: Store;
  llmMode: LlmMode;
  /** Adresse e-mail de l'identité SSO (null en mode navigateur). */
  email?: string | null;
  authVia?: "sso" | "browser";
  /** Rôle administrateur temporaire du poste de démo local (voir demo-admin.ts). */
  demoAdmin?: boolean;
}

export function isUuid(value: string | undefined | null): value is string {
  return !!value && UUID_RE.test(value);
}

/** Identifiant stable dérivé d'un identifiant SSO (format UUID v5). */
export function uuidFromIdentity(identity: string): string {
  const hex = createHash("sha256").update(`arena:${identity.trim().toLowerCase()}`).digest("hex");
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Identité SSO : en-tête posé par un reverse proxy de confiance, ou session OIDC signée. */
export async function resolveSsoIdentity(config: AppConfig, jar: CookieJar): Promise<SsoIdentity | null> {
  if (config.auth.sso === "header" && config.authHeader) {
    const h = await headers();
    const identity = h.get(config.authHeader)?.trim();
    if (!identity) return null;
    if (config.authProxySignature) {
      const supplied = Buffer.from(h.get("x-auth-proxy-signature") || "");
      const expected = Buffer.from(config.authProxySignature);
      if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
        throw new HttpError(401, "Proxy SSO non authentifié");
      }
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity)) throw new HttpError(401, "Identité SSO invalide");
    return { email: identity.toLowerCase(), name: (config.authNameHeader && h.get(config.authNameHeader)?.trim()) || null };
  }
  if (config.auth.sso === "oidc") return readSession(jar.get(SSO_COOKIE)?.value, config.auth.secret);
  return null;
}

const globalForIdentities = globalThis as unknown as { __arenaIdentities?: Set<string> };
const recorded = (globalForIdentities.__arenaIdentities ??= new Set());

/** Mémorise l'e-mail SSO d'un utilisateur (annuaire des administrateurs), une fois par processus. */
async function recordIdentity(store: Store, userId: string, identity: SsoIdentity) {
  const key = `${userId}:${identity.email}`;
  if (recorded.has(key)) return;
  await store.docPut("identities", userId, { email: identity.email, name: identity.name, lastLoginAt: new Date().toISOString() }, userId);
  recorded.add(key);
}

/** Identité anonyme portée par un cookie httpOnly, ou identité SSO (reverse proxy de confiance ou OpenID Connect) selon AUTH_MODE. */
export async function getContext(): Promise<RequestContext> {
  const config = getConfig();
  const jar = await cookies();
  const store = getStore();
  await syncClock(store);
  const llmMode = resolveLlmMode(config, jar.get(LLM_MODE_COOKIE)?.value);

  if (config.auth.mode !== "browser") {
    const identity = await resolveSsoIdentity(config, jar);
    if (identity) {
      const displayName = identity.name || identity.email.split("@")[0];
      const user = await store.ensureUser(uuidFromIdentity(identity.email), { displayName: displayName.slice(0, 40), avatar: randomIdentity().avatar });
      await recordIdentity(store, user.id, identity);
      await assertNotBanned(store, config, user.id, identity.email, false);
      enterRequestScope({ userId: user.id });
      return { user, store, llmMode, email: identity.email, authVia: "sso" };
    }
    if (config.auth.mode === "sso") throw new HttpError(401, "Authentification requise");
  }

  let userId = jar.get(USER_COOKIE)?.value;
  if (!isUuid(userId)) {
    userId = randomUUID();
    setUserCookie(jar, userId, config.cookieSecure, config.cookiePath);
  }
  const user = await store.ensureUser(userId, randomIdentity());
  const demoAdmin = jar.get(DEMO_ADMIN_COOKIE)?.value === "1" && demoAdminAllowed(config, await headers());
  await assertNotBanned(store, config, user.id, null, demoAdmin);
  enterRequestScope({ userId: user.id });
  return { user, store, llmMode, email: null, authVia: "browser", demoAdmin };
}

/** Un compte banni n'accède plus à l'API ; les administrateurs configurés ne peuvent pas être verrouillés dehors. */
async function assertNotBanned(store: Store, config: AppConfig, userId: string, email: string | null, demoAdmin: boolean) {
  if (!(await isBanned(store, userId))) return;
  if (demoAdmin || config.adminUserIds.includes(userId.toLowerCase()) || (email && config.adminEmails.includes(email.toLowerCase()))) return;
  throw new HttpError(403, "Votre compte a été suspendu par un administrateur.");
}

export function setUserCookie(jar: CookieJar, userId: string, secure: boolean, path = getConfig().cookiePath) {
  jar.set(USER_COOKIE, userId, { httpOnly: true, sameSite: "lax", secure, path, maxAge: 60 * 60 * 24 * 730 });
}
