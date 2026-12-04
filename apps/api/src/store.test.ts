import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { MockAiService } from "./ai/mock-service";
import { BriefSchema } from "@arena/domain/schemas";
import { MemoryStore } from "@arena/db/memory";
import { MongoStore } from "@arena/db/mongo";
import { PostgresStore } from "@arena/db/postgres";
import { createPgliteDriver } from "@arena/db/sql-driver";
import type { Store } from "@arena/db/types";

const dir = mkdtempSync(join(tmpdir(), "arena-pglite-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** MongoDB : MONGODB_TEST_URI (replica set existant) ou replica set éphémère mongodb-memory-server ; ignoré s'il ne peut pas démarrer. */
async function startMongo(): Promise<string | null> {
  if (process.env.MONGODB_TEST_URI) return process.env.MONGODB_TEST_URI;
  if (process.env.SKIP_MONGO_TESTS === "true") return null;
  try {
    const { MongoMemoryReplSet } = await import("mongodb-memory-server-core");
    const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" }, instanceOpts: [{ launchTimeout: 90_000 }] });
    afterAll(() => replSet.stop());
    return replSet.getUri();
  } catch (error) {
    console.warn("[store.test] MongoDB indisponible, tests MongoDB ignorés :", (error as Error).message);
    return null;
  }
}
const mongoUri = await startMongo();

/** MongoDB autonome (sans replica set) : MONGODB_STANDALONE_TEST_URI ou serveur éphémère mongodb-memory-server. */
async function startStandaloneMongo(): Promise<string | null> {
  if (process.env.MONGODB_STANDALONE_TEST_URI) return process.env.MONGODB_STANDALONE_TEST_URI;
  if (process.env.SKIP_MONGO_TESTS === "true") return null;
  try {
    const { MongoMemoryServer } = await import("mongodb-memory-server-core");
    const server = await MongoMemoryServer.create({ instance: { storageEngine: "wiredTiger", launchTimeout: 90_000 } });
    afterAll(() => server.stop());
    return server.getUri();
  } catch (error) {
    console.warn("[store.test] MongoDB autonome indisponible, tests ignorés :", (error as Error).message);
    return null;
  }
}
const standaloneUri = await startStandaloneMongo();

const stores: [string, () => Store][] = [
  ["mémoire", () => new MemoryStore()],
  ["PGlite (PostgreSQL embarqué)", () => new PostgresStore(createPgliteDriver(dir))],
  ...(mongoUri ? ([["MongoDB (replica set)", () => new MongoStore(mongoUri, `arena_test_${process.pid}`)]] as [string, () => Store][]) : []),
  ...(standaloneUri
    ? ([["MongoDB autonome (MONGODB_TRANSACTIONS=false)", () => new MongoStore(standaloneUri, `arena_test_${process.pid}`, { transactions: false })]] as [string, () => Store][])
    : []),
];

describe.skipIf(!standaloneUri)("MongoDB autonome avec transactions activées", () => {
  it("indique clairement comment fonctionner sans replica set", async () => {
    const store = new MongoStore(standaloneUri!, `arena_test_tx_${process.pid}`);
    await expect(store.createCourse(crypto.randomUUID(), BriefSchema.parse({ topic: "Échecs", isTechnical: false }), await new MockAiService().planCourse(BriefSchema.parse({ topic: "Échecs", isTechnical: false })))).rejects.toThrow(
      /MONGODB_TRANSACTIONS=false/,
    );
  }, 60_000);
});

describe.each(stores)("Store %s", (_name, factory) => {
  const store = factory();

  it("retire les limites du catalogue admin et des documents avec null", async () => {
    const userId = crypto.randomUUID();
    await store.ensureUser(userId, { displayName: "Admin test", avatar: "A" });
    const brief = BriefSchema.parse({ topic: "Catalogue admin", isTechnical: false });
    const plan = await new MockAiService().planCourse(brief);
    const ids = [await store.createCourse(userId, brief, plan), await store.createCourse(userId, brief, plan)];
    expect(await store.listAllCourses(1)).toHaveLength(1);
    const all = await store.listAllCourses(null);
    expect(all.filter((c) => c.userId === userId).map((c) => c.id).sort()).toEqual(ids.sort());
    const collection = `admin-test-${userId}`;
    await store.docPut(collection, "a", {}, userId);
    await store.docPut(collection, "b", {}, userId);
    expect(await store.docList(collection, { limit: 1 })).toHaveLength(1);
    expect(await store.docList(collection, { limit: null })).toHaveLength(2);
    expect(await store.docList(collection, { owner: userId, limit: null })).toHaveLength(2);
  }, 60_000);

  it("réinitialise toute la progression personnelle sans effacer celle des autres", async () => {
    const userId = crypto.randomUUID();
    const otherId = crypto.randomUUID();
    await store.ensureUser(userId, { displayName: "Démo", avatar: "🦊" });
    await store.ensureUser(otherId, { displayName: "Collègue", avatar: "🐼" });
    const brief = BriefSchema.parse({ topic: "Échecs", isTechnical: false });
    const plan = await new MockAiService().planCourse(brief);
    const courseId = await store.createCourse(userId, brief, plan);
    const steps = await store.getCourseSteps(userId, courseId);
    const practiceId = await store.createPractice(userId, "table", { status: "active", level: "debutant", meta: {}, data: {} });
    await store.applyProgress(userId, { xpDelta: 120, streak: 2, bestStreak: 3, lastActiveDate: "2026-11-17" });
    await store.addActivity(userId, "step_completed", 120, {});
    await store.awardBadges(userId, ["first-step"]);
    for (const collection of ["wallets", "inventories", "profiles", "ledger", "idempotency", "collections", "card-quizzes", "attempts", "table_scores"]) {
      await store.docPut(collection, userId, { score: 100 }, userId);
      await store.docPut(collection, otherId, { score: 200 }, otherId);
    }
    await store.docPut("llm_usage", userId, { tokens: 10 }, userId);
    await store.docPut("thrones", `test-${userId}`, { holder: { userId }, score: 100, defenses: 2, since: "2026-11-17", challengeId: "shared" });
    await store.docPut("rooms", `test-${userId}`, { hostId: otherId, players: { [userId]: { name: "Démo" }, [otherId]: { name: "Collègue" } } }, otherId);
    await store.docPut("trades", `test-${userId}`, { fromUserId: otherId, toUserId: userId, status: "open" }, otherId);

    await store.resetProgress(userId);

    expect(await store.getUser(userId)).toMatchObject({ displayName: "Démo", xp: 0, streak: 0, bestStreak: 0, lastActiveDate: null });
    expect(await store.listCourses(userId)).toEqual([]);
    expect(await store.getStep(userId, steps[0].id)).toBeNull();
    expect(await store.getPractice(userId, practiceId, "table")).toBeNull();
    expect(await store.listActivity(userId)).toEqual([]);
    expect((await store.listBadges(userId)).size).toBe(0);
    expect((await store.xpSince(null, 1000)).some((r) => r.userId === userId)).toBe(false);
    for (const collection of ["wallets", "inventories", "profiles", "ledger", "idempotency", "collections", "card-quizzes", "attempts", "table_scores"]) {
      expect(await store.docGet(collection, userId)).toBeNull();
      expect((await store.docGet(collection, otherId))?.data).toEqual({ score: 200 });
    }
    expect((await store.docGet("llm_usage", userId))?.data).toEqual({ tokens: 10 });
    expect((await store.docGet("thrones", `test-${userId}`))?.data).toMatchObject({ holder: null, score: 0, defenses: 0, since: null, challengeId: "shared" });
    expect((await store.docGet<{ players: Record<string, unknown> }>("rooms", `test-${userId}`))?.data.players).toEqual({ [otherId]: { name: "Collègue" } });
    expect((await store.docGet("trades", `test-${userId}`))?.data).toMatchObject({ status: "cancelled" });
  }, 60_000);

  it("déverrouille les étapes une à une et termine le parcours", async () => {
    const userId = crypto.randomUUID();
    await store.ensureUser(userId, { displayName: "Testeur", avatar: "🦊" });
    const brief = BriefSchema.parse({ topic: "Échecs", isTechnical: false });
    const plan = await new MockAiService().planCourse(brief);
    const courseId = await store.createCourse(userId, brief, plan);

    const steps = await store.getCourseSteps(userId, courseId);
    expect(steps[0].status).toBe("available");
    expect(steps.slice(1).every((s) => s.status === "locked")).toBe(true);
    expect(await store.getStep(crypto.randomUUID(), steps[0].id)).toBeNull();

    const failed = await store.completeStep(userId, steps[0].id, { score: 1, maxScore: 10, xp: 0, passed: false });
    expect(failed.firstCompletion).toBe(false);
    expect((await store.getStep(userId, steps[1].id))?.status).toBe("locked");

    // Validations simultanées de la même étape : l'XP ne doit être comptée qu'une fois.
    const concurrent = await Promise.all(
      Array.from({ length: 5 }, () => store.completeStep(userId, steps[0].id, { score: 10, maxScore: 10, xp: 10, passed: true })),
    );
    expect(concurrent.filter((r) => r.firstCompletion)).toHaveLength(1);

    let last = { courseCompleted: false, firstCompletion: false, nextStepId: null as string | null };
    for (const step of steps) last = await store.completeStep(userId, step.id, { score: 10, maxScore: 10, xp: 10, passed: true });
    expect(last.courseCompleted).toBe(true);

    const card = (await store.listCourses(userId))[0];
    expect(card.progress).toEqual({ completed: steps.length, total: steps.length });
    expect(card.completedAt).not.toBeNull();

    const replay = await store.completeStep(userId, steps[0].id, { score: 10, maxScore: 10, xp: 10, passed: true });
    expect(replay.firstCompletion).toBe(false);
    expect(await store.deleteCourse(userId, courseId)).toBe(true);
    expect(await store.listCourses(userId)).toEqual([]);
  }, 60_000);

  it("gère les dates de série, l'XP par période et la recherche d'utilisateurs", async () => {
    const userId = crypto.randomUUID();
    await store.ensureUser(userId, { displayName: "Lynx Rapide", avatar: "🐱" });
    const user = await store.applyProgress(userId, { xpDelta: 120, streak: 2, bestStreak: 2, lastActiveDate: "2026-05-10" });
    expect(user.lastActiveDate).toBe("2026-05-10");
    await store.addActivity(userId, "step_completed", 120, { type: "quiz" });
    const since = new Date(Date.now() - 86_400_000).toISOString();
    expect((await store.xpSince(since, 10)).find((r) => r.userId === userId)?.xp).toBe(120);
    expect((await store.searchUsers("lynx", 5)).some((u) => u.id === userId)).toBe(true);
    expect((await store.listUsers([userId]))[0].displayName).toBe("Lynx Rapide");
  });

  it("ajuste l'XP sans descendre sous zéro", async () => {
    const userId = crypto.randomUUID();
    await store.ensureUser(userId, { displayName: "Ajusté", avatar: "🦊" });
    await store.applyProgress(userId, { xpDelta: 100, streak: 1, bestStreak: 1, lastActiveDate: "2026-05-10" });
    expect((await store.adjustXp(userId, 250)).xp).toBe(350);
    expect((await store.adjustXp(userId, -1_000)).xp).toBe(0);
  });

  it("stocke des documents et garantit l'atomicité des transactions", async () => {
    const owner = crypto.randomUUID();
    await store.docPut("wallets", owner, { balance: 0 }, owner);
    await Promise.all(
      Array.from({ length: 20 }, () =>
        store.atomic(async (tx) => {
          const w = await tx.get<{ balance: number }>("wallets", owner);
          await tx.put("wallets", owner, { balance: (w?.data.balance ?? 0) + 5 }, owner);
        }),
      ),
    );
    expect((await store.docGet<{ balance: number }>("wallets", owner))?.data.balance).toBe(100);

    await expect(
      store.atomic(async (tx) => {
        await tx.put("wallets", owner, { balance: -1 }, owner);
        throw new Error("annulation");
      }),
    ).rejects.toThrow("annulation");
    expect((await store.docGet<{ balance: number }>("wallets", owner))?.data.balance).toBe(100);

    await store.docPut("rooms", "r1", { code: "ABC123", status: "lobby" }, owner);
    expect((await store.docFind("rooms", { code: "ABC123" }))[0]?.id).toBe("r1");
    expect((await store.docList("rooms", { owner })).length).toBe(1);
    await store.docDelete("rooms", "r1");
    expect(await store.docGet("rooms", "r1")).toBeNull();
  }, 60_000);
});
