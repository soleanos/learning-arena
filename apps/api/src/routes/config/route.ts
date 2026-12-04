import { cookies } from "../../http/request-context";
import { z } from "zod";
import { clockOffsetMs, nowIso } from "@arena/domain/clock";
import { getConfig, LLM_MODE_COOKIE, resolveLlmMode } from "../../config";
import type { PublicConfig } from "@arena/domain/schemas";
import { syncClock } from "../../server/clock";
import { handler, HttpError, json, parseBody } from "../../server/http";

async function publicConfig(): Promise<PublicConfig> {
  const config = getConfig();
  const jar = await cookies();
  await syncClock();
  return {
    llmMode: resolveLlmMode(config, jar.get(LLM_MODE_COOKIE)?.value),
    storeMode: config.storeMode,
    llmProvider: config.llmProvider,
    brandName: config.brandName,
    defaultTheme: config.defaultTheme,
    auth: {
      mode: config.auth.mode,
      sso: config.auth.sso,
      loginUrl: config.auth.sso === "oidc" ? "/api/auth/login" : null,
      logoutUrl: config.auth.sso === "oidc" ? "/api/auth/logout" : null,
    },
    features: config.features,
    clock: { simulated: clockOffsetMs() !== 0, now: nowIso() },
  };
}

export const GET = handler(async () => json(await publicConfig()));

/** Bascule à chaud mock ⇄ LiteLLM pour la session courante (feature flag FEATURE_RUNTIME_TOGGLE). */
export const POST = handler(async (request: Request) => {
  const config = getConfig();
  if (!config.features.runtimeToggle) throw new HttpError(403, "La bascule à chaud est désactivée (FEATURE_RUNTIME_TOGGLE=false)");
  const { llmMode } = await parseBody(request, z.object({ llmMode: z.enum(["mock", "litellm"]) }));
  const jar = await cookies();
  jar.set(LLM_MODE_COOKIE, llmMode, { httpOnly: true, sameSite: "lax", secure: config.cookieSecure, path: config.cookiePath, maxAge: 60 * 60 * 24 * 30 });
  return json({ ...(await publicConfig()), llmMode });
});
