import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const pocketDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(pocketDir, "..", "..");
const webSrc = resolve(repoRoot, "apps", "web", "src");

export default defineConfig({
  resolve: {
    alias: [
      { find: "@/components/Providers", replacement: resolve(pocketDir, "src/lib/providers-bridge.tsx") },
      { find: "@/lib/client/api", replacement: resolve(pocketDir, "src/lib/noop-api.ts") },
      { find: /^@\//, replacement: `${webSrc}/` },
      { find: /^@pocket\//, replacement: `${resolve(pocketDir, "src")}/` },
    ],
  },
  test: {
    environment: "node",
  },
});
