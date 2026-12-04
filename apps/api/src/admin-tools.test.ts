import { afterEach, describe, expect, it } from "vitest";
import { nowIso, nowMs, setClockOffsetMs } from "@arena/domain/clock";
import { getConfig } from "./config";
import { eventNow } from "./events/advent";
import { clockView, setSimulatedDate, syncClock } from "./server/clock";
import { banMode } from "./server/bans";
import { demoAdminAllowed } from "./server/demo-admin";
import { MemoryStore } from "@arena/db/memory";
import { BriefSchema, CoursePlanSchema } from "@arena/domain/schemas";
import { CourseImportSchema, exportAdminCourse, importAdminCourse, importCourse } from "./courses/administration";

const headers = (values: Record<string, string>) => new Headers(values);
const local = { host: "localhost:3000" };

describe("bannissement", () => {
  it("n'est proposé qu'avec des identités durables, ou en démo locale", () => {
    const base = { NODE_ENV: "test", STORE_MODE: "memory", PUBLIC_URL: "http://localhost:3000" };
    expect(banMode(getConfig({ ...base, AUTH_MODE: "sso", AUTH_TRUSTED_HEADER: "x-user" }), headers(local))).toBe("durable");
    expect(banMode(getConfig({ ...base, AUTH_MODE: "browser" }), headers(local))).toBeNull();
    expect(banMode(getConfig({ ...base, AUTH_MODE: "hybrid", AUTH_TRUSTED_HEADER: "x-user" }), headers(local))).toBeNull();
    const demo = getConfig({ ...base, AUTH_MODE: "browser", DEMO_ADMIN: "true" });
    const saved = process.env.ARENA_LISTEN_HOST;
    process.env.ARENA_LISTEN_HOST = "127.0.0.1";
    try {
      expect(banMode(demo, headers(local))).toBe("demo");
      expect(banMode(demo, headers({ host: "arena.example.com" }))).toBeNull();
    } finally {
      if (saved === undefined) delete process.env.ARENA_LISTEN_HOST;
      else process.env.ARENA_LISTEN_HOST = saved;
    }
  });
});

describe("export / import de parcours", () => {
  it("restitue la structure et les contenus valides dans un nouveau parcours", async () => {
    const store = new MemoryStore();
    const brief = BriefSchema.parse({ topic: "Git" });
    const plan = CoursePlanSchema.parse({
      title: "Git",
      modules: [1, 2].map((n) => ({ title: `Module ${n}`, steps: [1, 2].map((s) => ({ type: "lesson", title: `Leçon ${s}`, summary: "Un résumé court" })) })),
    });
    const source = await store.createCourse("a", brief, plan);
    const [first] = await store.getCourseSteps("a", source);
    await store.setStepContent(first.id, "ready", { invalid: true }, null);

    const exported = await exportAdminCourse(store, source);
    expect(exported.plan.modules[0].steps[0].content).toEqual({ invalid: true });
    const result = await importAdminCourse(store, "b", CourseImportSchema.parse(JSON.parse(JSON.stringify(exported))));
    expect(result).toMatchObject({ steps: 4, contents: 0 });
    expect(result.invalid).toHaveLength(1);
    expect(result.missing).toHaveLength(3);
    expect((await store.getCourse("b", result.id))?.modules).toHaveLength(2);
    expect(CourseImportSchema.safeParse({ ...exported, format: "autre" }).success).toBe(false);
    await expect(
      importCourse(store, "b", CourseImportSchema.parse(JSON.parse(JSON.stringify(exported))), { requireComplete: true }),
    ).rejects.toMatchObject({ status: 422 });
  });
});

