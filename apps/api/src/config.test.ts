import { describe, expect, it } from "vitest";
import { getConfig, resolveTheme } from "./config";
import { THEMES } from "@arena/domain/themes";

describe("thèmes", () => {
  it("restaure tous les thèmes et migre l'ancien thème ca vers Verdo", () => {
    const config = getConfig({ NODE_ENV: "test" });
    for (const { id: theme } of THEMES) {
      expect(resolveTheme(config, theme)).toBe(theme);
      expect(getConfig({ NODE_ENV: "test", DEFAULT_THEME: theme }).defaultTheme).toBe(theme);
    }
    expect(resolveTheme(config, "ca")).toBe("verdo");
    expect(getConfig({ NODE_ENV: "test", DEFAULT_THEME: "ca" }).defaultTheme).toBe("verdo");
    expect(resolveTheme(config, "inconnu")).toBe(config.defaultTheme);
  });

  describe("deploiement sous un prefixe", () => {
    it("conserve les cookies et le callback OIDC dans le chemin public", () => {
      const config = getConfig({
        PUBLIC_URL: "https://example.com/arena/",
        AUTH_MODE: "sso",
        OIDC_ISSUER: "https://issuer.example.com",
        OIDC_CLIENT_ID: "arena",
      });
      expect(config.cookiePath).toBe("/arena");
      expect(config.auth.oidc?.redirectUri).toBe("https://example.com/arena/api/auth/callback");
      expect(getConfig({ PUBLIC_URL: "http://localhost:3000" }).cookiePath).toBe("/");
    });
  });

  it("respecte le thème imposé si le changement est désactivé", () => {
    const config = getConfig({ NODE_ENV: "test", DEFAULT_THEME: "sky", FEATURE_THEME_SWITCH: "false" });
    expect(resolveTheme(config, "horizon")).toBe("sky");
  });

  it("valide les niveaux de réflexion LLM optionnels", () => {
    const config = getConfig({ NODE_ENV: "test", LLM_REASONING_EFFORT: "MEDIUM", LLM_REASONING_EFFORT_FAST: "minimal" });
    expect(config.litellm.reasoningEffort).toBe("medium");
    expect(config.litellm.fastReasoningEffort).toBe("minimal");
    const invalid = getConfig({ NODE_ENV: "test", LLM_REASONING_EFFORT: "turbo" });
    expect(invalid.litellm.reasoningEffort).toBeNull();
    expect(invalid.litellm.fastReasoningEffort).toBeNull();
  });
});
