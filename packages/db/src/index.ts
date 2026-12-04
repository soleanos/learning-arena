import { MemoryStore } from "./memory";
import { MongoStore } from "./mongo";
import { PostgresStore } from "./postgres";
import { createPgDriver, createPgliteDriver } from "./sql-driver";
import type { Store, StoreMode } from "./types";

export interface StoreOptions {
  mode: StoreMode;
  /** STORE_MODE=postgres : chaîne de connexion PostgreSQL. */
  databaseUrl?: string;
  /** STORE_MODE=mongodb : `transactions: false` pour un serveur autonome (sans replica set), voir mongo.ts. */
  mongodb?: { uri: string; database: string; transactions?: boolean };
  /** STORE_MODE=pglite : dossier des données PostgreSQL embarquées. */
  pgliteDir?: string;
}

/** Crée le stockage correspondant à la configuration ; l'appelant en garde l'unique instance. */
export function createStore(options: StoreOptions): Store {
  switch (options.mode) {
    case "postgres":
      if (!options.databaseUrl) throw new Error("STORE_MODE=postgres mais DATABASE_URL n'est pas défini");
      return new PostgresStore(createPgDriver(options.databaseUrl));
    case "mongodb":
      if (!options.mongodb?.uri) throw new Error("STORE_MODE=mongodb mais MONGODB_URI n'est pas défini");
      return new MongoStore(options.mongodb.uri, options.mongodb.database, { transactions: options.mongodb.transactions ?? true });
    case "pglite":
      if (!options.pgliteDir) throw new Error("STORE_MODE=pglite mais le dossier de données n'est pas défini");
      return new PostgresStore(createPgliteDriver(options.pgliteDir));
    default:
      return new MemoryStore();
  }
}

export type { Store, StoreMode } from "./types";
export { LockTimeoutError } from "./mongo";
