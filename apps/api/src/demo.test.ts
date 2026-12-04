import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { resetDemoProgress } from "./server/demo";
import { MemoryStore } from "@arena/db/memory";

describe("remise à zéro en démo", () => {
  it("refuse la remise à zéro hors du mode démo sans toucher à la progression", async () => {
    const store = new MemoryStore();
    const user = await store.ensureUser(randomUUID(), { displayName: "Test", avatar: "🙂" });
    await store.applyProgress(user.id, { xpDelta: 100, streak: 1, bestStreak: 1, lastActiveDate: "2026-11-17" });
    await expect(resetDemoProgress({ store, user, llmMode: "litellm" })).rejects.toMatchObject({ status: 403 });
    expect((await store.getUser(user.id))?.xp).toBe(100);
  });
});
