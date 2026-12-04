import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryStore } from "@arena/db/memory";
import { QUESTION_BANK } from "@arena/domain/arena/questions";
import { COUNTDOWN_MS, QUESTION_MS } from "./arena/engine";
import * as arena from "./arena/service";
import type { RequestContext } from "./server/context";
import { getAi } from "./ai";
import { LiteLlmAiService } from "./ai/litellm-service";
import { getConfig } from "./config";

async function setup() {
  const store = new MemoryStore();
  const users = await Promise.all(["Alice", "Bob", "Charlie"].map((displayName) => store.ensureUser(randomUUID(), { displayName, avatar: "A" })));
  return users.map((user): RequestContext => ({ store, user, llmMode: "mock" }));
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("questions de trône", () => {
  it("renouvelle la série par joueur et la conserve après rechargement sans révéler les réponses", async () => {
    const [alice, bob] = await setup();
    const id = `throne-test-${randomUUID()}`;
    await alice.store.docPut("challenges", id, {
      kind: "throne", title: "Test", category: "mix", level: "avance", questions: QUESTION_BANK.slice(0, 10),
      creatorId: null, creatorName: null, code: null, createdAt: new Date().toISOString(), expiresAt: null, throneKey: id,
    });
    await alice.store.docPut("thrones", id, { category: "mix", challengeId: id, holder: null, score: 0, since: null, defenses: 0 });
    const first = await arena.nextChallengeQuestion(alice, id);
    const second = await arena.nextChallengeQuestion(bob, id);
    expect(await arena.nextChallengeQuestion(alice, id)).toMatchObject({ question: first.question, deadline: first.deadline });
    const a = (await alice.store.docGet<{ questions: typeof QUESTION_BANK }>("attempts", `${id}:${alice.user.id}`))!.data.questions;
    const b = (await alice.store.docGet<{ questions: typeof QUESTION_BANK }>("attempts", `${id}:${bob.user.id}`))!.data.questions;
    expect(a).toHaveLength(10);
    expect(b).toHaveLength(10);
    expect(a.map((q) => q.question)).not.toEqual(b.map((q) => q.question));
    expect(first.question).not.toHaveProperty("answer");
    const answer = await arena.answerChallenge(alice, id, { index: 0, choice: a[0].answer });
    expect(answer.correct).toBe(true);
    expect(second.total).toBe(10);
  });

  it("évite les répétitions de texte même sous des identifiants différents et respecte le niveau débutant", async () => {
    const [ctx] = await setup();
    await ctx.store.docPut("question_pool", randomUUID(), { ...QUESTION_BANK[0], id: randomUUID() });
    const first = await arena.sourceQuestions(ctx, { category: "mix", level: "debutant", count: 10 });
    const second = await arena.sourceQuestions(ctx, { category: "mix", level: "debutant", count: 10 });
    expect(first.every((q) => q.difficulty === 1)).toBe(true);
    expect(new Set(first.map((q) => q.question)).size).toBe(10);
    expect(second.some((q) => first.some((p) => p.question === q.question))).toBe(false);
  });

  it("transmet les questions récentes à l'IA et conserve une question générée sans doublon", async () => {
    const [ctx] = await setup();
    const generated = { ...QUESTION_BANK[0], difficulty: 3, question: `Question originale ${randomUUID()} ?` };
    const generate = vi.spyOn(getAi("litellm"), "generateQuestions").mockResolvedValue([generated, { ...generated, id: "another-id" }]);
    await ctx.store.docPut("arena_question_history", ctx.user.id, { seen: ["Une question précédente ?"] }, ctx.user.id);
    const questions = await arena.sourceQuestions({ ...ctx, llmMode: "litellm" }, { category: "mix", level: "avance", count: 10 });
    expect(generate).toHaveBeenCalledWith(expect.objectContaining({ avoid: ["Une question précédente ?"], level: "avance" }));
    expect(questions.filter((q) => q.question === generated.question)).toHaveLength(1);
    const selected = questions.find((q) => q.question === generated.question)!;
    expect(selected.options[selected.answer]).toBe(generated.options[generated.answer]);
  });

  it("ne sert pas de questions IA non vérifiées si l'examinateur est indisponible", async () => {
    const ai = new LiteLlmAiService(getConfig({ NODE_ENV: "test", FEATURE_QUIZ_VERIFICATION: "true" }));
    let calls = 0;
    vi.stubGlobal("fetch", vi.fn(async () => {
      if (calls++ === 0) return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ questions: QUESTION_BANK.slice(0, 3) }) } }] }));
      throw new Error("Examinateur indisponible");
    }));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await ai.generateQuestions({ category: "mix", level: "avance", count: 3, avoid: [] })).toEqual([]);
    expect(warn).toHaveBeenCalled();
  });

  it("conserve la même série pour les défis entre collègues", async () => {
    const [alice, bob] = await setup();
    const id = `custom-${randomUUID()}`;
    await alice.store.docPut("challenges", id, {
      kind: "custom", title: "Test", category: "mix", level: "avance", questions: QUESTION_BANK.slice(0, 10),
      creatorId: alice.user.id, creatorName: alice.user.displayName, code: null, createdAt: new Date().toISOString(), expiresAt: null,
    });
    expect((await arena.nextChallengeQuestion(alice, id)).question).toEqual((await arena.nextChallengeQuestion(bob, id)).question);
  });
});

