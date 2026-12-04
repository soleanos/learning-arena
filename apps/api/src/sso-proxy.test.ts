import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryStore } from "@arena/db/memory";
import { buildApp } from "./app";
import { uuidFromIdentity } from "./server/context";
import { BriefSchema } from "@arena/domain/schemas";
import { setClockOffsetMs } from "@arena/domain/clock";
import { MockAiService } from "./ai/mock-service";
import { listCoursesForAdmin } from "./courses/publication";

const state = vi.hoisted((): { store?: MemoryStore } => ({}));
vi.mock("./store", () => ({ getStore: () => {
  if (!state.store) throw new Error("Test store not initialized");
  return state.store;
} }));

beforeEach(() => {
  state.store = new MemoryStore();
  vi.stubEnv("STORE_MODE", "memory");
  vi.stubEnv("LLM_MODE", "mock");
  vi.stubEnv("AUTH_MODE", "sso");
  vi.stubEnv("AUTH_TRUSTED_HEADER", "x-auth-request-email");
  vi.stubEnv("AUTH_TRUSTED_NAME_HEADER", "x-auth-request-user");
  vi.stubEnv("AUTH_PROXY_SIGNATURE", "test-only-proxy-secret");
  vi.stubEnv("OIDC_ISSUER", "");
  vi.stubEnv("OIDC_CLIENT_ID", "");
  vi.stubEnv("ADMIN_EMAILS", "admin@example.com");
  vi.stubEnv("ADMIN_TIME_TRAVEL", "false");
});
afterEach(() => {
  setClockOffsetMs(0);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const proxyHeaders = (email: string) => ({
  "x-auth-request-email": email,
  "x-auth-proxy-signature": "test-only-proxy-secret",
});

describe("gestion administrative des parcours et annonces", () => {
  it("protège les opérations et diffuse une annonce persistante jusqu'à son retrait", async () => {
    const app = buildApp();
    const admin = proxyHeaders("admin@example.com");
    const learner = proxyHeaders("learner@example.com");
    try {
      for (const [method, url, payload] of [
        ["GET", "/api/v1/admin/courses", undefined],
        ["GET", "/api/v1/admin/courses/purge?before=2026-01-01", undefined],
        ["POST", "/api/v1/admin/courses/purge", { before: "2026-01-01" }],
        ["DELETE", "/api/v1/admin/courses/missing", undefined],
        ["POST", "/api/v1/admin/courses/missing/launch", undefined],
        ["POST", "/api/v1/admin/announcements", { title: "Saison", message: "Bienvenue" }],
        ["DELETE", "/api/v1/admin/announcements", undefined],
      ] as const) {
        expect((await app.inject({ method, url, payload, headers: learner })).statusCode).toBe(403);
        expect((await app.inject({ method, url, payload })).statusCode).toBe(401);
      }
      expect((await app.inject({ method: "POST", url: "/api/v1/admin/announcements", headers: admin, payload: { title: " ", message: " " } })).statusCode).toBe(400);
      const first = await app.inject({ method: "POST", url: "/api/v1/admin/announcements", headers: admin, payload: { title: " Saison ", message: "Bienvenue\nà tous <script>" } });
      expect(first.statusCode).toBe(200);
      expect(first.json().announcement.title).toBe("Saison");
      const second = await app.inject({ url: "/api/v1/announcements" });
      expect(second.json()).toEqual(first.json());
      const replacement = await app.inject({ method: "POST", url: "/api/v1/admin/announcements", headers: admin, payload: { title: "Information", message: "Nouveau message" } });
      expect(replacement.json().announcement.id).not.toBe(first.json().announcement.id);
      expect((await app.inject({ url: "/api/v1/announcements" })).json()).toEqual(replacement.json());
      expect((await app.inject({ method: "DELETE", url: "/api/v1/admin/announcements", headers: admin })).statusCode).toBe(200);
      expect((await app.inject({ url: "/api/v1/announcements" })).json()).toEqual({ announcement: null });
    } finally {
      await app.close();
    }
  });

  it("lance une copie privée et supprime la source publiée sans supprimer la copie", async () => {
    const store = state.store!;
    const owner = crypto.randomUUID();
    await store.ensureUser(owner, { displayName: "Auteur", avatar: "A" });
    const brief = BriefSchema.parse({ topic: "Confiance en soi", isTechnical: false });
    const source = await store.createCourse(owner, brief, await new MockAiService().planCourse(brief));
    const sourceStep = (await store.getCourseSteps(owner, source))[0];
    await store.completeStep(owner, sourceStep.id, { score: 10, maxScore: 10, xp: 10, passed: true });
    const app = buildApp();
    const headers = proxyHeaders("admin@example.com");
    try {
      const launched = await app.inject({ method: "POST", url: `/api/v1/admin/courses/${source}/launch`, headers });
      expect(launched.statusCode).toBe(200);
      const copyId = launched.json().id as string;
      expect(copyId).not.toBe(source);
      expect((await app.inject({ method: "POST", url: `/api/v1/admin/courses/${source}/launch`, headers })).json()).toEqual({ id: copyId });
      const adminId = uuidFromIdentity("admin@example.com");
      expect((await store.getCourse(adminId, copyId))?.progress.completed).toBe(0);
      expect((await store.getStep(owner, sourceStep.id))?.status).toBe("completed");
      expect((await store.getCourseSteps(adminId, copyId))[0].id).not.toBe(sourceStep.id);
      expect((await app.inject({ method: "POST", url: `/api/v1/admin/courses/${copyId}/launch`, headers })).json()).toEqual({ id: copyId });
      expect((await app.inject({ method: "POST", url: `/api/v1/admin/courses/${source}/review`, headers, payload: { decision: "approve" } })).statusCode).toBe(200);
      expect((await app.inject({ method: "DELETE", url: `/api/v1/admin/courses/${source}`, headers })).statusCode).toBe(200);
      expect(await store.getCourse(owner, source)).toBeNull();
      expect(await store.getStep(owner, sourceStep.id)).toBeNull();
      expect(await store.docGet("course_pubs", source)).toBeNull();
      expect(await store.getCourse(adminId, copyId)).not.toBeNull();
      expect((await app.inject({ method: "POST", url: `/api/v1/admin/courses/${source}/launch`, headers })).statusCode).toBe(404);
      expect((await app.inject({ method: "POST", url: `/api/v1/admin/courses/${copyId}/review`, headers, payload: { decision: "approve" } })).statusCode).toBe(409);
      await app.inject({ method: "DELETE", url: `/api/v1/admin/courses/${copyId}`, headers });
      expect(await store.docFind("course_adoptions", { courseId: copyId })).toEqual([]);
    } finally {
      await app.close();
    }
  });

  it("purge tous les auteurs strictement avant minuit UTC et rejette les dates invalides", async () => {
    const store = state.store!;
    const brief = BriefSchema.parse({ topic: "Gestion de projet", isTechnical: false });
    const plan = await new MockAiService().planCourse(brief);
    const createAt = async (at: string) => {
      setClockOffsetMs(Date.parse(at) - Date.now());
      return store.createCourse(crypto.randomUUID(), brief, plan);
    };
    const old1 = await createAt("1900-01-01T10:00:00Z");
    const old2 = await createAt("1900-01-02T23:59:59Z");
    const boundary = await createAt("1900-01-03T00:00:00Z");
    setClockOffsetMs(0);
    const app = buildApp();
    const headers = proxyHeaders("admin@example.com");
    try {
      for (const before of ["", "1900-02-30", "invalid", "1900-01-03T12:00:00Z"]) {
        expect((await app.inject({ method: "POST", url: "/api/v1/admin/courses/purge", headers, payload: { before } })).statusCode).toBe(400);
      }
      expect((await app.inject({ url: "/api/v1/admin/courses/purge?before=1900-01-03", headers })).json()).toEqual({ count: 2 });
      expect((await app.inject({ method: "POST", url: "/api/v1/admin/courses/purge", headers, payload: { before: "1900-01-03" } })).json()).toEqual({ deleted: 2 });
      const ids = (await store.listAllCourses(null)).map((c) => c.id);
      expect(ids).not.toContain(old1);
      expect(ids).not.toContain(old2);
      expect(ids).toContain(boundary);
    } finally {
      await app.close();
    }
  });

  it("consulte les parcours au-delà de l'ancienne limite de 1000", async () => {
    const store = state.store!;
    const owner = crypto.randomUUID();
    const brief = BriefSchema.parse({ topic: "Catalogue complet", isTechnical: false });
    const plan = await new MockAiService().planCourse(brief);
    const ids = [];
    for (let i = 0; i < 1001; i++) ids.push(await store.createCourse(owner, brief, plan));
    const listed = await listCoursesForAdmin(store);
    expect(listed.courses.filter((c) => c.ownerId === owner).map((c) => c.id).sort()).toEqual(ids.sort());
  });
});

describe("SSO par le proxy infrastructure", () => {
  it("accepte le proxy existant sans secret en production et conserve les controles d'acces", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AUTH_PROXY_SIGNATURE", "");
    const app = buildApp();
    const headers = { "x-auth-request-email": "unsigned@example.com", "x-auth-request-user": "Unsigned" };
    try {
      const response = await app.inject({ url: "/api/v1/me", headers });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({
        identity: { via: "sso", email: "unsigned@example.com" },
        isAdmin: false,
        demoAdmin: { available: false },
      });
      expect((await app.inject({ url: "/api/v1/me" })).statusCode).toBe(401);
      expect((await app.inject({ url: "/api/v1/me", headers: { "x-auth-request-email": "invalid" } })).statusCode).toBe(401);
      expect((await app.inject({ url: "/api/v1/admin/overview", headers })).statusCode).toBe(403);
    } finally {
      await app.close();
    }
  });

  it("refuse une identite absente, non signee, falsifiee ou invalide", async () => {
    const app = buildApp();
    try {
      for (const headers of [
        {},
        { "x-auth-request-email": "alice@example.com" },
        { "x-auth-request-email": "alice@example.com", "x-auth-proxy-signature": "forged" },
        { "x-auth-request-email": "not-an-email", "x-auth-proxy-signature": "test-only-proxy-secret" },
      ]) {
        expect((await app.inject({ url: "/api/v1/me", headers })).statusCode).toBe(401);
      }
    } finally {
      await app.close();
    }
  });

  it("retrouve le meme compte SSO sans cookie et applique ADMIN_EMAILS", async () => {
    const app = buildApp();
    const headers = {
      "x-auth-request-email": " Alice@Example.com ",
      "x-auth-request-user": "Alice",
      "x-auth-proxy-signature": "test-only-proxy-secret",
    };
    try {
      const first = await app.inject({ url: "/api/v1/me", headers });
      expect(first.statusCode).toBe(200);
      expect(first.json()).toMatchObject({
        user: { id: uuidFromIdentity("alice@example.com"), displayName: "Alice" },
        identity: { via: "sso", email: "alice@example.com" },
        isAdmin: false,
        demoAdmin: { available: false },
      });
      await state.store!.applyProgress(first.json().user.id, { xpDelta: 100, streak: 1, bestStreak: 1, lastActiveDate: "2026-11-24" });
      const second = await app.inject({ url: "/api/v1/me", headers: { ...headers, "x-auth-request-email": "alice@example.com" } });
      expect(second.json().user).toMatchObject({ id: first.json().user.id, xp: 100 });
      expect((await app.inject({ url: "/api/v1/admin/overview", headers })).statusCode).toBe(403);
      const admin = await app.inject({ url: "/api/v1/me", headers: { ...headers, "x-auth-request-email": "admin@example.com" } });
      expect(admin.json().isAdmin).toBe(true);
    } finally {
      await app.close();
    }
  });

  it("signale un echec de provisionnement et permet une nouvelle tentative", async () => {
    const app = buildApp();
    const headers = { "x-auth-request-email": "retry@example.com", "x-auth-proxy-signature": "test-only-proxy-secret" };
    const put = vi.spyOn(state.store!, "docPut").mockRejectedValueOnce(new Error("write failed"));
    try {
      expect((await app.inject({ url: "/api/v1/me", headers })).statusCode).toBe(500);
      expect((await app.inject({ url: "/api/v1/me", headers })).statusCode).toBe(200);
      expect(put.mock.calls.filter(([collection]) => collection === "identities")).toHaveLength(2);
    } finally {
      await app.close();
    }
  });
});
