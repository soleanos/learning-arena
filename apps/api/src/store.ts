import { createStore, type Store } from "@arena/db";
import { getConfig } from "./config";

const globalForStore = globalThis as unknown as { __arenaStore?: Store };

/** Instance unique du stockage, construite à partir de la configuration de l'API. */
export function getStore(): Store {
  if (globalForStore.__arenaStore) return globalForStore.__arenaStore;
  const config = getConfig();
  globalForStore.__arenaStore = createStore({
    mode: config.storeMode,
    databaseUrl: config.databaseUrl,
    mongodb: config.mongodb,
    pgliteDir: config.pgliteDir,
  });
  return globalForStore.__arenaStore;
}

/** Ferme les connexions (arrêt gracieux). */
export async function closeStore(): Promise<void> {
  const store = globalForStore.__arenaStore;
  globalForStore.__arenaStore = undefined;
  await store?.close?.();
}

export type { Store } from "@arena/db";
