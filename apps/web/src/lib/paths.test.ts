import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("URLs du deploiement", () => {
  it("prefixe API, assets et liens partages, y compris la page interne arena", async () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "/arena");
    const { appPath } = await import("./paths");
    expect(appPath("/api/v1/me")).toBe("/arena/api/v1/me");
    expect(appPath("/monaco/vs")).toBe("/arena/monaco/vs");
    expect(appPath("/arena/challenge/abc")).toBe("/arena/arena/challenge/abc");
    expect(appPath("https://example.com")).toBe("https://example.com");
    expect(appPath("//example.com")).toBe("//example.com");
  });

  it("conserve les URLs locales sans prefixe", async () => {
    vi.stubEnv("NEXT_PUBLIC_BASE_PATH", "");
    const { appPath } = await import("./paths");
    expect(appPath("/api/v1/me")).toBe("/api/v1/me");
  });
});
