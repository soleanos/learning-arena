import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { catalogPlugin } from "./scripts/catalog-plugin";
import { pwaPlugin } from "./scripts/pwa-plugin";

const pocketDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(pocketDir, "..", "..");
const webSrc = resolve(repoRoot, "apps", "web", "src");

function normalizeBase(raw?: string): string {
  const trimmed = raw?.trim();
  if (!trimmed) return "./";
  if (/^\/+$/.test(trimmed)) return "/";
  return `${trimmed.replace(/\/+$/, "")}/`;
}

export default defineConfig({
  base: normalizeBase(process.env.POCKET_BASE_PATH),
  plugins: [react(), catalogPlugin({ repoRoot, pocketDir }), pwaPlugin({ pocketDir })],
  resolve: {
    alias: [
      { find: "@/components/Providers", replacement: resolve(pocketDir, "src/lib/providers-bridge.tsx") },
      { find: "@/lib/client/api", replacement: resolve(pocketDir, "src/lib/noop-api.ts") },
      { find: /^@\//, replacement: `${webSrc}/` },
      { find: /^@pocket\//, replacement: `${resolve(pocketDir, "src")}/` },
    ],
  },
  server: {
    fs: {
      allow: [repoRoot],
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      onwarn(warning, warn) {
        if (warning.code === "MODULE_LEVEL_DIRECTIVE" && warning.id?.includes(webSrc)) {
          return;
        }
        warn(warning);
      },
    },
  },
});
