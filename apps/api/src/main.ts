import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/*
 * Point d'entrée de l'API. Les fichiers .env sont chargés AVANT d'importer l'application (la configuration lit process.env).
 * Les variables déjà présentes dans l'environnement (Docker, CI) restent prioritaires sur les fichiers.
 */
function loadEnvFiles() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(here, "..", "..", "..");
  const dirs = [...new Set([process.cwd(), repoRoot])];
  for (const dir of dirs) {
    for (const name of [".env.local", ".env"]) {
      const file = path.join(dir, name);
      if (existsSync(file)) process.loadEnvFile(file);
    }
  }
}

async function main() {
  loadEnvFiles();
  const [{ buildApp }, { closeStore }] = await Promise.all([import("./app"), import("./store")]);
  const host = process.env.API_HOST?.trim() || "127.0.0.1";
  const port = Number(process.env.API_PORT || 3001);
  const app = buildApp({
    logger: { level: process.env.LOG_LEVEL?.trim() || "info" },
    bodyLimit: Number(process.env.API_BODY_LIMIT || 10 * 1024 * 1024),
  });
  app.addHook("onClose", async () => {
    await closeStore();
  });

  let stopping = false;
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      if (stopping) return;
      stopping = true;
      app.log.info(`${signal} reçu, arrêt de l'API…`);
      const force = setTimeout(() => process.exit(1), 10_000);
      force.unref();
      app.close().then(
        () => process.exit(0),
        (error) => {
          app.log.error({ err: error }, "arrêt en erreur");
          process.exit(1);
        },
      );
    });
  }

  await app.listen({ host, port });
}

main().catch((error) => {
  console.error("[arena-api] démarrage impossible", error);
  process.exit(1);
});
