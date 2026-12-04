import { AsyncLocalStorage } from "node:async_hooks";
import type { FastifyBaseLogger } from "fastify";

/*
 * Contexte HTTP de la requête courante (cookies entrants, en-têtes, cookies à poser).
 * Remplace `next/headers` : les services lisent et écrivent les cookies sans recevoir la requête en paramètre,
 * l'adaptateur Fastify (app.ts) fusionne ensuite les Set-Cookie dans la réponse.
 */

export interface CookieOptions {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: "lax" | "strict" | "none";
  path?: string;
  domain?: string;
  maxAge?: number;
}

export interface RequestCookie {
  name: string;
  value: string;
}

export interface CookieJar {
  get(name: string): RequestCookie | undefined;
  has(name: string): boolean;
  set(name: string, value: string, options?: CookieOptions): void;
  delete(nameOrOptions: string | ({ name: string } & Pick<CookieOptions, "path" | "domain">)): void;
}

interface HttpScope {
  headers: Headers;
  cookies: Map<string, string>;
  outgoing: Map<string, string>;
  logger?: Pick<FastifyBaseLogger, "info" | "warn" | "error">;
}

const storage = new AsyncLocalStorage<HttpScope>();

export function parseCookieHeader(header: string | null): Map<string, string> {
  const jar = new Map<string, string>();
  for (const part of (header ?? "").split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    if (!name || jar.has(name)) continue;
    const raw = part.slice(index + 1).trim().replace(/^"(.*)"$/, "$1");
    try {
      jar.set(name, decodeURIComponent(raw));
    } catch {
      jar.set(name, raw);
    }
  }
  return jar;
}

const COOKIE_NAME = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

export function serializeCookie(name: string, value: string, options: CookieOptions = {}): string {
  if (!COOKIE_NAME.test(name)) throw new Error(`Nom de cookie invalide : ${name}`);
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${options.path ?? "/"}`];
  if (options.domain) parts.push(`Domain=${options.domain}`);
  if (options.maxAge !== undefined) {
    parts.push(`Max-Age=${Math.floor(options.maxAge)}`);
    parts.push(`Expires=${new Date(options.maxAge > 0 ? Date.now() + options.maxAge * 1000 : 0).toUTCString()}`);
  }
  if (options.httpOnly) parts.push("HttpOnly");
  if (options.secure) parts.push("Secure");
  if (options.sameSite) parts.push(`SameSite=${options.sameSite[0].toUpperCase()}${options.sameSite.slice(1)}`);
  return parts.join("; ");
}

/** Exécute `fn` avec le contexte HTTP de `request` ; renvoie aussi les Set-Cookie produits pendant le traitement. */
export async function runWithRequest<T>(request: Request, fn: () => Promise<T>, logger?: HttpScope["logger"]): Promise<{ result: T; setCookies: string[] }> {
  const scope: HttpScope = { headers: request.headers, cookies: parseCookieHeader(request.headers.get("cookie")), outgoing: new Map(), logger };
  const result = await storage.run(scope, fn);
  return { result, setCookies: [...scope.outgoing.values()] };
}

export function logEvent(level: "info" | "warn" | "error", event: string, fields: Record<string, unknown>) {
  const logger = storage.getStore()?.logger;
  if (logger) logger[level](fields, event);
  else console[level](JSON.stringify({ level, time: Date.now(), msg: event, ...fields }));
}

function scope(): HttpScope {
  const current = storage.getStore();
  if (!current) throw new Error("cookies()/headers() appelés hors d'une requête HTTP");
  return current;
}

/** Cookies de la requête courante ; `set`/`delete` produisent des en-têtes Set-Cookie sur la réponse. */
export async function cookies(): Promise<CookieJar> {
  const s = scope();
  return {
    get: (name) => (s.cookies.has(name) ? { name, value: s.cookies.get(name)! } : undefined),
    has: (name) => s.cookies.has(name),
    set: (name, value, options) => {
      s.cookies.set(name, value);
      s.outgoing.set(`${name};${options?.path ?? "/"}`, serializeCookie(name, value, options));
    },
    delete: (nameOrOptions) => {
      const { name, path, domain } = typeof nameOrOptions === "string" ? { name: nameOrOptions, path: undefined, domain: undefined } : nameOrOptions;
      s.cookies.delete(name);
      s.outgoing.set(`${name};${path ?? "/"}`, serializeCookie(name, "", { path, domain, maxAge: 0 }));
    },
  };
}

/** En-têtes de la requête courante (lecture seule). */
export async function headers(): Promise<Headers> {
  return scope().headers;
}

/** Redirection temporaire (307, comme `NextResponse.redirect`) ; les cookies posés via `cookies()` sont ajoutés par l'adaptateur. */
export function redirect(url: string | URL, status = 307): Response {
  return new Response(null, { status, headers: { Location: url.toString(), "Cache-Control": "no-store" } });
}
