import { describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { MemoryStore } from "@arena/db/memory";
import { runWithRequest } from "./http/request-context";
import { ensureStepContent, getStepView } from "./server/learning";
import type { RequestContext } from "./server/context";
import { heuristicBrief, extractTopic, MockAiService } from "./ai/mock-service";
import type { StepGenerationContext } from "./ai/prompts";
import { finalizeQuiz, normalizePlan } from "./ai/service";
import { BriefSchema, CodeContentSchema, contentSchemaFor, CoursePlanSchema, QuizContentSchema, type Brief, type CoursePlan, type QuizContent } from "@arena/domain/schemas";

const brief: Brief = BriefSchema.parse({ topic: "Python", level: "debutant", isTechnical: true, codeLanguage: "python", language: "français" });
const aiState = vi.hoisted(() => ({ generateStep: vi.fn() }));
vi.mock("./ai", () => ({ getAi: () => aiState }));

function ctxFor(plan: CoursePlan, m: number, s: number, b: Brief = brief): StepGenerationContext {
  const step = plan.modules[m].steps[s];
  return {
    brief: b,
    course: { title: plan.title, description: plan.description, skills: plan.skills },
    outline: plan.modules.map((mod) => ({ title: mod.title, steps: mod.steps.map((x) => ({ title: x.title, type: x.type })) })),
    module: { title: plan.modules[m].title, description: plan.modules[m].description, position: m },
    step: { ...step, position: s, isLastOfCourse: false },
    previousSteps: [],
    lessonsDigest: "",
  };
}

describe("mode mocké", () => {
  const ai = new MockAiService();

  it("extrait un sujet lisible des demandes en langage naturel", () => {
    expect(extractTopic("Je veux apprendre : Python pour débuter")).toBe("Python pour débuter");
    expect(extractTopic("J'aimerais comprendre la photographie")).toBe("Photographie");
    expect(heuristicBrief([{ role: "user", content: "Je veux apprendre Kubernetes" }]).isTechnical).toBe(true);
    expect(heuristicBrief([{ role: "user", content: "Je veux apprendre la poterie" }]).isTechnical).toBe(false);
  });

  describe("logs de generation", () => {
    it("journalise les erreurs renvoyees a l'ecran et la regeneration sans donnees personnelles", async () => {
      const store = new MemoryStore();
      const ai = new MockAiService();
      const user = await store.ensureUser(randomUUID(), { displayName: "private@example.com", avatar: "owl" });
      const plan = await ai.planCourse(brief);
      const courseId = await store.createCourse(user.id, brief, plan);
      const [step] = await store.getCourseSteps(user.id, courseId);
      const ctx: RequestContext = { user, store, llmMode: "mock" };
      const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
      aiState.generateStep.mockRejectedValueOnce(new Error("private-generation-error"));
      const { result } = await runWithRequest(new Request("http://localhost/test"), () => getStepView(ctx, step.id), logger);
      expect(result.contentError).toBe("private-generation-error");
      expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({
        stepId: step.id, courseId, stepType: "lesson", llmMode: "mock", durationMs: expect.any(Number), errorType: "Error",
      }), "arena.step_generation.failed");
      aiState.generateStep.mockImplementationOnce((genCtx: StepGenerationContext) => ai.generateStep(genCtx));
      const { result: ready } = await runWithRequest(new Request("http://localhost/test"), () => ensureStepContent(ctx, step), logger);
      expect(ready.contentStatus).toBe("ready");
      expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({ stepId: step.id }), "arena.step_generation.completed");
      const logCount = logger.info.mock.calls.length;
      await runWithRequest(new Request("http://localhost/test"), () => ensureStepContent(ctx, ready), logger);
      expect(logger.info.mock.calls.length).toBe(logCount);
      const logs = JSON.stringify([logger.info.mock.calls, logger.error.mock.calls]);
      expect(logs).not.toContain("private-generation-error");
      expect(logs).not.toContain(user.displayName);
      vi.clearAllMocks();
    });
  });

  it.each([true, false])("produit un plan et des contenus conformes aux schémas (technique=%s)", async (isTechnical) => {
    const b = { ...brief, isTechnical, codeLanguage: isTechnical ? "javascript" : null };
    const plan = await ai.planCourse(b);
    expect(CoursePlanSchema.safeParse(plan).success).toBe(true);
    const types = plan.modules.flatMap((m) => m.steps.map((s) => s.type));
    expect(types.includes("code")).toBe(isTechnical);
    for (let m = 0; m < plan.modules.length; m++) {
      for (let s = 0; s < plan.modules[m].steps.length; s++) {
        const content = await ai.generateStep(ctxFor(plan, m, s, b));
        const result = contentSchemaFor(plan.modules[m].steps[s].type).safeParse(content);
        expect(result.success, JSON.stringify(result.error?.issues)).toBe(true);
      }
    }
  }, 30_000);
});