describe("jokers en salle", () => {
  async function room() {
    const [alice, bob, charlie] = await setup();
    const { code } = await arena.createRoom(alice, { category: "mix", level: "intermediaire", questionCount: 3 });
    await arena.joinRoom(bob, code);
    await arena.joinRoom(charlie, code);
    const start = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(start);
    await arena.startRoom(alice, code);
    vi.mocked(Date.now).mockReturnValue(start + COUNTDOWN_MS + 100);
    return { alice, bob, charlie, code, start };
  }

  it("gèle trois secondes côté serveur, interdit le cumul puis permet de répondre", async () => {
    const { alice, bob, charlie, code, start } = await room();
    const target = (await arena.getRoomView(bob, code)).players.find((p) => p.isMe)!.key;
    await arena.roomJoker(alice, code, { index: 0, kind: "freeze", target });
    await expect(arena.answerRoom(bob, code, { index: 0, choice: 0 })).rejects.toMatchObject({ status: 409 });
    await expect(arena.roomJoker(charlie, code, { index: 0, kind: "slow", target })).rejects.toMatchObject({ status: 409 });
    vi.mocked(Date.now).mockReturnValue(start + COUNTDOWN_MS + 3_101);
    expect((await arena.answerRoom(bob, code, { index: 0, choice: 0 })).me.answered).toBe(true);
    await expect(arena.roomJoker(alice, code, { index: 0, kind: "freeze", target })).rejects.toMatchObject({ status: 409 });
  });

  it("protège avec le bouclier et ne consomme pas une attaque refusée", async () => {
    const { alice, bob, code } = await room();
    const target = (await arena.getRoomView(bob, code)).players.find((p) => p.isMe)!.key;
    await arena.roomJoker(bob, code, { index: 0, kind: "shield" });
    await expect(arena.roomJoker(alice, code, { index: 0, kind: "slow", target })).rejects.toMatchObject({ status: 409 });
    const view = await arena.getRoomView(alice, code);
    expect(view.me.jokers.slow).toBe(true);
    await expect(arena.roomJoker(alice, code, { index: 1, kind: "slow", target })).rejects.toMatchObject({ status: 409 });
  });

  it("dissipe un gel avec le bouclier et persiste les usages lors d'un rechargement", async () => {
    const { alice, bob, code } = await room();
    const target = (await arena.getRoomView(bob, code)).players.find((p) => p.isMe)!.key;
    await arena.roomJoker(alice, code, { index: 0, kind: "freeze", target });
    await arena.roomJoker(bob, code, { index: 0, kind: "shield" });
    const view = await arena.getRoomView(bob, code);
    expect(view.me).toMatchObject({ effect: null, shielded: true, jokers: { shield: false } });
    expect((await arena.answerRoom(bob, code, { index: 0, choice: 0 })).me.answered).toBe(true);
    expect((await arena.getRoomView(alice, code)).me.jokers.freeze).toBe(false);
  });

  it("ne consomme qu'un joker lors de deux attaques concurrentes", async () => {
    const { alice, bob, charlie, code } = await room();
    const players = (await arena.getRoomView(alice, code)).players.filter((p) => !p.isMe);
    const results = await Promise.allSettled(players.map((p) => arena.roomJoker(alice, code, { index: 0, kind: "freeze", target: p.key })));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const victims = await Promise.all([bob, charlie].map((ctx) => arena.getRoomView(ctx, code)));
    expect(victims.filter((v) => v.me.effect?.kind === "freeze")).toHaveLength(1);
  });

  it("réduit seulement le bonus de vitesse et rejette les attaques trop tardives ou étrangères", async () => {
    const { alice, bob, code, start } = await room();
    const target = (await arena.getRoomView(bob, code)).players.find((p) => p.isMe)!.key;
    const stranger = (await setup())[0];
    await expect(arena.roomJoker(stranger, code, { index: 0, kind: "freeze", target })).rejects.toMatchObject({ status: 403 });
    await arena.roomJoker(alice, code, { index: 0, kind: "slow", target });
    const found = (await alice.store.docFind<{ questions: typeof QUESTION_BANK }>("rooms", { code }, 1))[0];
    const view = await arena.answerRoom(bob, code, { index: 0, choice: found.data.questions[0].answer });
    expect(view.me.score).toBeGreaterThanOrEqual(500);
    expect(view.me.score).toBeLessThanOrEqual(750);
    vi.mocked(Date.now).mockReturnValue(start + COUNTDOWN_MS + QUESTION_MS - 1_000);
    await expect(arena.roomJoker(alice, code, { index: 0, kind: "freeze", target })).rejects.toMatchObject({ status: 409 });
  });
});
