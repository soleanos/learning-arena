import type { AppConfig } from "../config";

export const DEMO_ADMIN_COOKIE = "arena_demo_admin";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

function hostOf(value: string): string {
  const trimmed = value.trim().toLowerCase();
  if (trimmed.startsWith("[")) return trimmed.slice(0, trimmed.indexOf("]") + 1);
  return trimmed.split(":").length > 2 ? trimmed : trimmed.split(":")[0];
}

export function isLoopbackHost(value: string | null | undefined): boolean {
  if (!value) return false;
  const host = hostOf(value);
  return LOOPBACK_HOSTS.has(host) || /^127(\.\d{1,3}){3}$/.test(host) || host === "::ffff:127.0.0.1";
}

function urlHost(url: string) {
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
}

type DemoConfig = Pick<AppConfig, "demoAdmin" | "storeMode" | "publicUrl"> & { auth: Pick<AppConfig["auth"], "mode"> };

/**
 * Le raccourci « admin de démo » n'existe que pour un poste de développement isolé. Toutes les conditions sont cumulatives :
 * DEMO_ADMIN=true, stockage local (memory/pglite, donc jamais une base partagée), authentification navigateur (pas de SSO),
 * serveur à l'écoute sur la boucle locale uniquement (ARENA_LISTEN_HOST, posé par `npm run start:local`/`dev:local`),
 * PUBLIC_URL locale, et requête adressée à localhost sans relais réseau non local.
 */
export function demoAdminAllowed(config: DemoConfig, headers: Pick<Headers, "get">, listenHost = process.env.ARENA_LISTEN_HOST): boolean {
  if (!config.demoAdmin || config.auth.mode !== "browser") return false;
  if (config.storeMode !== "memory" && config.storeMode !== "pglite") return false;
  if (!isLoopbackHost(listenHost) || !isLoopbackHost(urlHost(config.publicUrl))) return false;
  if (!isLoopbackHost(headers.get("host"))) return false;
  const forwardedHost = headers.get("x-forwarded-host");
  if (forwardedHost && !isLoopbackHost(forwardedHost)) return false;
  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor && !forwardedFor.split(",").every((ip) => isLoopbackHost(ip))) return false;
  return true;
}
