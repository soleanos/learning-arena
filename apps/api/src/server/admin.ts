import { timingSafeEqual } from "node:crypto";
import { getConfig, type AppConfig } from "../config";
import { getContext, type RequestContext } from "./context";
import { HttpError } from "./http";

function safeEqual(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

/** Accès administrateur : clé d'API (automatisations, CI, planificateur), e-mail SSO listé dans ADMIN_EMAILS ou identifiant listé dans ADMIN_USER_IDS. */
export async function requireAdmin(request: Request): Promise<{ via: "api-key" } | { via: "user"; ctx: RequestContext }> {
  const config = getConfig();
  const auth = request.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) {
    const key = auth.slice(7).trim();
    if (config.adminApiKey && safeEqual(key, config.adminApiKey)) return { via: "api-key" };
    throw new HttpError(401, "Clé d'API invalide");
  }
  const ctx = await getContext();
  if (hasAdminRole(ctx, config)) return { via: "user", ctx };
  throw new HttpError(403, "Accès réservé aux administrateurs");
}

/** RBAC : rôle administrateur par e-mail SSO (ADMIN_EMAILS) ou par identifiant (ADMIN_USER_IDS). */
export function hasAdminRole(ctx: Pick<RequestContext, "user" | "email" | "demoAdmin">, config: Pick<AppConfig, "adminUserIds" | "adminEmails"> = getConfig()): boolean {
  if (ctx.demoAdmin) return true;
  if (config.adminUserIds.includes(ctx.user.id.toLowerCase())) return true;
  return !!ctx.email && config.adminEmails.includes(ctx.email.toLowerCase());
}

export async function isAdminUser(ctx: RequestContext) {
  return hasAdminRole(ctx);
}