describe("normalizePlan", () => {
  it("impose leçon d'ouverture, quiz de fin de module et boss final unique", () => {
    const raw: CoursePlan = CoursePlanSchema.parse({
      title: "Titre",
      modules: [
        { title: "Module A", steps: [{ type: "game", title: "Jeu", summary: "jeu de test" }, { type: "boss", title: "Boss", summary: "boss trop tôt" }] },
        { title: "Module B", steps: [{ type: "lesson", title: "Leçon", summary: "leçon de test" }, { type: "code", title: "Code", summary: "code de test" }] },
      ],
    });
    const plan = normalizePlan(raw, { ...brief, isTechnical: false });
    expect(plan.modules[0].steps.map((s) => s.type)).toEqual(["lesson", "game", "quiz"]);
    expect(plan.modules[0].steps[1].gameKind).not.toBeNull();
    expect(plan.modules[1].steps.map((s) => s.type)).toEqual(["lesson", "boss"]);
  });

  it("limite les exercices dans l'éditeur selon le format choisi et convertit les autres en chasse à l'erreur", () => {
    const raw: CoursePlan = CoursePlanSchema.parse({
      title: "Titre",
      modules: [
        { title: "Module A", steps: [{ type: "lesson", title: "Leçon", summary: "leçon de test" }, { type: "code", title: "Code A", summary: "code de test a" }, { type: "quiz", title: "Quiz", summary: "quiz de test" }] },
        { title: "Module B", steps: [{ type: "lesson", title: "Leçon", summary: "leçon de test" }, { type: "code", title: "Code B", summary: "code de test b" }, { type: "boss", title: "Boss", summary: "boss de test" }] },
      ],
    });
    const codeTitles = (b: Brief) => normalizePlan(raw, b).modules.flatMap((m) => m.steps).filter((s) => s.type === "code").map((s) => s.title);
    expect(codeTitles(brief)).toEqual(["Code A", "Code B"]);
    expect(codeTitles({ ...brief, codeExercises: "single" })).toEqual(["Code B"]);
    expect(codeTitles({ ...brief, codeExercises: "none" })).toEqual([]);
    const phone = normalizePlan(raw, { ...brief, codeExercises: "none" }).modules.flatMap((m) => m.steps);
    expect(phone.filter((s) => s.title.startsWith("Code"))).toEqual([
      expect.objectContaining({ type: "game", gameKind: "spotbug" }),
      expect.objectContaining({ type: "game", gameKind: "spotbug" }),
    ]);
  });
});

describe("exercices de code", () => {
  const exercise = {
    language: "javascript",
    mission: "Completez la fonction qui calcule le double d'un nombre.",
    objectives: ["Renvoyer le double"],
    files: [{ name: "double.js", content: "function double(n) { /* TODO */ }\nmodule.exports = { double };", readOnly: false }],
    tests: null,
    hints: ["Multipliez le nombre par deux."],
    solution: [{ name: "double.js", content: "function double(n) { return n * 2; }\nmodule.exports = { double };", readOnly: false }],
    expectedOutput: null,
  };

  it("refuse un exercice dont tous les fichiers sont verrouilles", () => {
    const result = CodeContentSchema.safeParse({ ...exercise, files: exercise.files.map((file) => ({ ...file, readOnly: true })) });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual(["files"]);
  });

  it("refuse un exercice dont les fichiers modifiables contiennent deja la solution", () => {
    expect(CodeContentSchema.safeParse({ ...exercise, files: exercise.solution }).success).toBe(false);
  });

  it("autorise les fichiers de support identiques et verrouilles mais exige une solution pour le fichier de travail", () => {
    const support = { name: "config.json", content: '{"factor":2}', readOnly: true };
    expect(CodeContentSchema.safeParse({ ...exercise, files: [support, ...exercise.files], solution: [support, ...exercise.solution] }).success).toBe(true);
    expect(CodeContentSchema.safeParse({ ...exercise, solution: [support] }).success).toBe(false);
  });
});

describe("finalizeQuiz", () => {
  it("mélange les options sans altérer les bonnes réponses", () => {
    const quiz: QuizContent = QuizContentSchema.parse({
      intro: "Quiz de test",
      questions: [
        { id: "x", kind: "single", question: "Combien font 2 + 2 ?", options: [{ text: "4", correct: true, rationale: "addition" }, { text: "5", correct: false, rationale: "non" }, { text: "3", correct: false, rationale: "non" }], explanation: "2 + 2 = 4, simple." },
        { id: "y", kind: "truefalse", question: "Le ciel est souvent bleu.", options: [{ text: "Vrai", correct: true, rationale: "oui" }, { text: "Faux", correct: false, rationale: "non" }], explanation: "Diffusion de Rayleigh." },
        { id: "z", kind: "multiple", question: "Nombres pairs ? (plusieurs)", options: [{ text: "2", correct: true, rationale: "pair" }, { text: "4", correct: true, rationale: "pair" }, { text: "7", correct: false, rationale: "impair" }], explanation: "2 et 4 sont pairs." },
      ],
    });
    let seed = 0.9;
    const final = finalizeQuiz(quiz, () => (seed = (seed * 7.3) % 1));
    expect(final.questions.map((q) => q.id)).toEqual(["q1", "q2", "q3"]);
    expect(final.questions[0].options.find((o) => o.correct)?.text).toBe("4");
    expect(final.questions[1].options.map((o) => o.text)).toEqual(["Vrai", "Faux"]);
    expect(final.questions[2].options.filter((o) => o.correct).map((o) => o.text).sort()).toEqual(["2", "4"]);
  });

  it("rejette les questions mal formées", () => {
    const bad = QuizContentSchema.safeParse({
      intro: "Quiz",
      questions: [{ id: "a", kind: "single", question: "Question ambiguë ?", options: [{ text: "A", correct: true, rationale: "a" }, { text: "B", correct: true, rationale: "b" }, { text: "C", correct: false, rationale: "c" }], explanation: "Explication." }],
    });
    expect(bad.success).toBe(false);
  });
});
