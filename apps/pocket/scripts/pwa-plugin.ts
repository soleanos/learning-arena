import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import type { Plugin } from "vite";

export function normalizeManifestBase(rawBase?: string): string {
  const trimmed = (rawBase ?? "").trim();
  if (!trimmed || trimmed === "." || trimmed === "./") return "./";
  if (/^\/+$/.test(trimmed)) return "/";
  return `${trimmed.replace(/\/+$/, "")}/`;
}

export function buildManifestObject(rawBase?: string) {
  const base = normalizeManifestBase(rawBase);

  return {
    id: base,
    name: "Arena Pocket",
    short_name: "Arena",
    description: "Tes parcours Learning Arena sur mobile, 100 % hors-ligne : leçons, quiz, flashcards et mini-jeux.",
    start_url: base,
    scope: base,
    display: "standalone",
    background_color: "#f2f6f4",
    theme_color: "#006f4e",
    lang: "fr",
    categories: ["education", "productivity"],
    icons: [
      {
        src: `${base}icons/icon-192.png`,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: `${base}icons/icon-512.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: `${base}icons/icon-maskable-192.png`,
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: `${base}icons/icon-maskable-512.png`,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

function walkFiles(dir: string, root = dir): string[] {
  if (!existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      results.push(...walkFiles(full, root));
    } else {
      const rel = relative(root, full).replace(/\\/g, "/");
      results.push(rel);
    }
  }
  return results;
}

export function buildServiceWorkerSource(cacheName: string, precachePaths: string[]): string {
  return `/* Arena Pocket Service Worker — généré automatiquement au build (${cacheName}) */
const CACHE_NAME = ${JSON.stringify(cacheName)};
const PRECACHE_PATHS = ${JSON.stringify(precachePaths, null, 2)};
const MATCH_OPTIONS = { ignoreSearch: true, ignoreVary: true };

function toScopedUrl(path) {
  return new URL(path, self.registration.scope).href;
}

async function fetchWithTimeout(request, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(request, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_PATHS.map(toScopedUrl)))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("arena-pocket-") && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith("/sw.js")) return;

  const isAssetFile = /\\.(json|webmanifest|js|mjs|css|png|jpg|jpeg|webp|svg|woff2?|ico|txt|map)$/i.test(url.pathname);
  const scopePath = new URL("./", self.registration.scope).pathname;
  const isDataOrManifest =
    url.pathname.startsWith(scopePath + "data/") ||
    url.pathname.endsWith("/manifest.webmanifest");

  // Documents HTML : réseau d'abord (avec timeout court 1.5s) pour recevoir immédiatement les mises à jour en ligne, repli cache hors-ligne.
  if (request.mode === "navigate" && !isAssetFile) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const network = await fetchWithTimeout(request, 1500);
          if (network && network.ok) {
            cache.put(toScopedUrl("./"), network.clone()).catch(() => undefined);
            cache.put(toScopedUrl("index.html"), network.clone()).catch(() => undefined);
            return network;
          }
        } catch {
          // Hors-ligne ou réseau lent : lecture depuis le cache
        }
        const indexCached =
          (await cache.match(toScopedUrl("./"), MATCH_OPTIONS)) ||
          (await cache.match(toScopedUrl("index.html"), MATCH_OPTIONS));
        return indexCached || new Response("Hors-ligne", { status: 503, statusText: "Offline" });
      }),
    );
    return;
  }

  // Données de parcours et manifeste : réseau d'abord si possible, sinon cache instantané hors-ligne.
  if (isDataOrManifest) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        try {
          const network = await fetchWithTimeout(request, 1500);
          if (network && network.ok) {
            cache.put(url.href, network.clone()).catch(() => undefined);
            return network;
          }
        } catch {
          // Hors-ligne : lecture depuis le cache
        }
        const cached = await cache.match(url.href, MATCH_OPTIONS);
        return cached || new Response("", { status: 504, statusText: "Offline" });
      }),
    );
    return;
  }

  // Assets statiques hashés, polices et icônes : cache d'abord, puis réseau.
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached =
        (await cache.match(url.href, MATCH_OPTIONS)) ||
        (await cache.match(request, MATCH_OPTIONS));
      if (cached) return cached;
      try {
        return await fetch(request);
      } catch {
        return new Response("", { status: 504, statusText: "Offline" });
      }
    }),
  );
});
`;
}

export function pwaPlugin({ pocketDir }: { pocketDir: string }): Plugin {
  const distDir = resolve(pocketDir, "dist");
  let resolvedBase = "./";

  return {
    name: "arena-pocket-pwa",
    configResolved(config) {
      resolvedBase = normalizeManifestBase(config.base);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split("?")[0].endsWith("/manifest.webmanifest")) {
          res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
          res.end(JSON.stringify(buildManifestObject(resolvedBase), null, 2));
          return;
        }
        next();
      });
    },
    closeBundle() {
      if (!existsSync(distDir)) return;

      writeFileSync(join(distDir, ".nojekyll"), "", "utf8");
      const manifestContent = JSON.stringify(buildManifestObject(resolvedBase), null, 2);
      writeFileSync(join(distDir, "manifest.webmanifest"), `${manifestContent}\n`, "utf8");

      const allFiles = walkFiles(distDir)
        .filter((rel) => rel !== "sw.js" && rel !== ".nojekyll" && !rel.endsWith(".map"))
        .sort();

      const hash = createHash("sha256");
      for (const rel of allFiles) {
        hash.update(rel);
        hash.update("\0");
        hash.update(readFileSync(join(distDir, rel)));
      }
      const cacheName = `arena-pocket-${hash.digest("hex").slice(0, 12)}`;

      const precachePaths = Array.from(new Set(["./", ...allFiles]));
      const swCode = buildServiceWorkerSource(cacheName, precachePaths);
      writeFileSync(join(distDir, "sw.js"), swCode, "utf8");

      console.log(`[arena-pocket] PWA générée : ${precachePaths.length} fichiers précachés (${cacheName})`);
    },
  };
}
