import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryStore } from "@arena/db/memory";
import type { ArenaQuestion } from "@arena/domain/arena/questions";
import type { RequestContext } from "./server/context";
import { answerMillion, getMillion, millionJoker, startMillion, stopMillion } from "./arena/million";

const { source, generate } = vi.hoisted(() => ({ source: vi.fn(), generate: vi.fn() }));
vi.mock("./arena/service", () => ({ sourceQuestions: source }));
vi.mock("./ai", () => ({ getAi: () => ({ generateQuestions: generate }) }));

async function context(): Promise<RequestContext> {
  const store = new MemoryStore();
  return { store, user: await store.ensureUser(randomUUID(), { displayName: "Joueur", avatar: "🦊" }), llmMode: "mock" };
}

function questions(difficulty: number): ArenaQuestion[] {
  return Array.from({ length: 5 }, (_, i) => ({
    id: `question-${difficulty}-${i}`, category: "code", difficulty,
    question: `Question technique numéro ${difficulty}-${i} ?`,
    options: [`Correct ${difficulty}-${i}`, "Mauvaise A", "Mauvaise B", "Mauvaise C"],
    answer: 0, explanation: `Explication technique détaillée ${difficulty}-${i}.`,
  }));
}

type View = Awaited<ReturnType<typeof startMillion>>;
function choice(view: View, correct = true): number {
  const options = view.question!.options;
  return options.findIndex((o, i) => o.startsWith("Correct") === correct && !view.removed.includes(i));
}
async function advance(ctx: RequestContext, view: View, count: number): Promise<View> {
  for (let i = 0; i < count; i++) view = await answerMillion(ctx, view.id, { index: view.index, choice: choice(view) });
  return view;
}

beforeEach(() => {
  source.mockReset().mockImplementation(async (_ctx, input) => questions(["debutant", "intermediaire", "avance"].indexOf(input.level) + 1));
  generate.mockReset().mockImplementation(async (input) => questions(["debutant", "intermediaire", "avance"].indexOf(input.level) + 1));
});

