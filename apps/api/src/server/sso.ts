import { createHash, createHmac, createPublicKey, randomBytes, timingSafeEqual, verify as verifySignature, type JsonWebKey } from "node:crypto";
import type { AppConfig, OidcConfig } from "../config";
import { HttpError } from "./http";

export interface SsoIdentity {
  email: string;
  name: string | null;
}

const SESSION_TTL_S = 12 * 60 * 60;
const STATE_TTL_S = 10 * 60;

const b64url = (buf: Buffer | string) => Buffer.from(buf).toString("base64url");

/** Jeton signé HMAC-SHA256 : base64url(payload).base64url(signature). */
export function signToken(payload: Record<string, unknown>, secret: string): string {
  const body = b64url(JSON.stringify(payload));
  return `${body}.${b64url(createHmac("sha256", secret).update(body).digest())}`;
}

export function readToken<T extends { exp: number }>(token: string | undefined, secret: string | null, now = Date.now()): T | null {
  if (!token || !secret) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = createHmac("sha256", secret).update(body).digest();
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
    return typeof data.exp === "number" && data.exp * 1000 > now ? data : null;
  } catch {
    return null;
  }
}

export function sessionToken(identity: SsoIdentity, secret: string): string {
  return signToken({ email: identity.email, name: identity.name, exp: Math.floor(Date.now() / 1000) + SESSION_TTL_S }, secret);
}

export function readSession(token: string | undefined, secret: string | null): SsoIdentity | null {
  const data = readToken<{ email?: string; name?: string | null; exp: number }>(token, secret);
  return data?.email ? { email: data.email, name: data.name ?? null } : null;
}

export const SESSION_MAX_AGE = SESSION_TTL_S;
export const STATE_MAX_AGE = STATE_TTL_S;

/** N'autorise que les redirections internes (« /chemin »), jamais « //hote » ni d'URL absolue. */
export function safeReturnTo(value: string | null | undefined): string {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value.slice(0, 300) : "/";
}

/* ------------------------------------------------------------------ */
/* OpenID Connect (code + PKCE)                                        */
/* ------------------------------------------------------------------ */

interface Discovery {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri: string;
  end_session_endpoint?: string;
}

const cache = globalThis as unknown as { __arenaOidc?: Map<string, { at: number; value: unknown }> };
const oidcCache = (cache.__arenaOidc ??= new Map());

async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = oidcCache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  const value = await load();
  oidcCache.set(key, { at: Date.now(), value });
  return value;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new HttpError(502, `Fournisseur d'identité : HTTP ${res.status}`);
  return (await res.json()) as T;
}

export function discover(oidc: OidcConfig): Promise<Discovery> {
  return cached(`d:${oidc.issuer}`, 60 * 60_000, () => fetchJson<Discovery>(`${oidc.issuer}/.well-known/openid-configuration`));
}

export interface LoginState {
  state: string;
  nonce: string;
  verifier: string;
  returnTo: string;
  exp: number;
}

export async function buildLoginRedirect(config: AppConfig, returnTo: string): Promise<{ url: string; stateToken: string }> {
  const oidc = config.auth.oidc;
  if (!oidc || !config.auth.secret) throw new HttpError(404, "Connexion SSO non configurée (OIDC_ISSUER, OIDC_CLIENT_ID, AUTH_SECRET)");
  const d = await discover(oidc);
  const state: LoginState = {
    state: b64url(randomBytes(16)),
    nonce: b64url(randomBytes(16)),
    verifier: b64url(randomBytes(32)),
    returnTo: safeReturnTo(returnTo),
    exp: Math.floor(Date.now() / 1000) + STATE_TTL_S,
  };
  const url = new URL(d.authorization_endpoint);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", oidc.clientId);
  url.searchParams.set("redirect_uri", oidc.redirectUri);
  url.searchParams.set("scope", oidc.scopes);
  url.searchParams.set("state", state.state);
  url.searchParams.set("nonce", state.nonce);
  url.searchParams.set("code_challenge", b64url(createHash("sha256").update(state.verifier).digest()));
  url.searchParams.set("code_challenge_method", "S256");
  return { url: url.toString(), stateToken: signToken({ ...state }, config.auth.secret) };
}

type Jwk = JsonWebKey & { kid?: string; alg?: string; use?: string };

