import pg from "pg";

export type Row = Record<string, unknown>;

export interface SqlClient {
  query(text: string, params?: unknown[]): Promise<{ rows: Row[]; rowCount: number }>;
  /** Exécute un script SQL multi-instructions (migrations). */
  exec(sql: string): Promise<void>;
}

export interface SqlDriver extends SqlClient {
  readonly name: "postgres" | "pglite";
  transaction<T>(fn: (client: SqlClient) => Promise<T>): Promise<T>;
  /** Libère les connexions (arrêt du processus). */
  close(): Promise<void>;
}

// DATE renvoyé tel quel (AAAA-MM-JJ) pour éviter les décalages de fuseau.
pg.types.setTypeParser(1082, (v) => v);

export function createPgDriver(connectionString: string): SqlDriver {
  const pool = new pg.Pool({ connectionString, max: Number(process.env.DATABASE_POOL_MAX || 10), idleTimeoutMillis: 30_000 });
  pool.on("error", (err) => console.error("[arena] erreur pool PostgreSQL", err));
  const wrap = (c: pg.Pool | pg.PoolClient): SqlClient => ({
    async query(text, params = []) {
      const res = await c.query(text, params);
      return { rows: res.rows as Row[], rowCount: res.rowCount ?? 0 };
    },
    async exec(sql) {
      await c.query(sql);
    },
  });
  return {
    name: "postgres",
    ...wrap(pool),
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await fn(wrap(client));
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    },
  };
}

interface PGliteLike {
  query(text: string, params?: unknown[]): Promise<{ rows: unknown[]; affectedRows?: number }>;
  exec(sql: string): Promise<unknown>;
  close(): Promise<void>;
  transaction<T>(fn: (tx: { query: PGliteLike["query"]; exec: PGliteLike["exec"] }) => Promise<T>): Promise<T>;
}

/** PostgreSQL embarqué (WebAssembly) : persistance locale sans Docker ni installation. */
export function createPgliteDriver(dataDir: string): SqlDriver {
  let dbPromise: Promise<PGliteLike> | null = null;
  const db = () =>
    (dbPromise ??= (async () => {
      const { mkdirSync } = await import("node:fs");
      mkdirSync(dataDir, { recursive: true });
      const { PGlite } = await import("@electric-sql/pglite");
      const instance = new PGlite(dataDir);
      await instance.waitReady;
      return instance as unknown as PGliteLike;
    })());
  const wrap = (c: Pick<PGliteLike, "query" | "exec">): SqlClient => ({
    async query(text, params = []) {
      const res = await c.query(text, params);
      return { rows: res.rows as Row[], rowCount: res.affectedRows ?? res.rows.length };
    },
    async exec(sql) {
      await c.exec(sql);
    },
  });
  // PGlite n'a qu'une connexion : les transactions sont sérialisées pour éviter les entrelacements.
  let chain: Promise<unknown> = Promise.resolve();
  return {
    name: "pglite",
    async query(text, params) {
      return wrap(await db()).query(text, params);
    },
    async exec(sql) {
      return wrap(await db()).exec(sql);
    },
    async transaction(fn) {
      const run = chain.then(async () => (await db()).transaction((tx) => fn(wrap(tx))));
      chain = run.catch(() => undefined);
      return run;
    },
    async close() {
      if (!dbPromise) return;
      const instance = await dbPromise.catch(() => null);
      dbPromise = null;
      await instance?.close();
    },
  };
}
