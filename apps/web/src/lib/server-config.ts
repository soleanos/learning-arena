import { connection } from "next/server";
import type { PublicConfig } from "@arena/domain/schemas";
import { parseTheme, type ThemeName } from "@arena/domain/themes";

/*
 * Configuration publique lue côté serveur Next (rendu du layout et de la page d'accueil).
 * La source de vérité est l'API (`GET /api/config`) : le front ne lit aucune variable métier.
 */

export const THEME_COOKIE = "arena_theme";

export type WebConfig = Pick<PublicConfig, "brandName" | "defaultTheme" | "features">;

/** Valeurs de repli (identiques aux défauts de l'API) si celle-ci est momentanément indisponible. */
const FALLBACK: WebConfig = {
  brandName: "Arena",
  defaultTheme: "verdo",
  features: {
    quizVerification: true,
    tutor: true,
    leaderboard: true,
    runtimeToggle: true,
    prefetch: true,
    themeSwitch: true,
    reviewDojo: true,
    scenarios: true,
    arena: true,
    cards: true,
    shop: true,
    teams: true,
    publicApi: true,
  },
};

const TTL_MS = 30_000;
const FALLBACK_TTL_MS = 5_000;
let cached: { value: WebConfig; expiresAt: number } | null = null;
let pending: Promise<WebConfig> | null = null;

export function apiInternalUrl(): string {
  return (process.env.API_INTERNAL_URL?.trim() || "http://127.0.0.1:3001").replace(/\/+$/, "");
}

async function fetchConfig(): Promise<WebConfig> {
  try {
    const res = await fetch(`${apiInternalUrl()}/api/config`, { cache: "no-store", signal: AbortSignal.timeout(3_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { brandName, defaultTheme, features } = (await res.json()) as PublicConfig;
    cached = { value: { brandName, defaultTheme, features: { ...FALLBACK.features, ...features } }, expiresAt: Date.now() + TTL_MS };
  } catch (error) {
    console.warn(`[arena-web] configuration de l'API indisponible (${(error as Error).message}), valeurs par défaut utilisées`);
    cached = { value: cached?.value ?? FALLBACK, expiresAt: Date.now() + FALLBACK_TTL_MS };
  }
  return cached.value;
}

export async function getConfig(): Promise<WebConfig> {
  // Lue à chaque requête (jamais figée au build) : la configuration dépend de l'API en cours d'exécution.
  await connection();
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  pending ??= fetchConfig().finally(() => {
    pending = null;
  });
  return pending;
}

export function resolveTheme(config: WebConfig, cookieValue: string | undefined): ThemeName {
  if (!config.features.themeSwitch) return config.defaultTheme;
  return parseTheme(cookieValue) ?? config.defaultTheme;
}