const ALGS: Record<string, { hash: string; ec?: boolean }> = {
  RS256: { hash: "sha256" },
  RS384: { hash: "sha384" },
  RS512: { hash: "sha512" },
  ES256: { hash: "sha256", ec: true },
  ES384: { hash: "sha384", ec: true },
};

/** Vérifie la signature et les revendications d'un id_token (iss, aud, exp, nonce). */
export function verifyIdToken(token: string, keys: Jwk[], expected: { issuer: string; clientId: string; nonce: string }, now = Date.now()): Record<string, unknown> {
  const [h, p, s] = token.split(".");
  if (!h || !p || !s) throw new HttpError(401, "Jeton d'identité invalide");
  const header = JSON.parse(Buffer.from(h, "base64url").toString("utf8")) as { alg?: string; kid?: string };
  const alg = header.alg ? ALGS[header.alg] : undefined;
  if (!alg) throw new HttpError(401, "Algorithme de signature non accepté");
  const jwk = keys.find((k) => (header.kid ? k.kid === header.kid : true) && (!k.use || k.use === "sig"));
  if (!jwk) throw new HttpError(401, "Clé de signature inconnue");
  const ok = verifySignature(alg.hash, Buffer.from(`${h}.${p}`), { key: createPublicKey({ key: jwk, format: "jwk" }), ...(alg.ec ? { dsaEncoding: "ieee-p1363" as const } : {}) }, Buffer.from(s, "base64url"));
  if (!ok) throw new HttpError(401, "Signature du jeton d'identité invalide");
  const claims = JSON.parse(Buffer.from(p, "base64url").toString("utf8")) as Record<string, unknown>;
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  const nowS = Math.floor(now / 1000);
  if (String(claims.iss).replace(/\/+$/, "") !== expected.issuer.replace(/\/+$/, "")) throw new HttpError(401, "Émetteur du jeton inattendu");
  if (!aud.includes(expected.clientId)) throw new HttpError(401, "Audience du jeton inattendue");
  if (typeof claims.exp !== "number" || claims.exp + 60 < nowS) throw new HttpError(401, "Jeton d'identité expiré");
  if (claims.nonce !== expected.nonce) throw new HttpError(401, "Nonce du jeton invalide");
  return claims;
}

export function identityFromClaims(claims: Record<string, unknown>, emailClaim: string): SsoIdentity {
  const raw = [claims[emailClaim], claims.email, claims.preferred_username, claims.upn].find((v) => typeof v === "string" && v.includes("@")) as string | undefined;
  if (!raw) throw new HttpError(403, "Le fournisseur d'identité n'a pas transmis d'adresse e-mail");
  const name = typeof claims.name === "string" ? claims.name : null;
  return { email: raw.trim().toLowerCase(), name };
}

export async function completeLogin(config: AppConfig, params: URLSearchParams, stateToken: string | undefined): Promise<{ identity: SsoIdentity; returnTo: string }> {
  const oidc = config.auth.oidc;
  if (!oidc || !config.auth.secret) throw new HttpError(404, "Connexion SSO non configurée");
  const error = params.get("error");
  if (error) throw new HttpError(401, `Connexion refusée par le fournisseur d'identité (${error.slice(0, 80)})`);
  const state = readToken<LoginState>(stateToken, config.auth.secret);
  if (!state || state.state !== params.get("state")) throw new HttpError(400, "Session de connexion expirée : recommencez.");
  const code = params.get("code");
  if (!code) throw new HttpError(400, "Code d'autorisation manquant");
  const d = await discover(oidc);
  const tokens = await fetchJson<{ id_token?: string }>(d.token_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: oidc.redirectUri,
      client_id: oidc.clientId,
      code_verifier: state.verifier,
      ...(oidc.clientSecret ? { client_secret: oidc.clientSecret } : {}),
    }),
  });
  if (!tokens.id_token) throw new HttpError(502, "Le fournisseur d'identité n'a pas renvoyé d'id_token");
  const jwks = await cached(`k:${d.jwks_uri}`, 60 * 60_000, () => fetchJson<{ keys: Jwk[] }>(d.jwks_uri));
  const claims = verifyIdToken(tokens.id_token, jwks.keys, { issuer: d.issuer, clientId: oidc.clientId, nonce: state.nonce });
  return { identity: identityFromClaims(claims, oidc.emailClaim), returnTo: state.returnTo };
}