describe("admin de démo", () => {
  const config = getConfig({ NODE_ENV: "test", STORE_MODE: "memory", DEMO_ADMIN: "true", PUBLIC_URL: "http://localhost:3000" });

  it("n'est disponible que sur un poste local isolé", () => {
    expect(demoAdminAllowed(config, headers(local), "127.0.0.1")).toBe(true);
    expect(demoAdminAllowed(config, headers({ host: "[::1]:3000", "x-forwarded-for": "127.0.0.1" }), "::1")).toBe(true);
  });

  it("est refusé avec une base partagée, le SSO ou sans DEMO_ADMIN", () => {
    for (const env of [
      { STORE_MODE: "postgres", DATABASE_URL: "postgres://x" },
      { STORE_MODE: "mongodb", MONGODB_URI: "mongodb://x" },
      { STORE_MODE: "memory", AUTH_MODE: "sso", AUTH_TRUSTED_HEADER: "x-user" },
      { STORE_MODE: "memory", DEMO_ADMIN: "false" },
    ]) {
      const c = getConfig({ NODE_ENV: "test", DEMO_ADMIN: "true", PUBLIC_URL: "http://localhost:3000", ...env });
      expect(demoAdminAllowed(c, headers(local), "127.0.0.1")).toBe(false);
    }
  });

  it("est refusé dès que le serveur ou la requête ne sont pas locaux", () => {
    expect(demoAdminAllowed(config, headers(local), undefined)).toBe(false);
    expect(demoAdminAllowed(config, headers(local), "0.0.0.0")).toBe(false);
    expect(demoAdminAllowed(config, headers({ host: "arena.example.com" }), "127.0.0.1")).toBe(false);
    expect(demoAdminAllowed(config, headers({ ...local, "x-forwarded-for": "10.0.0.5" }), "127.0.0.1")).toBe(false);
    expect(demoAdminAllowed(config, headers({ ...local, "x-forwarded-host": "arena.example.com" }), "127.0.0.1")).toBe(false);
    const deployed = getConfig({ NODE_ENV: "test", STORE_MODE: "memory", DEMO_ADMIN: "true", PUBLIC_URL: "https://arena.example.com" });
    expect(demoAdminAllowed(deployed, headers(local), "127.0.0.1")).toBe(false);
  });
});

describe("horloge métier simulée", () => {
  const saved = { STORE_MODE: process.env.STORE_MODE, ADMIN_TIME_TRAVEL: process.env.ADMIN_TIME_TRAVEL };
  afterEach(() => {
    Object.assign(process.env, saved);
    for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k];
    setClockOffsetMs(0);
  });

  it("n'est autorisée par défaut qu'en stockage local", () => {
    expect(getConfig({ NODE_ENV: "test", STORE_MODE: "memory" }).timeTravel).toBe(true);
    expect(getConfig({ NODE_ENV: "test", STORE_MODE: "postgres", DATABASE_URL: "postgres://x" }).timeTravel).toBe(false);
    expect(getConfig({ NODE_ENV: "test", STORE_MODE: "mongodb", MONGODB_URI: "mongodb://x", ADMIN_TIME_TRAVEL: "true" }).timeTravel).toBe(true);
  });

  it("simule une date pour toute l'application puis revient à l'heure réelle", async () => {
    process.env.STORE_MODE = "memory";
    delete process.env.ADMIN_TIME_TRAVEL;
    const store = new MemoryStore();
    const view = await setSimulatedDate(store, "2025-12-10T09:00:00.000Z", "admin");
    expect(view.simulated).toBe(true);
    expect(Math.abs(nowMs() - Date.parse("2025-12-10T09:00:00.000Z"))).toBeLessThan(5_000);
    expect(nowIso().slice(0, 10)).toBe("2025-12-10");
    expect(eventNow().toISOString().slice(0, 10)).toBe("2025-12-10");

    // Une autre instance relit le réglage partagé.
    setClockOffsetMs(0);
    await syncClock(store, true);
    expect(nowIso().slice(0, 10)).toBe("2025-12-10");

    expect((await setSimulatedDate(store, null, "admin")).simulated).toBe(false);
    expect(Math.abs(nowMs() - Date.now())).toBeLessThan(1_000);
  });

  it("est neutralisée lorsque la simulation est interdite", async () => {
    const store = new MemoryStore();
    process.env.STORE_MODE = "memory";
    await setSimulatedDate(store, "2025-12-10T09:00:00.000Z", "admin");
    process.env.ADMIN_TIME_TRAVEL = "false";
    await syncClock(store, true);
    expect(Math.abs(nowMs() - Date.now())).toBeLessThan(1_000);
    await expect(setSimulatedDate(store, "2025-12-11T09:00:00.000Z", "admin")).rejects.toThrow(/désactivée/);
    expect((await clockView(store)).allowed).toBe(false);
  });
});
