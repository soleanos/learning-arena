import { randomUUID } from "node:crypto";
import type { ClientSession, Collection, Db, Document, MongoClient } from "mongodb";
import { nowIso } from "@arena/domain/clock";
import type { ActivityRow } from "@arena/domain/gamification";
import type { Brief, ContentStatus, CoursePlan } from "@arena/domain/schemas";
import { PROGRESS_COLLECTIONS, resetProgressDocument, SHARED_PROGRESS_COLLECTIONS } from "./reset";
import { buildCard, buildCourseView, flattenPlan } from "./shared";
import type { CompletionResult, CourseRow, Doc, DocTx, LeaderboardRow, ModuleRow, PracticeKind, PracticeRecord, StepRecord, Store, UserRecord } from "./types";

/*
 * Stockage MongoDB (STORE_MODE=mongodb). Deux modes :
 * - `transactions: true` (défaut) : transactions multi-documents, qui exigent un replica set
 *   (Atlas, Azure Cosmos DB for MongoDB vCore, ou `mongod --replSet` même à un seul nœud) ;
 * - `transactions: false` (MONGODB_TRANSACTIONS=false) : serveur autonome. Les sections critiques sont
 *   protégées par des verrous applicatifs à bail (collection `leases`, expiration TTL) et les écritures
 *   d'un bloc `atomic` ne sont appliquées qu'en cas de succès ; il n'y a en revanche pas de rollback
 *   si le serveur tombe au milieu de l'application des écritures.
 * Les dates sont des chaînes ISO 8601 UTC (tri lexicographique = tri chronologique), issues de l'horloge métier.
 */

type WithId<T> = T & { _id: string };
interface ActivityDoc extends ActivityRow {
  _id: string;
  userId: string;
}
interface BadgeDoc {
  _id: string;
  userId: string;
  badgeId: string;
  awardedAt: string;
}
interface StoredDoc extends Doc {
  _id: string;
}
interface LockDoc {
  _id: string;
  v: number;
}
interface LeaseDoc {
  _id: string;
  owner: string;
  expiresAt: Date;
}

export interface MongoStoreOptions {
  /** Transactions multi-documents (replica set requis). `false` : verrous applicatifs à bail. */
  transactions?: boolean;
  /** Durée d'un bail avant expiration automatique (protège contre un processus mort en section critique). */
  leaseTtlMs?: number;
  /** Attente maximale pour obtenir un verrou avant `LockTimeoutError`. */
  leaseWaitMs?: number;
}

/** Verrou applicatif non obtenu dans le délai imparti (mode sans transactions) ; exposé en HTTP 503. */
export class LockTimeoutError extends Error {
  override name = "LockTimeoutError";
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const isDuplicateKey = (error: unknown) => (error as { code?: number }).code === 11000;
const isReplicaSetRequired = (error: unknown) =>
  (error as { code?: number }).code === 20 || /replica set|Transaction numbers|does not support retryable writes|transactions are not supported/i.test((error as Error)?.message ?? "");

const docKey = (collection: string, id: string) => `${collection}\u0000${id}`;

function strip<T extends { _id?: unknown }>(value: T | null): Omit<T, "_id"> | null {
  if (!value) return null;
  const { _id: _ignored, ...rest } = value;
  return rest;
}

const toDoc = <T>(value: StoredDoc | null): Doc<T> | null => {
  const doc = strip(value);
  return doc ? ({ ...doc, owner: doc.owner ?? null } as Doc<T>) : null;
};

/** Les clés de filtre proviennent du code applicatif ; on refuse tout de même les opérateurs injectés. */
function safeMatch(match: Record<string, string | number | boolean | null>) {
  const filter: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(match)) {
    if (!/^[A-Za-z0-9_]+$/.test(key)) throw new Error(`Clé de filtre invalide : ${key}`);
    filter[`data.${key}`] = value;
  }
  return filter;
}

/** Clients partagés par URI (survivent au rechargement à chaud des modules en développement). */
const globalForMongo = globalThis as unknown as { __arenaMongoClients?: Map<string, Promise<MongoClient>> };
const mongoClients = (globalForMongo.__arenaMongoClients ??= new Map());

