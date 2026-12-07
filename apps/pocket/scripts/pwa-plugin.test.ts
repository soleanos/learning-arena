import { existsSync } from "node:fs";
import { dirname, posix, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildManifestObject, buildServiceWorkerSource, normalizeManifestBase } from "./pwa-plugin";

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const iconsDir = resolve(scriptsDir, "..", "public", "icons");

describe("pwa-plugin", () => {
  it("normalise les bases relatives et sous-chemins GitHub Pages", () => {
    expect(normalizeManifestBase()).toBe("./");
    expect(normalizeManifestBase("")).toBe("./");
    expect(normalizeManifestBase(".")).toBe("./");
    expect(normalizeManifestBase("./")).toBe("./");
    expect(normalizeManifestBase("/")).toBe("/");
    expect(normalizeManifestBase("/learning-arena")).toBe("/learning-arena/");
    expect(normalizeManifestBase("/learning-arena/")).toBe("/learning-arena/");
  });

  it("génère un manifeste compatible Android WebAPK sans SVG ni sizes:any", () => {
    const pagesManifest = buildManifestObject("/learning-arena/");
    expect(pagesManifest.id).toBe("/learning-arena/");
    expect(pagesManifest.start_url).toBe("/learning-arena/");
    expect(pagesManifest.scope).toBe("/learning-arena/");
    expect(pagesManifest.display).toBe("standalone");

    const relativeManifest = buildManifestObject("./");
    expect(relativeManifest.id).toBe("./");
    expect(relativeManifest.start_url).toBe("./");
    expect(relativeManifest.scope).toBe("./");

    expect(pagesManifest.icons.some((icon) => icon.type === "image/svg+xml" || icon.sizes === "any")).toBe(false);
    expect(
      pagesManifest.icons.map((icon) => ({ sizes: icon.sizes, purpose: icon.purpose, type: icon.type })),
    ).toEqual([
      { sizes: "192x192", purpose: "any", type: "image/png" },
      { sizes: "512x512", purpose: "any", type: "image/png" },
      { sizes: "192x192", purpose: "maskable", type: "image/png" },
      { sizes: "512x512", purpose: "maskable", type: "image/png" },
    ]);

    for (const icon of pagesManifest.icons) {
      expect(icon.src.startsWith("/learning-arena/icons/")).toBe(true);
      const filename = posix.basename(icon.src);
      expect(existsSync(resolve(iconsDir, filename))).toBe(true);
    }
  });

  it("exclut sw.js de l'interception fetch et met à jour ./ et index.html à la navigation", () => {
    const sw = buildServiceWorkerSource("arena-pocket-test", ["./", "index.html"]);
    expect(sw).toContain('if (url.pathname.endsWith("/sw.js")) return;');
    expect(sw).toContain('cache.put(toScopedUrl("./"), network.clone())');
    expect(sw).toContain('cache.put(toScopedUrl("index.html"), network.clone())');
  });
});
