import { afterEach, describe, expect, it, vi } from "vitest";
import { mockGradeReview, mockPlayTurn, mockReview, mockScenario } from "./ai/mock-practice";
import { pickHintIssue, preliminaryMatch, scoreReview } from "@arena/domain/review-scoring";
import { ReviewExerciseSchema, type ReviewComment, type ScenarioState } from "@arena/domain/practice-schemas";
import { LiteLlmAiService } from "./ai/litellm-service";
import { getConfig } from "./config";

describe("dojo de revue de code", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const exercise = mockReview("javascript");
  const comments: ReviewComment[] = exercise.issues.map((issue) => {
    const file = exercise.files.find((f) => f.lines.some((line) => line.issues.includes(issue.id)))!;
    const lineIndex = file.lines.findIndex((line) => line.issues.includes(issue.id));
    return {
      path: file.path,
      lineIndex,
      category: issue.category,
      severity: issue.severity,
      text: `${issue.explanation} Une correction est proposée pour éviter le risque en production.`,
    };
  });

  it("masque les pièges dans un exercice et les attache à des lignes du diff", () => {
    expect(exercise.issues.length).toBeGreaterThanOrEqual(4);
    expect(exercise.files.some((f) => f.lines.some((line) => line.issues.length > 0))).toBe(true);
    expect(exercise.expectedVerdict).toBe("request_changes");
  });

  it("conserve une ligne de 400 caracteres et son indentation sans modifier le code", () => {
    const generated = structuredClone(exercise);
    const code = `  const value = "${"x".repeat(381)}";`;
    expect(code).toHaveLength(400);
    generated.files[0].lines[0].c = code;
    expect(ReviewExerciseSchema.parse(generated).files[0].lines[0].c).toBe(code);
  });

  it.each([
    `  const value = "${"x".repeat(382)}";`,
    "function calculate() {\n  return 42;\n}",
    "function calculate() {\r\n  return 42;\r\n}",
  ])("rejette le code qui aurait ete coupe ou mal numerote (%#)", (code) => {
    const generated = structuredClone(exercise);
    generated.files[0].lines[0].c = code;
    const result = ReviewExerciseSchema.safeParse(generated);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0].path).toEqual(["files", 0, "lines", 0, "c"]);
  });

  it("rejette une correction trop longue au lieu de couper son bloc de code", () => {
    const generated = structuredClone(exercise);
    generated.issues[0].fix = `\`\`\`js\nconst value = "${"x".repeat(2500)}";\n\`\`\``;
    expect(ReviewExerciseSchema.safeParse(generated).success).toBe(false);
  });

  it("fait regenerer les lignes invalides par le LLM puis conserve la fonction complete", async () => {
    const invalid = structuredClone(exercise);
    invalid.files[0].lines[0].c = `function calculate() {\n  return "${"x".repeat(401)}";\n}`;
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(invalid) }, finish_reason: "stop" }] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(exercise) }, finish_reason: "stop" }] })));
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const ai = new LiteLlmAiService(getConfig({
      LLM_MODE: "openai", LLM_MODEL: "test-model", LLM_OPENAI_BASE_URL: "http://localhost", LLM_OPENAI_API_KEY: "",
    }));

    expect(await ai.generateReview({ language: "javascript", level: "intermediaire", focus: null, topic: null, avoidTitles: [] })).toEqual(exercise);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const retry = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(retry.messages.at(-1).content).toContain("files.0.lines.0.c");
    expect(retry.messages.at(-1).content).toContain("plusieurs entrées lines");
  });

  it("impose le sujet libre de la MR comme contrainte et laisse le modèle choisir le langage adapté", async () => {
    const topic = "Spring Boot : mise en place d'une architecture hexagonale";
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify(exercise) }, finish_reason: "stop" }],
    })));
    vi.stubGlobal("fetch", fetchMock);
    const ai = new LiteLlmAiService(getConfig({
      LLM_MODE: "openai", LLM_MODEL: "test-model", LLM_OPENAI_BASE_URL: "http://localhost", LLM_OPENAI_API_KEY: "",
    }));
    await ai.generateReview({ language: null, level: "intermediaire", focus: null, topic, avoidTitles: ["feat: ancienne MR"] });
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(JSON.parse(body.messages[1].content)).toMatchObject({ topic, language: "au choix selon le sujet" });
    expect(body.messages[0].content).toContain("CONTRAINTE OBLIGATOIRE");
    expect(body.messages[0].content).toContain("java, csharp");
    expect(body.messages[0].content).toContain("Angle et code différents");
    expect(body.messages[0].content).not.toContain(topic);
    expect(body.temperature).toBe(0.5);
  });

  it("rapproche les commentaires à la bonne ligne sans révéler les réponses", () => {
    const matches = preliminaryMatch(exercise, comments);
    expect(matches).toEqual(exercise.issues.map((issue) => issue.id));
  });

  it("donne un indice sur le problème non repéré le plus grave", () => {
    const issue = exercise.issues.find((i) => i.severity === "blocker")!;
    const hint = pickHintIssue(exercise, [], []);
    expect(hint?.id).toBe(issue.id);
    expect(pickHintIssue(exercise, [], [issue.id])?.id).not.toBe(issue.id);
  });

  it("attribue 100 points à une revue complète, précise et au bon verdict", () => {
    const preliminary = preliminaryMatch(exercise, comments);
    const grading = mockGradeReview({ exercise, comments, preliminary });
    const result = scoreReview({ exercise, comments, verdict: "request_changes", grading, preliminary, hintsUsed: 0, elapsedSeconds: 120 });
    expect(result.score).toBe(100);
    expect(result.detected).toBe(exercise.issues.length);
    expect(result.blockersFound).toBe(result.blockersTotal);
    expect(result.verdictCorrect).toBe(true);
  });

  it("pénalise les indices et un verdict dangereux", () => {
    const result = scoreReview({
      exercise,
      comments: [],
      verdict: "approve",
      grading: { matched: [], unmatched: [], overall: "À revoir.", strengths: [], improvements: [] },
      preliminary: [],
      hintsUsed: 2,
      elapsedSeconds: 300,
    });
    expect(result.score).toBeLessThan(10);
    expect(result.verdictCorrect).toBe(false);
    expect(result.blockersFound).toBe(0);
  });
});

