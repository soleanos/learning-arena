import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import type { StoreMode } from "@arena/db";
import { parseTheme, type ThemeName } from "@arena/domain/themes";
import { parseTaskTiers, type TaskTiers } from "./ai/model-routing";

export type LlmMode = "litellm" | "mock";
/** Fournisseur réel derrière le mode « litellm » : passerelle compatible OpenAI (LLM_OPENAI_*), LiteLLM, ou pont local GitHub Copilot. */
export type LlmProvider = "openai" | "litellm" | "copilot";
export const REASONING_EFFORTS = ["none", "minimal", "low", "medium", "high", "xhigh"] as const;
export type ReasoningEffort = (typeof REASONING_EFFORTS)[number];
/** browser : identité anonyme par cookie ; sso : authentification d'entreprise obligatoire ; hybrid : SSO si connecté, sinon navigateur. */
export type AuthMode = "browser" | "sso" | "hybrid";
export type SsoKind = "header" | "oidc";

export interface OidcConfig {
  issuer: string;
  clientId: string;
  clientSecret: string;
  scopes: string;
  redirectUri: string;
  emailClaim: string;
}
const STORE_MODES: StoreMode[] = ["postgres", "mongodb", "pglite", "memory"];
export type { ThemeName } from "@arena/domain/themes";
export type { StoreMode } from "@arena/db";

export interface FeatureFlags {
  quizVerification: boolean;
  tutor: boolean;
  leaderboard: boolean;
  runtimeToggle: boolean;
  prefetch: boolean;
  themeSwitch: boolean;
  reviewDojo: boolean;
  scenarios: boolean;
  arena: boolean;
  cards: boolean;
  shop: boolean;
  teams: boolean;
  publicApi: boolean;
}

export interface GuardConfig {
  userDailyTokens: number;
  userDailyRequests: number;
  globalDailyTokens: number;
  maxConcurrency: number;
  circuitThreshold: number;
  circuitCooldownMs: number;
  fallbackToMock: boolean;
}

export interface AppConfig {
  llmMode: LlmMode;
  llmProvider: LlmProvider;
  storeMode: StoreMode;
  litellm: {
    baseUrl: string;
    apiKey: string;
    /** Gros modèle (LLM_MODEL). */
    model: string;
    /** Modèle léger (LLM_MODEL_FAST), LLM_MODEL par défaut. */
    fastModel: string;
    /** Niveau de réflexion optionnel (LLM_REASONING_EFFORT) transmis via reasoning_effort. */
    reasoningEffort: ReasoningEffort | null;
    /** Niveau de réflexion du modèle léger (LLM_REASONING_EFFORT_FAST). */
    fastReasoningEffort: ReasoningEffort | null;
    /** Modèle utilisé par chaque tâche (défauts + LLM_TASK_TIERS). */
    taskTiers: TaskTiers;
    temperature: number;
    /** Plafond de tokens de sortie par appel (LLM_MAX_TOKENS) ; null = valeurs par défaut de chaque tâche. */
    maxTokens: number | null;
    timeoutMs: number;
    jsonMode: boolean;
  };
  auth: {
    mode: AuthMode;
    sso: SsoKind | null;
    oidc: OidcConfig | null;
    /** Secret HMAC des cookies de session SSO (AUTH_SECRET, 32 caractères minimum). */
    secret: string | null;
  };
  guard: GuardConfig;
  databaseUrl: string;
  /**
   * MongoDB (STORE_MODE=mongodb) : URI de connexion, nom de la base et usage des transactions multi-documents.
   * `transactions: false` (MONGODB_TRANSACTIONS=false) permet un serveur autonome sans replica set : verrous applicatifs à bail, sans rollback.
   */
  mongodb: { uri: string; database: string; transactions: boolean };
  pgliteDir: string;
  /** Simulation de la date du jour par un administrateur (ADMIN_TIME_TRAVEL) : active par défaut uniquement en stockage local. */
  timeTravel: boolean;
  /** Bascule « admin de démo » en un clic (DEMO_ADMIN) : jamais active avec une base partagée ou le SSO, voir server/demo-admin.ts. */
  demoAdmin: boolean;
  cookieSecure: boolean;
  cookiePath: string;
  brandName: string;
  defaultTheme: ThemeName;
  /** En-tête d'identité posé par un reverse proxy d'authentification de confiance (SSO d'entreprise). */
  authHeader: string | null;
  authNameHeader: string | null;
  authProxySignature: string | null;
  adminApiKey: string | null;
  adminUserIds: string[];
  /** RBAC : adresses e-mail (identité SSO) ayant le rôle administrateur. */
  adminEmails: string[];
  /** Gemmes offertes une fois à chaque administrateur (et seuil de recharge). 0 = désactivé. */
  adminStarterGems: number;
  teamsWebhookUrl: string | null;
  webhookAllowPrivate: boolean;
  publicUrl: string;
  features: FeatureFlags;
}

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === "") return fallback;
  return ["1", "true", "yes", "on"].includes(value.trim().toLowerCase());
}

function num(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && value !== undefined && value !== "" ? parsed : fallback;
}