describe("Le Million Tech", () => {
  it("persiste une partie de 15 questions sans exposer de correction avant validation", async () => {
    const ctx = await context();
    const view = await startMillion(ctx);
    expect(view.total).toBe(15);
    expect(view.question).not.toHaveProperty("answer");
    expect(view.question).not.toHaveProperty("explanation");
    expect(view.last).toBeNull();
    expect(await getMillion(ctx, view.id)).toEqual(view);
    expect(await startMillion(ctx)).toEqual(view);
    const next = await advance(ctx, view, 5);
    expect(next.question?.difficulty).toBe(2);
    const advanced = await advance(ctx, next, 5);
    expect(advanced.question?.difficulty).toBe(3);
  });

  it.each([[0, 0], [4, 0], [5, 1_000], [9, 1_000], [10, 32_000], [14, 32_000]])(
    "une erreur après %i bonnes réponses conserve %i points garantis", async (count, gain) => {
      const ctx = await context();
      const view = await advance(ctx, await startMillion(ctx), count);
      const ended = await answerMillion(ctx, view.id, { index: view.index, choice: choice(view, false) });
      expect(ended.status).toBe("lost");
      expect(ended.gain).toBe(gain);
      expect(ended.question).toBeNull();
      expect(ended.last).toMatchObject({ correct: false, index: count });
    },
  );

  it("l'arrêt volontaire conserve le gain courant, sans créditer de gemmes", async () => {
    const ctx = await context();
    const view = await advance(ctx, await startMillion(ctx), 7);
    const ended = await stopMillion(ctx, view.id, { index: view.index });
    expect(ended.status).toBe("stopped");
    expect(ended.gain).toBe(view.gain);
    expect(ended.gain).toBeGreaterThan(ended.guaranteed);
    expect(await stopMillion(ctx, view.id, { index: view.index })).toEqual(ended);
    expect(await ctx.store.docGet("wallets", ctx.user.id)).toBeNull();
  });

  it("remporte un million de points fictifs après 15 bonnes réponses", async () => {
    const ctx = await context();
    const view = await advance(ctx, await startMillion(ctx), 15);
    expect(view).toMatchObject({ status: "won", gain: 1_000_000, correctCount: 15, question: null });
    expect(await ctx.store.docGet("wallets", ctx.user.id)).toBeNull();
    const replay = await startMillion(ctx, { previousId: view.id });
    expect(replay.id).not.toBe(view.id);
    expect(replay.gain).toBe(0);
    await expect(answerMillion(ctx, view.id, { index: 0, choice: 0 })).rejects.toMatchObject({ status: 404 });
  });

  it("chaque joker est gratuit et utilisable une seule fois pour toute la partie", async () => {
    const ctx = await context();
    let view = await startMillion(ctx);
    const correct = choice(view);
    view = await millionJoker(ctx, view.id, { index: 0, kind: "fifty" });
    expect(view.removed).toHaveLength(2);
    expect(view.removed).not.toContain(correct);
    expect(await millionJoker(ctx, view.id, { index: 0, kind: "fifty" })).toEqual(view);
    await expect(answerMillion(ctx, view.id, { index: 0, choice: view.removed[0] })).rejects.toMatchObject({ status: 400 });
    view = await millionJoker(ctx, view.id, { index: 0, kind: "audience" });
    expect(view.audience?.label).toContain("simulé");
    expect(view.audience?.percentages.reduce((a, b) => a + b, 0)).toBe(100);
    for (const index of view.removed) expect(view.audience?.percentages[index]).toBe(0);
    view = await millionJoker(ctx, view.id, { index: 0, kind: "expert" });
    expect(view.expert?.label).toContain("virtuel");
    expect(view.removed).not.toContain(view.expert?.choice);
    expect(view.jokers).toEqual({ fifty: false, audience: false, expert: false });
    view = await advance(ctx, view, 1);
    await expect(millionJoker(ctx, view.id, { index: 1, kind: "fifty" })).rejects.toMatchObject({ status: 409 });
    expect(await getMillion(ctx, view.id)).toEqual(view);
  });

  it("le 50/50 conserve la cohérence des avis déjà utilisés", async () => {
    const ctx = await context();
    let view = await startMillion(ctx);
    view = await millionJoker(ctx, view.id, { index: 0, kind: "audience" });
    view = await millionJoker(ctx, view.id, { index: 0, kind: "expert" });
    view = await millionJoker(ctx, view.id, { index: 0, kind: "fifty" });
    expect(view.audience?.percentages.reduce((a, b) => a + b, 0)).toBe(100);
    expect(view.removed).not.toContain(view.expert?.choice);
    for (const index of view.removed) expect(view.audience?.percentages[index]).toBe(0);
    expect(await getMillion(ctx, view.id)).toEqual(view);
  });

  it("refuse l'accès et les mutations par un autre utilisateur", async () => {
    const ctx = await context();
    const stranger = await context();
    const view = await startMillion(ctx);
    await expect(getMillion(stranger, view.id)).rejects.toMatchObject({ status: 404 });
    await expect(answerMillion(stranger, view.id, { index: 0, choice: 0 })).rejects.toMatchObject({ status: 404 });
    await expect(stopMillion(stranger, view.id, { index: 0 })).rejects.toMatchObject({ status: 404 });
    await expect(millionJoker(stranger, view.id, { index: 0, kind: "fifty" })).rejects.toMatchObject({ status: 404 });
  });

  it("sérialise les doubles clics et refuse les réponses contradictoires ou périmées", async () => {
    const ctx = await context();
    const view = await startMillion(ctx);
    const input = { index: 0, choice: choice(view) };
    const [a, b] = await Promise.all([answerMillion(ctx, view.id, input), answerMillion(ctx, view.id, input)]);
    expect(a).toEqual(b);
    expect(a.correctCount).toBe(1);
    await expect(answerMillion(ctx, view.id, { index: 0, choice: choice(view, false) })).rejects.toMatchObject({ status: 409 });
    await expect(stopMillion(ctx, view.id, { index: 0 })).rejects.toMatchObject({ status: 409 });
    await expect(startMillion(ctx, { previousId: view.id })).rejects.toMatchObject({ status: 409 });
    expect((await getMillion(ctx, view.id))?.correctCount).toBe(1);
  });

  it("n'exécute pas la génération sous transaction et expose une erreur récupérable", async () => {
    const ctx = await context();
    ctx.llmMode = "litellm";
    let release!: () => void;
    const waiting = new Promise<void>((resolve) => { release = resolve; });
    generate.mockImplementation(async (input) => { await waiting; return questions(["debutant", "intermediaire", "avance"].indexOf(input.level) + 1); });
    const started = startMillion(ctx);
    await vi.waitFor(() => expect(generate).toHaveBeenCalled());
    const pending = await getMillion(ctx);
    expect(pending?.status).toBe("preparing");
    await ctx.store.atomic(async (tx) => { await tx.put("test", randomUUID(), { ok: true }); });
    await expect(startMillion(ctx)).rejects.toMatchObject({ status: 409 });
    release();
    expect((await started).status).toBe("playing");
    const failed = await context();
    failed.llmMode = "litellm";
    generate.mockRejectedValue(new Error("Service indisponible"));
    await expect(startMillion(failed)).rejects.toThrow("Service indisponible");
    expect((await getMillion(failed))?.status).toBe("error");
  });

  it("refuse un lot incomplet, dupliqué ou de mauvaise difficulté", async () => {
    const ctx = await context();
    ctx.llmMode = "litellm";
    generate.mockResolvedValue(questions(1));
    await expect(startMillion(ctx)).rejects.toMatchObject({ status: 502 });
    expect((await getMillion(ctx))?.status).toBe("error");
  });

  it("permet de réessayer après une erreur et conserve le quota IA explicite", async () => {
    const ctx = await context();
    ctx.llmMode = "litellm";
    const quota = Object.assign(new Error("Votre quota IA quotidien est atteint."), { name: "BudgetError" });
    generate.mockRejectedValueOnce(quota);
    await expect(startMillion(ctx)).rejects.toBe(quota);
    const failed = await getMillion(ctx);
    expect(failed?.status).toBe("error");
    const recovered = await startMillion(ctx, { previousId: failed!.id });
    expect(recovered.status).toBe("playing");
    expect(recovered.id).not.toBe(failed?.id);
  });

  it("transmet l'historique récent à l'IA et mémorise les nouvelles questions", async () => {
    const ctx = await context();
    ctx.llmMode = "litellm";
    await ctx.store.docPut("arena_question_history", ctx.user.id, { seen: ["Une ancienne question technique ?"] }, ctx.user.id);
    await startMillion(ctx);
    expect(generate.mock.calls[0][0].avoid).toContain("Une ancienne question technique ?");
    expect(generate.mock.calls[1][0].avoid).toContain(questions(1)[0].question);
    const history = (await ctx.store.docGet<{ seen: string[] }>("arena_question_history", ctx.user.id))!.data.seen;
    expect(history).toContain(questions(3)[4].question);
  });

  it.each(["incomplet", "doublon"] as const)("rejette un lot %s avant de rendre une question jouable", async (kind) => {
    const ctx = await context();
    ctx.llmMode = "litellm";
    const batch = questions(1);
    if (kind === "incomplet") batch.pop();
    else batch[1] = { ...batch[0], id: "autre-id" };
    generate.mockResolvedValueOnce(batch);
    await expect(startMillion(ctx)).rejects.toMatchObject({ status: 502 });
    expect(await getMillion(ctx)).toMatchObject({ status: "error", question: null });
  });
});
