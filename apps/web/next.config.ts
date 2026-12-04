import { loadEnvConfig } from "@next/env";
import type { NextConfig } from "next";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const appDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(appDir, "..", "..");

// Le .env partagé vit à la racine du monorepo (API_INTERNAL_URL notamment) ; l'environnement réel reste prioritaire.
loadEnvConfig(repoRoot, process.env.NODE_ENV !== "production");

const nextConfig: NextConfig = {
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
  // Image Docker : NEXT_OUTPUT=standalone (serveur autonome). En local, `next start` classique.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  poweredByHeader: false,
  // Paquets internes livrés en TypeScript.
  transpilePackages: ["@arena/domain"],
  turbopack: { root: repoRoot },
  outputFileTracingRoot: repoRoot,
  experimental: {
    // Les générations IA (parcours, revues) peuvent durer jusqu'à 5 min : le relais vers l'API ne doit pas couper avant.
    proxyTimeout: 330_000,
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
