import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryStore } from "@arena/db/memory";
import type { Store } from "@arena/db/types";
import type { MillionView } from "@arena/domain/arena/million";
import type { RoomView } from "./arena/service";
import { runWithRequest } from "./http/request-context";
import { dispatch } from "./api/router";
import "./api/v1";

const state = vi.hoisted(() => ({ store: null as Store | null }));
vi.mock("./store", () => ({ getStore: () => state.store }));

beforeEach(() => {
  state.store = new MemoryStore();
  vi.stubEnv("STORE_MODE", "memory");
  vi.stubEnv("LLM_MODE", "mock");
  vi.stubEnv("AUTH_MODE", "browser");
  vi.stubEnv("FEATURE_ARENA", "true");
  vi.stubEnv("ADMIN_TIME_TRAVEL", "false");
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

async function request(user: string, method: "GET" | "POST", path: string, body?: unknown): Promise<Response> {
  const req = new Request(`http://localhost/api/v1${path}`, {
    method, headers: { cookie: `arena_uid=${user}`, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return (await runWithRequest(req, () => dispatch(req, method, path.slice(1).split("/")))).result;
}

describe("API jokers en direct", () => {
    it("applique le gel via la route publique et valide les entrées", async () => {
      const alice = randomUUID();
      const bob = randomUUID();
      const created = await request(alice, "POST", "/rooms", { category: "mix", level: "intermediaire", questionCount: 5 });
      expect(created.status).toBe(201);
      const { code } = await created.json() as { code: string };
      const joined = await (await request(bob, "POST", `/rooms/${code}/join`)).json() as RoomView;
      const target = joined.players.find((p) => p.isMe)!.key;
      await request(alice, "POST", `/rooms/${code}/start`);
      const now = Date.now();
      vi.spyOn(Date, "now").mockReturnValue(now + 4_100);
      const applied = await request(alice, "POST", `/rooms/${code}/jokers`, { index: 0, kind: "freeze", target });
      expect(applied.status).toBe(200);
      const victim = await (await request(bob, "GET", `/rooms/${code}`)).json() as RoomView;
      expect(victim.me.effect?.kind).toBe("freeze");
      expect((await request(bob, "POST", `/rooms/${code}/answers`, { index: 0, choice: 0 })).status).toBe(409);
      expect((await request(alice, "POST", `/rooms/${code}/jokers`, { index: -1, kind: "unknown" })).status).toBe(400);
    });

    it("respecte la désactivation de l'arène", async () => {
      const user = randomUUID();
      const { code } = await (await request(user, "POST", "/rooms", { category: "mix", level: "intermediaire", questionCount: 5 })).json() as { code: string };
      vi.stubEnv("FEATURE_ARENA", "false");
      expect((await request(user, "POST", `/rooms/${code}/jokers`, { index: 0, kind: "shield" })).status).toBe(404);
    });
});

describe("API privée Million Tech", () => {
  it("crée en mode démo avec les vraies questions puis reprend le même état après requête/rechargement", async () => {
    const user = randomUUID();
    expect(await (await request(user, "GET", "/million")).json()).toEqual({ game: null });
    const created = await request(user, "POST", "/million", {});
    expect(created.status).toBe(200);
    const game = await created.json() as MillionView;
    expect(game).toMatchObject({ status: "playing", mode: "demo", total: 15 });
    expect(game.question).not.toHaveProperty("answer");
    expect(game.question).not.toHaveProperty("explanation");
    expect(await (await request(user, "GET", `/million/${game.id}`)).json()).toEqual(game);
    expect(await (await request(user, "GET", "/million")).json()).toEqual({ game });
    const stranger = randomUUID();
    expect((await request(stranger, "GET", `/million/${game.id}`)).status).toBe(404);
    expect((await request(stranger, "POST", `/million/${game.id}/answers`, { index: 0, choice: 0 })).status).toBe(404);
  });

  it("valide les payloads avant toute mutation et garde le joker sur la reprise", async () => {
    const user = randomUUID();
    const game = await (await request(user, "POST", "/million", {})).json() as MillionView;
    expect((await request(user, "POST", `/million/${game.id}/answers`, { index: -1, choice: 7 })).status).toBe(400);
    expect((await request(user, "POST", `/million/${game.id}/jokers`, { index: 0, kind: "inconnu" })).status).toBe(400);
    const applied = await (await request(user, "POST", `/million/${game.id}/jokers`, { index: 0, kind: "fifty" })).json() as MillionView;
    expect(applied.removed).toHaveLength(2);
    expect(applied.jokers.fifty).toBe(false);
    expect(await (await request(user, "GET", "/million")).json()).toEqual({ game: applied });
    expect((await request(user, "POST", `/million/${game.id}/answers`, { index: 0, choice: applied.removed[0] })).status).toBe(400);
  });

  it("applique le feature flag à toutes les routes du jeu", async () => {
    vi.stubEnv("FEATURE_ARENA", "false");
    const user = randomUUID();
    const id = randomUUID();
    for (const [method, path, body] of [
      ["GET", "/million", undefined], ["GET", `/million/${id}`, undefined],
      ["POST", "/million", {}], ["POST", `/million/${id}/answers`, { index: 0, choice: 0 }],
      ["POST", `/million/${id}/stop`, { index: 0 }], ["POST", `/million/${id}/jokers`, { index: 0, kind: "expert" }],
    ] as const) {
      expect((await request(user, method, path, body)).status).toBe(404);
    }
  });

  it("limite les créations de partie sans régénérer lors des reprises", async () => {
    const user = randomUUID();
    const first = await (await request(user, "POST", "/million", {})).json() as MillionView;
    for (let i = 1; i < 6; i++) {
      const resumed = await (await request(user, "POST", "/million", {})).json() as MillionView;
      expect(resumed.id).toBe(first.id);
    }
    expect((await request(user, "POST", "/million", {})).status).toBe(429);
  });

  it("la remise à zéro efface partie et historique du joueur, sans toucher ceux d'un collègue", async () => {
    const user = randomUUID();
    const colleague = randomUUID();
    await request(user, "POST", "/million", {});
    await request(colleague, "POST", "/million", {});
    expect(await state.store!.docGet("arena_question_history", user)).not.toBeNull();
    await state.store!.resetProgress(user);
    expect(await state.store!.docGet("million_games", user)).toBeNull();
    expect(await state.store!.docGet("arena_question_history", user)).toBeNull();
    expect(await state.store!.docGet("million_games", colleague)).not.toBeNull();
    expect(await state.store!.docGet("arena_question_history", colleague)).not.toBeNull();
  });
});