export const COPILOT_BRIDGE_FILE = join(homedir(), ".arena", "copilot-bridge.json");
const DEFAULT_PGLITE_DIR = join(homedir(), ".arena", "pglite");

/** Lit le fichier écrit par l'extension VS Code « Arena Copilot Bridge » (port + jeton local). */
function readCopilotBridge(): { url: string; token: string } | null {
  try {
    if (!existsSync(COPILOT_BRIDGE_FILE)) return null;
    const data = JSON.parse(readFileSync(COPILOT_BRIDGE_FILE, "utf8")) as { port?: number; token?: string };
    return data.port && data.token ? { url: `http://127.0.0.1:${data.port}/v1`, token: data.token } : null;
  } catch {
    return null;
  }
}

function parseReasoningEffort(value: string | undefined): ReasoningEffort | null {
  const normalized = value?.trim().toLowerCase();
  return normalized && (REASONING_EFFORTS as readonly string[]).includes(normalized) ? (normalized as ReasoningEffort) : null;
}

function list(value: string | undefined): string[] {
  return (value || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/** URL de base OpenAI : LLM_OPENAI_BASE_URL + LLM_OPENAI_VERSION (ex. https://hote + v1 → https://hote/v1). */
export function openAiBaseUrl(base: string, version: string | undefined): string {
  const root = base.trim().replace(/\/+$/, "");
  const v = (version ?? "").trim().replace(/^\/+|\/+$/g, "");
  return v && !root.endsWith(`/${v}`) ? `${root}/${v}` : root;
}

function parseOidc(env: NodeJS.ProcessEnv, publicUrl: string): OidcConfig | null {
  const issuer = env.OIDC_ISSUER?.trim().replace(/\/+$/, "");
  const clientId = env.OIDC_CLIENT_ID?.trim();
  if (!issuer || !clientId) return null;
  return {
    issuer,
    clientId,
    clientSecret: env.OIDC_CLIENT_SECRET?.trim() ?? "",
    scopes: env.OIDC_SCOPES?.trim() || "openid profile email",
    redirectUri: env.OIDC_REDIRECT_URI?.trim() || `${publicUrl}/api/auth/callback`,
    emailClaim: env.OIDC_EMAIL_CLAIM?.trim() || "email",
  };
}

export function getConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const rawMode = env.LLM_MODE?.trim().toLowerCase();
  const openAiBase = env.LLM_OPENAI_BASE_URL?.trim();
  const llmProvider: LlmProvider = rawMode === "copilot" ? "copilot" : openAiBase || rawMode === "openai" ? "openai" : "litellm";
  const llmMode: LlmMode =
    rawMode === "mock" ? "mock" : rawMode === "litellm" || rawMode === "copilot" || rawMode === "openai" ? "litellm" : openAiBase || env.LITELLM_BASE_URL ? "litellm" : "mock";
  const rawStore = env.STORE_MODE?.trim().toLowerCase() as StoreMode | undefined;
  const storeMode: StoreMode = rawStore && STORE_MODES.includes(rawStore) ? rawStore : env.DATABASE_URL ? "postgres" : env.MONGODB_URI ? "mongodb" : "pglite";
  const localStore = storeMode === "memory" || storeMode === "pglite";
  const bridge = llmProvider === "copilot" ? readCopilotBridge() : null;
  const model = env.LLM_MODEL?.trim() || (llmProvider === "copilot" ? "gpt-4o" : "gpt-4o-mini");
  const maxTokens = num(env.LLM_MAX_TOKENS, 0);
  const publicUrl = (env.PUBLIC_URL || "http://localhost:3000").replace(/\/+$/, "");
  const authHeader = env.AUTH_TRUSTED_HEADER?.trim().toLowerCase() || null;
  const oidc = parseOidc(env, publicUrl);
  const sso: SsoKind | null = oidc ? "oidc" : authHeader ? "header" : null;
  const rawAuth = env.AUTH_MODE?.trim().toLowerCase();
  const authMode: AuthMode = rawAuth === "browser" || rawAuth === "sso" || rawAuth === "hybrid" ? rawAuth : sso ? "sso" : "browser";
  const authSecret = env.AUTH_SECRET && env.AUTH_SECRET.length >= 32 ? env.AUTH_SECRET : null;
  const defaultBase = llmProvider === "copilot" ? "http://127.0.0.1:4141/v1" : "http://localhost:4000";

  return {
    llmMode,
    llmProvider,
    storeMode,
    litellm: {
      baseUrl: (openAiBase ? openAiBaseUrl(openAiBase, env.LLM_OPENAI_VERSION) : env.LITELLM_BASE_URL || bridge?.url || defaultBase).replace(/\/+$/, ""),
      apiKey: env.LLM_OPENAI_API_KEY || env.LITELLM_API_KEY || bridge?.token || "",
      model,
      fastModel: env.LLM_MODEL_FAST?.trim() || model,
      reasoningEffort: parseReasoningEffort(env.LLM_REASONING_EFFORT),
      fastReasoningEffort: parseReasoningEffort(env.LLM_REASONING_EFFORT_FAST),
      taskTiers: parseTaskTiers(env.LLM_TASK_TIERS),
      temperature: num(env.LLM_TEMPERATURE, 0.7),
      maxTokens: maxTokens > 0 ? Math.floor(maxTokens) : null,
      timeoutMs: num(env.LLM_TIMEOUT_MS, 120_000),
      jsonMode: bool(env.LLM_JSON_MODE, llmProvider !== "copilot"),
    },
    auth: {
      mode: authMode,
      sso: authMode === "browser" ? null : sso,
      oidc: authMode === "browser" ? null : oidc,
      secret: authSecret,
    },
    guard: {
      userDailyTokens: num(env.LLM_USER_DAILY_TOKENS, 400_000),
      userDailyRequests: num(env.LLM_USER_DAILY_REQUESTS, 400),
      globalDailyTokens: num(env.LLM_GLOBAL_DAILY_TOKENS, 20_000_000),
      maxConcurrency: Math.max(1, num(env.LLM_MAX_CONCURRENCY, 6)),
      circuitThreshold: Math.max(1, num(env.LLM_CIRCUIT_THRESHOLD, 5)),
      circuitCooldownMs: num(env.LLM_CIRCUIT_COOLDOWN_MS, 60_000),
      fallbackToMock: bool(env.LLM_FALLBACK_MOCK, true),
    },
    databaseUrl: env.DATABASE_URL || "",
    mongodb: { uri: env.MONGODB_URI?.trim() || "", database: env.MONGODB_DB?.trim() || "arena", transactions: bool(env.MONGODB_TRANSACTIONS, true) },
    timeTravel: bool(env.ADMIN_TIME_TRAVEL, localStore),
    demoAdmin: bool(env.DEMO_ADMIN, false) && localStore && authMode === "browser",
    pgliteDir: env.PGLITE_DATA_DIR?.trim()
      ? isAbsolute(env.PGLITE_DATA_DIR.trim())
        ? env.PGLITE_DATA_DIR.trim()
        : join(DEFAULT_PGLITE_DIR, env.PGLITE_DATA_DIR.trim())
      : DEFAULT_PGLITE_DIR,
    cookieSecure: bool(env.COOKIE_SECURE, false),
    cookiePath: new URL(publicUrl).pathname.replace(/\/+$/, "") || "/",
    brandName: env.BRAND_NAME?.trim() || "Arena",
    defaultTheme: parseTheme(env.DEFAULT_THEME) ?? "verdo",
    authHeader: authMode === "browser" ? null : authHeader,
    authNameHeader: authMode === "browser" ? null : env.AUTH_TRUSTED_NAME_HEADER?.trim().toLowerCase() || null,
    authProxySignature: env.AUTH_PROXY_SIGNATURE?.trim() || null,
    adminApiKey: env.ADMIN_API_KEY && env.ADMIN_API_KEY.length >= 24 ? env.ADMIN_API_KEY : null,
    adminUserIds: list(env.ADMIN_USER_IDS),
    adminEmails: list(env.ADMIN_EMAILS),
    adminStarterGems: Math.max(0, num(env.ADMIN_STARTER_GEMS, 10_000)),
    teamsWebhookUrl: env.TEAMS_WEBHOOK_URL?.trim() || null,
    webhookAllowPrivate: bool(env.WEBHOOK_ALLOW_PRIVATE, false),
    publicUrl,
    features: {
      quizVerification: bool(env.FEATURE_QUIZ_VERIFICATION, true),
      tutor: bool(env.FEATURE_TUTOR, true),
      leaderboard: bool(env.FEATURE_LEADERBOARD, true),
      runtimeToggle: bool(env.FEATURE_RUNTIME_TOGGLE, true),
      prefetch: bool(env.FEATURE_PREFETCH, true),
      themeSwitch: bool(env.FEATURE_THEME_SWITCH, true),
      reviewDojo: bool(env.FEATURE_REVIEW_DOJO, true),
      scenarios: bool(env.FEATURE_SCENARIOS, true),
      arena: bool(env.FEATURE_ARENA, true),
      cards: bool(env.FEATURE_CARDS, true),
      shop: bool(env.FEATURE_SHOP, true),
      teams: bool(env.FEATURE_TEAMS, true),
      publicApi: bool(env.FEATURE_PUBLIC_API, true),
    },
  };
}

export const LLM_MODE_COOKIE = "arena_llm_mode";
export const USER_COOKIE = "arena_uid";
export const THEME_COOKIE = "arena_theme";
export const SSO_COOKIE = "arena_sso";
export const OIDC_STATE_COOKIE = "arena_oidc";

export function resolveTheme(config: AppConfig, cookieValue: string | undefined): ThemeName {
  if (!config.features.themeSwitch) return config.defaultTheme;
  return parseTheme(cookieValue) ?? config.defaultTheme;
}

/** Le cookie ne peut surcharger le mode LLM que si le flag runtimeToggle est actif. */
export function resolveLlmMode(config: AppConfig, cookieValue: string | undefined): LlmMode {
  if (!config.features.runtimeToggle) return config.llmMode;
  return cookieValue === "mock" || cookieValue === "litellm" ? cookieValue : config.llmMode;
}