describe("mises en situation", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("transmet le theme technique exact a la generation IA comme contrainte et limite la creativite", async () => {
    const theme = "Incident de production : affinite de session derriere un load balancer";
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({
      choices: [{ message: { content: JSON.stringify(mockScenario("lead-dev")) } }],
    })));
    vi.stubGlobal("fetch", fetchMock);
    const ai = new LiteLlmAiService(getConfig({
      LLM_MODE: "openai", LLM_MODEL: "test-model", LLM_OPENAI_BASE_URL: "http://localhost", LLM_OPENAI_API_KEY: "",
    }));
    await ai.generateScenario({ role: "lead-dev", level: "intermediaire", theme });
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(JSON.parse(body.messages[1].content)).toMatchObject({ theme, role: "Lead développeur·se" });
    expect(body.messages[0].content).toContain("CONTRAINTE OBLIGATOIRE");
    expect(body.messages[0].content).not.toContain(theme);
    expect(body.temperature).toBe(0.3);
  });

  it.each(["dev", "lead-dev", "ba"] as const)("propose un scénario structuré pour le rôle %s", (role) => {
    const setup = mockScenario(role);
    expect(setup.characters.length).toBeGreaterThanOrEqual(2);
    expect(setup.gauges.length).toBeGreaterThanOrEqual(3);
    expect(setup.competencies.length).toBeGreaterThanOrEqual(3);
    expect(setup.firstTurn.choices.length).toBeGreaterThanOrEqual(3);
    expect(setup.firstTurn.messages.every((m) => setup.characters.some((c) => c.id === m.characterId))).toBe(true);
  });

  it("évalue un tour, fait évoluer la situation et produit un bilan final", () => {
    const setup = mockScenario("dev");
    const state: ScenarioState = {
      setup,
      turns: [{ turn: setup.firstTurn, questions: [], tipUsed: false, answer: { choiceId: "a", text: null }, evaluation: null }],
      gauges: Object.fromEntries(setup.gauges.map((g) => [g.id, g.value])),
      debrief: null,
      score: null,
      competencyFinal: null,
    };
    const first = mockPlayTurn(state, false);
    expect(first.evaluation.quality).toBe("excellent");
    expect(first.nextTurn?.narrative).toBeTruthy();
    expect(first.debrief).toBeNull();

    state.turns[0].evaluation = first.evaluation;
    state.turns.push({ turn: first.nextTurn!, questions: [], tipUsed: false, answer: { choiceId: "a", text: null }, evaluation: null });
    const last = mockPlayTurn(state, true);
    expect(last.nextTurn).toBeNull();
    expect(last.debrief?.keyLessons.length).toBeGreaterThanOrEqual(3);
  });
});