export class MongoStore implements Store {
  readonly kind = "mongodb" as const;
  private ready: Promise<Db> | null = null;
  private readonly transactions: boolean;
  private readonly leaseTtlMs: number;
  private readonly leaseWaitMs: number;

  constructor(
    private readonly uri: string,
    private readonly database: string,
    options: MongoStoreOptions = {},
  ) {
    this.transactions = options.transactions ?? true;
    this.leaseTtlMs = options.leaseTtlMs ?? 30_000;
    this.leaseWaitMs = options.leaseWaitMs ?? 15_000;
  }

  private client(): Promise<MongoClient> {
    let client = mongoClients.get(this.uri);
    if (!client) {
      client = import("mongodb").then(({ MongoClient }) =>
        new MongoClient(this.uri, { appName: "arena", maxPoolSize: 20, serverSelectionTimeoutMS: 10_000 }).connect(),
      );
      mongoClients.set(this.uri, client);
      client.catch(() => mongoClients.delete(this.uri));
    }
    return client;
  }

  private db(): Promise<Db> {
    this.ready ??= (async () => {
      const db = (await this.client()).db(this.database);
      await Promise.all([
        db.collection("courses").createIndex({ userId: 1, createdAt: -1 }),
        db.collection("courses").createIndex({ createdAt: -1 }),
        db.collection("modules").createIndex({ courseId: 1, position: 1 }),
        db.collection("steps").createIndex({ courseId: 1, position: 1 }),
        db.collection("activity").createIndex({ userId: 1, createdAt: 1 }),
        db.collection("activity").createIndex({ createdAt: 1 }),
        db.collection("badges").createIndex({ userId: 1 }),
        db.collection("practice").createIndex({ userId: 1, kind: 1, createdAt: -1 }),
        db.collection("users").createIndex({ xp: -1 }),
        db.collection("documents").createIndex({ collection: 1, owner: 1, createdAt: -1 }),
        db.collection("documents").createIndex({ collection: 1, createdAt: -1 }),
        this.transactions
          ? db.createCollection("locks").catch(() => undefined)
          : db.collection("leases").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      ]);
      return db;
    })();
    this.ready.catch(() => {
      this.ready = null;
    });
    return this.ready;
  }

  private async col<T extends Document>(name: string): Promise<Collection<T>> {
    return (await this.db()).collection<T>(name);
  }

  /**
   * Transaction avec reprise automatique en cas de conflit d'écriture (verrou pris par une autre transaction).
   * Sans transactions, le bloc s'exécute directement (session absente) : l'appelant protège sa section critique par `lease`.
   */
  private async transaction<R>(fn: (session: ClientSession | undefined, db: Db) => Promise<R>): Promise<R> {
    const db = await this.db();
    if (!this.transactions) return fn(undefined, db);
    const client = await this.client();
    for (let attempt = 0; ; attempt++) {
      const session = client.startSession();
      try {
        return await session.withTransaction(() => fn(session, db), { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
      } catch (error) {
        // Création simultanée du même verrou : erreur de clé dupliquée non étiquetée « transitoire » par le pilote.
        if (isDuplicateKey(error) && attempt < 5) continue;
        if (isReplicaSetRequired(error)) {
          throw new Error(
            "MongoDB : les transactions exigent un replica set. Démarrez mongod avec --replSet ou définissez MONGODB_TRANSACTIONS=false.",
            { cause: error },
          );
        }
        throw error;
      } finally {
        await session.endSession();
      }
    }
  }

  /** Pose un verrou à bail sur `key` (attente avec backoff), renvoie sa fonction de libération. */
  private async lease(key: string): Promise<() => Promise<void>> {
    const leases = (await this.db()).collection<LeaseDoc>("leases");
    const owner = randomUUID();
    const deadline = Date.now() + this.leaseWaitMs;
    for (let attempt = 0; ; attempt++) {
      const now = new Date();
      try {
        // Pas de bail ou bail expiré : on le prend. Bail actif d'un autre : l'upsert entre en conflit (11000).
        await leases.updateOne({ _id: key, expiresAt: { $lte: now } }, { $set: { owner, expiresAt: new Date(now.getTime() + this.leaseTtlMs) } }, { upsert: true });
        return async () => {
          await leases.deleteOne({ _id: key, owner }).catch(() => undefined);
        };
      } catch (error) {
        if (!isDuplicateKey(error)) throw error;
      }
      if (Date.now() >= deadline) throw new LockTimeoutError(`Ressource occupée, réessayez dans quelques instants (${key.split("\u0000")[0]}).`);
      await sleep(Math.min(250, 10 * 2 ** Math.min(attempt, 5)) + Math.random() * 20);
    }
  }

  private async withLease<R>(key: string, fn: () => Promise<R>): Promise<R> {
    if (this.transactions) return fn();
    const release = await this.lease(key);
    try {
      return await fn();
    } finally {
      await release();
    }
  }

  async close() {
    const client = mongoClients.get(this.uri);
    mongoClients.delete(this.uri);
    this.ready = null;
    if (client) await (await client.catch(() => null))?.close();
  }

  async health() {
    try {
      await (await this.db()).command({ ping: 1 });
      return true;
    } catch {
      return false;
    }
  }

  async ensureUser(id: string, identity: { displayName: string; avatar: string }) {
    const users = await this.col<WithId<UserRecord>>("users");
    const user = await users.findOneAndUpdate(
      { _id: id },
      { $setOnInsert: { id, displayName: identity.displayName, avatar: identity.avatar, xp: 0, streak: 0, bestStreak: 0, lastActiveDate: null, createdAt: nowIso() } },
      { upsert: true, returnDocument: "after", projection: { _id: 0 } },
    );
    return user as UserRecord;
  }

  async getUser(id: string) {
    return (await (await this.col<WithId<UserRecord>>("users")).findOne({ _id: id }, { projection: { _id: 0 } })) as UserRecord | null;
  }

  async updateUser(id: string, patch: { displayName?: string; avatar?: string }) {
    const set: Partial<UserRecord> = {};
    if (patch.displayName) set.displayName = patch.displayName;
    if (patch.avatar) set.avatar = patch.avatar;
    const user = await (await this.col<WithId<UserRecord>>("users")).findOneAndUpdate({ _id: id }, { $set: set }, { returnDocument: "after", projection: { _id: 0 } });
    if (!user) throw new Error("Utilisateur introuvable");
    return user as UserRecord;
  }

  async applyProgress(id: string, update: { xpDelta: number; streak: number; bestStreak: number; lastActiveDate: string }) {
    const user = await (await this.col<WithId<UserRecord>>("users")).findOneAndUpdate(
      { _id: id },
      { $inc: { xp: update.xpDelta }, $set: { streak: update.streak, bestStreak: update.bestStreak, lastActiveDate: update.lastActiveDate } },
      { returnDocument: "after", projection: { _id: 0 } },
    );
    if (!user) throw new Error("Utilisateur introuvable");
    return user as UserRecord;
  }

  async adjustXp(id: string, delta: number) {
    const user = await (await this.col<WithId<UserRecord>>("users")).findOneAndUpdate(
      { _id: id },
      [{ $set: { xp: { $max: [0, { $add: ["$xp", delta] }] } } }],
      { returnDocument: "after", projection: { _id: 0 } },
    );
    if (!user) throw new Error("Utilisateur introuvable");
    return user as UserRecord;
  }

  async resetProgress(userId: string) {
    await this.transaction(async (session, db) => {
      const users = db.collection<WithId<UserRecord>>("users");
      const touched = await users.updateOne({ _id: userId }, { $set: { xp: 0, streak: 0, bestStreak: 0, lastActiveDate: null } }, { session });
      if (!touched.matchedCount) throw new Error("Utilisateur introuvable");
      const documents = db.collection<StoredDoc>("documents");
      const docs = await documents
        .find({ $or: [{ owner: userId, collection: { $in: PROGRESS_COLLECTIONS } }, { collection: { $in: SHARED_PROGRESS_COLLECTIONS } }] }, { session })
        .toArray();
      for (const stored of docs) {
        const doc = toDoc(stored)!;
        const next = resetProgressDocument(doc, userId);
        if (next === null) await documents.deleteOne({ _id: stored._id }, { session });
        else if (next !== undefined) await documents.updateOne({ _id: stored._id }, { $set: { data: next, updatedAt: nowIso() } }, { session });
      }
      const courseIds = (await db.collection<WithId<CourseRow>>("courses").find({ userId }, { session, projection: { _id: 1 } }).toArray()).map((c) => c._id);
      await db.collection("courses").deleteMany({ userId }, { session });
      await db.collection("modules").deleteMany({ courseId: { $in: courseIds } }, { session });
      await db.collection("steps").deleteMany({ courseId: { $in: courseIds } }, { session });
      await db.collection("practice").deleteMany({ userId }, { session });
      await db.collection("badges").deleteMany({ userId }, { session });
      await db.collection("activity").deleteMany({ userId }, { session });
    });
  }

  async createCourse(userId: string, brief: Brief, plan: CoursePlan) {
    const id = randomUUID();
    const course: CourseRow = {
      id,
      userId,
      topic: brief.topic,
      title: plan.title,
      tagline: plan.tagline,
      description: plan.description,
      emoji: plan.emoji,
      color: plan.color,
      brief,
      skills: plan.skills,
      estimatedMinutes: plan.estimatedMinutes,
      createdAt: nowIso(),
      completedAt: null,
    };
    const { modules, steps } = flattenPlan(id, plan, randomUUID);
    await this.transaction(async (session, db) => {
      // Le cours est inséré en dernier : sans transaction, un échec partiel ne laisse que des lignes orphelines invisibles.
      if (steps.length) await db.collection<WithId<StepRecord>>("steps").insertMany(steps.map((s) => ({ _id: s.id, ...s })), { session });
      if (modules.length) await db.collection<WithId<ModuleRow>>("modules").insertMany(modules.map((m) => ({ _id: m.id, ...m })), { session });
      await db.collection<WithId<CourseRow>>("courses").insertOne({ _id: id, ...course }, { session });
    });
    return id;
  }

  private async stepsOf(courseIds: string[]) {
    if (!courseIds.length) return [];
    return (await (await this.col<WithId<StepRecord>>("steps")).find({ courseId: { $in: courseIds } }, { projection: { _id: 0 } }).sort({ position: 1 }).toArray()) as StepRecord[];
  }

  async listCourses(userId: string) {
    const courses = (await (await this.col<WithId<CourseRow>>("courses")).find({ userId }, { projection: { _id: 0 } }).sort({ createdAt: -1 }).toArray()) as CourseRow[];
    const steps = await this.stepsOf(courses.map((c) => c.id));
    return courses.map((c) => buildCard(c, steps.filter((s) => s.courseId === c.id)));
  }

  async listAllCourses(limit: number | null = 500) {
    const cursor = (await this.col<WithId<CourseRow>>("courses")).find({}, { projection: { _id: 0 } }).sort({ createdAt: -1 });
    return (await (limit === null ? cursor : cursor.limit(limit)).toArray()) as CourseRow[];
  }

  async getCourseRow(userId: string, courseId: string) {
    return (await (await this.col<WithId<CourseRow>>("courses")).findOne({ _id: courseId, userId }, { projection: { _id: 0 } })) as CourseRow | null;
  }

  async getCourse(userId: string, courseId: string) {
    const course = await this.getCourseRow(userId, courseId);
    if (!course) return null;
    const modules = (await (await this.col<WithId<ModuleRow>>("modules")).find({ courseId }, { projection: { _id: 0 } }).sort({ position: 1 }).toArray()) as ModuleRow[];
    return buildCourseView(course, modules, await this.stepsOf([courseId]));
  }

  async deleteCourse(userId: string, courseId: string) {
    return this.transaction(async (session, db) => {
      const deleted = await db.collection<WithId<CourseRow>>("courses").deleteOne({ _id: courseId, userId }, { session });
      if (!deleted.deletedCount) return false;
      await db.collection("modules").deleteMany({ courseId }, { session });
      await db.collection("steps").deleteMany({ courseId }, { session });
      return true;
    });
  }

  async getStep(userId: string, stepId: string) {
    const step = (await (await this.col<WithId<StepRecord>>("steps")).findOne({ _id: stepId }, { projection: { _id: 0 } })) as StepRecord | null;
    if (!step || !(await this.getCourseRow(userId, step.courseId))) return null;
    return step;
  }

  async getCourseSteps(userId: string, courseId: string) {
    if (!(await this.getCourseRow(userId, courseId))) return [];
    return this.stepsOf([courseId]);
  }

  async getModule(moduleId: string) {
    return (await (await this.col<WithId<ModuleRow>>("modules")).findOne({ _id: moduleId }, { projection: { _id: 0 } })) as ModuleRow | null;
  }

  async setStepContent(stepId: string, status: ContentStatus, content: unknown, error: string | null) {
    const set: Record<string, unknown> = { contentStatus: status, contentError: error };
    if (content !== undefined) set.content = content;
    await (await this.col<WithId<StepRecord>>("steps")).updateOne({ _id: stepId }, { $set: set });
  }

  async completeStep(userId: string, stepId: string, result: { score: number; maxScore: number; xp: number; passed: boolean }): Promise<CompletionResult> {
    return this.withLease(`step\u0000${stepId}`, () => this.transaction(async (session, db) => {
      const stepsCol = db.collection<WithId<StepRecord>>("steps");
      // Le verrou sur l'étape empêche deux validations simultanées de compter deux fois l'XP.
      if (session) await db.collection<LockDoc>("locks").updateOne({ _id: `step\u0000${stepId}` }, { $inc: { v: 1 } }, { upsert: true, session });
      const step = await stepsCol.findOne({ _id: stepId }, { session });
      if (!step) throw new Error("Étape introuvable");
      const course = await db.collection<WithId<CourseRow>>("courses").findOne({ _id: step.courseId, userId }, { session });
      if (!course) throw new Error("Étape introuvable");
      const next = await stepsCol.findOne({ courseId: step.courseId, position: step.position + 1 }, { session });
      let firstCompletion = false;
      let courseCompleted = false;
      if (result.passed) {
        if (step.status !== "completed") {
          firstCompletion = true;
          const at = nowIso();
          await stepsCol.updateOne(
            { _id: stepId },
            { $set: { status: "completed", completedAt: at, score: Math.round(result.score), maxScore: Math.round(result.maxScore), xpEarned: result.xp } },
            { session },
          );
          if (next && next.status === "locked") await stepsCol.updateOne({ _id: next._id }, { $set: { status: "available" } }, { session });
          const remaining = await stepsCol.countDocuments({ courseId: step.courseId, status: { $ne: "completed" } }, { session });
          if (remaining === 0) {
            const updated = await db.collection<WithId<CourseRow>>("courses").updateOne({ _id: step.courseId, completedAt: null }, { $set: { completedAt: at } }, { session });
            courseCompleted = updated.modifiedCount === 1;
          }
        } else if (step.maxScore && result.score / result.maxScore > (step.score ?? 0) / step.maxScore) {
          await stepsCol.updateOne({ _id: stepId }, { $set: { score: Math.round(result.score), maxScore: Math.round(result.maxScore) } }, { session });
        }
      }
      return { firstCompletion, nextStepId: next?._id ?? null, courseCompleted };
    }));
  }

  async addActivity(userId: string, kind: string, xp: number, meta: Record<string, unknown>) {
    await (await this.col<ActivityDoc>("activity")).insertOne({ _id: randomUUID(), userId, kind, xp, meta, createdAt: nowIso() });
  }

  async listActivity(userId: string) {
    const rows = await (await this.col<ActivityDoc>("activity")).find({ userId }).sort({ createdAt: 1 }).toArray();
    return rows.map(({ kind, xp, meta, createdAt }) => ({ kind, xp, meta: meta ?? {}, createdAt }));
  }

  async listBadges(userId: string) {
    const rows = await (await this.col<BadgeDoc>("badges")).find({ userId }).toArray();
    return new Map(rows.map((r) => [r.badgeId, r.awardedAt]));
  }

  async awardBadges(userId: string, ids: string[]) {
    if (!ids.length) return;
    const at = nowIso();
    await (await this.col<BadgeDoc>("badges")).bulkWrite(
      ids.map((badgeId) => ({ updateOne: { filter: { _id: `${userId}\u0000${badgeId}` }, update: { $setOnInsert: { userId, badgeId, awardedAt: at } }, upsert: true } })),
      { ordered: false },
    );
  }

  async leaderboard(limit: number): Promise<LeaderboardRow[]> {
    const rows = await (await this.col<WithId<UserRecord>>("users")).find({ xp: { $gt: 0 } }).sort({ xp: -1 }).limit(limit).toArray();
    return rows.map(({ id, displayName, avatar, xp, streak }) => ({ id, displayName, avatar, xp, streak }));
  }

  async createPractice(userId: string, kind: PracticeKind, init: { status: string; level: string; meta: Record<string, unknown>; data: unknown }) {
    const id = randomUUID();
    await (await this.col<WithId<PracticeRecord>>("practice")).insertOne({ _id: id, id, userId, kind, ...init, score: null, createdAt: nowIso(), completedAt: null });
    return id;
  }

  async getPractice<T>(userId: string, id: string, kind: PracticeKind) {
    return (await (await this.col<WithId<PracticeRecord>>("practice")).findOne({ _id: id, userId, kind }, { projection: { _id: 0 } })) as PracticeRecord<T> | null;
  }

  async updatePractice(id: string, patch: { status?: string; data?: unknown; score?: number | null; completed?: boolean }) {
    const set: Record<string, unknown> = {};
    if (patch.status !== undefined) set.status = patch.status;
    if (patch.data !== undefined) set.data = patch.data;
    if (patch.score !== undefined) set.score = patch.score == null ? null : Math.round(patch.score);
    if (patch.completed) set.completedAt = nowIso();
    if (Object.keys(set).length) await (await this.col<WithId<PracticeRecord>>("practice")).updateOne({ _id: id }, { $set: set });
  }

  async listPractice<T>(userId: string, kind: PracticeKind, limit = 100) {
    return (await (await this.col<WithId<PracticeRecord>>("practice")).find({ userId, kind }, { projection: { _id: 0 } }).sort({ createdAt: -1 }).limit(limit).toArray()) as PracticeRecord<T>[];
  }

  async listUsers(ids: string[]) {
    if (!ids.length) return [];
    return (await (await this.col<WithId<UserRecord>>("users")).find({ _id: { $in: ids } }, { projection: { _id: 0 } }).toArray()) as UserRecord[];
  }

  async searchUsers(query: string, limit: number) {
    const pattern = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return (await (await this.col<WithId<UserRecord>>("users"))
      .find({ displayName: { $regex: pattern, $options: "i" } }, { projection: { _id: 0 } })
      .sort({ xp: -1 })
      .limit(limit)
      .toArray()) as UserRecord[];
  }

  async xpSince(sinceIso: string | null, limit: number, untilIso: string | null = null) {
    if (!sinceIso) {
      const rows = await (await this.col<WithId<UserRecord>>("users")).find({ xp: { $gt: 0 } }, { projection: { _id: 1, xp: 1 } }).sort({ xp: -1 }).limit(limit).toArray();
      return rows.map((r) => ({ userId: r._id, xp: r.xp }));
    }
    const range: Record<string, string> = { $gte: sinceIso };
    if (untilIso) range.$lt = untilIso;
    const rows = await (await this.col<ActivityDoc>("activity"))
      .aggregate<{ _id: string; xp: number }>([
        { $match: { createdAt: range } },
        { $group: { _id: "$userId", xp: { $sum: "$xp" } } },
        { $match: { xp: { $gt: 0 } } },
        { $sort: { xp: -1 } },
        { $limit: limit },
      ])
      .toArray();
    return rows.map((r) => ({ userId: r._id, xp: r.xp }));
  }

  async docGet<T>(collection: string, id: string) {
    return toDoc<T>(await (await this.col<StoredDoc>("documents")).findOne({ _id: docKey(collection, id) }));
  }

  async docList<T>(collection: string, opts: { owner?: string; limit?: number | null } = {}) {
    const filter = opts.owner === undefined ? { collection } : { collection, owner: opts.owner };
    const cursor = (await this.col<StoredDoc>("documents")).find(filter).sort({ createdAt: -1 });
    const rows = await (opts.limit === null ? cursor : cursor.limit(opts.limit ?? 500)).toArray();
    return rows.map((r) => toDoc<T>(r)!);
  }

  async docFind<T>(collection: string, match: Record<string, string | number | boolean | null>, limit = 200) {
    const rows = await (await this.col<StoredDoc>("documents")).find({ collection, ...safeMatch(match) }).sort({ createdAt: -1 }).limit(limit).toArray();
    return rows.map((r) => toDoc<T>(r)!);
  }

  private upsert(documents: Collection<StoredDoc>, collection: string, id: string, data: unknown, owner: string | null, session?: ClientSession) {
    const now = nowIso();
    return documents.updateOne(
      { _id: docKey(collection, id) },
      { $set: { data, updatedAt: now, ...(owner !== null ? { owner } : {}) }, $setOnInsert: { collection, id, createdAt: now, ...(owner === null ? { owner: null } : {}) } },
      { upsert: true, session },
    );
  }

  async docPut<T>(collection: string, id: string, data: T, owner: string | null = null) {
    await this.upsert(await this.col<StoredDoc>("documents"), collection, id, data, owner);
  }

  async docDelete(collection: string, id: string) {
    await (await this.col<StoredDoc>("documents")).deleteOne({ _id: docKey(collection, id) });
  }

  async atomic<R>(fn: (tx: DocTx) => Promise<R>): Promise<R> {
    if (!this.transactions) return this.atomicWithLeases(fn);
    return this.transaction(async (session, db) => {
      const documents = db.collection<StoredDoc>("documents");
      const locks = db.collection<LockDoc>("locks");
      const locked = new Set<string>();
      const tx: DocTx = {
        get: async <T>(collection: string, id: string) => {
          const key = docKey(collection, id);
          if (!locked.has(key)) {
            // Écrire le verrou (même si le document n'existe pas encore) fait échouer toute transaction concurrente sur la même clé, qui est alors rejouée.
            await locks.updateOne({ _id: key }, { $inc: { v: 1 } }, { upsert: true, session });
            locked.add(key);
          }
          return toDoc<T>(await documents.findOne({ _id: key }, { session }));
        },
        put: async <T>(collection: string, id: string, data: T, owner: string | null = null) => {
          await this.upsert(documents, collection, id, data, owner, session);
        },
        delete: async (collection: string, id: string) => {
          await documents.deleteOne({ _id: docKey(collection, id) }, { session });
        },
      };
      return fn(tx);
    });
  }

  /**
   * `atomic` sans transactions : chaque lecture pose un bail sur la clé ; les écritures sont tamponnées
   * (le bloc relit ses propres écritures) puis appliquées uniquement si le bloc réussit.
   */
  private async atomicWithLeases<R>(fn: (tx: DocTx) => Promise<R>): Promise<R> {
    const documents = await this.col<StoredDoc>("documents");
    const releases = new Map<string, () => Promise<void>>();
    type Pending = { op: "put"; collection: string; id: string; data: unknown; owner: string | null } | { op: "delete" };
    const pending = new Map<string, Pending>();
    try {
      const tx: DocTx = {
        get: async <T>(collection: string, id: string) => {
          const key = docKey(collection, id);
          if (!releases.has(key)) releases.set(key, await this.lease(`doc\u0000${key}`));
          const stored = toDoc<T>(await documents.findOne({ _id: key }));
          const write = pending.get(key);
          if (!write) return stored;
          if (write.op === "delete") return null;
          const now = nowIso();
          return {
            collection,
            id,
            owner: write.owner ?? stored?.owner ?? null,
            data: write.data as T,
            createdAt: stored?.createdAt ?? now,
            updatedAt: now,
          };
        },
        put: async <T>(collection: string, id: string, data: T, owner: string | null = null) => {
          pending.set(docKey(collection, id), { op: "put", collection, id, data, owner });
        },
        delete: async (collection: string, id: string) => {
          pending.set(docKey(collection, id), { op: "delete" });
        },
      };
      const result = await fn(tx);
      for (const [key, write] of pending) {
        if (write.op === "delete") await documents.deleteOne({ _id: key });
        else await this.upsert(documents, write.collection, write.id, write.data, write.owner);
      }
      return result;
    } finally {
      await Promise.all([...releases.values()].map((release) => release()));
    }
  }
}
