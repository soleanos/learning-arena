import {
  GAME_KINDS,
  type Brief,
  type ChatMessage,
  type CodeContent,
  type CodeReview,
  type CoursePlan,
  type PlanStep,
  type QuizContent,
  type SimulatedRun,
  type TestResult,
} from "@arena/domain/schemas";
import type { StepGenerationContext } from "./prompts";
import type {
  ReviewCategory,
  ReviewComment,
  ReviewExercise,
  ReviewGrading,
  ScenarioRole,
  ScenarioSetup,
  ScenarioState,
  TurnOutcome,
} from "@arena/domain/practice-schemas";
import type { Level } from "@arena/domain/schemas";
import type { ArenaQuestion, QuestionCategory } from "@arena/domain/arena/questions";

export interface CodeReviewInput {
  exercise: CodeContent;
  files: { name: string; content: string }[];
  testResults?: TestResult[];
  language: string;
}

export interface ReviewGenerationInput {
  /** null : langage choisi par le modèle selon le sujet. */
  language: string | null;
  level: Level;
  focus: ReviewCategory | null;
  /** Sujet libre imposé par l'apprenant·e, null = sujet au choix du modèle. */
  topic: string | null;
  avoidTitles: string[];
}

export interface AiService {
  readonly mode: "litellm" | "mock";
  onboardingStream(messages: ChatMessage[], signal?: AbortSignal, persona?: string): AsyncGenerator<string>;
  extractBrief(messages: ChatMessage[]): Promise<Brief>;
  planCourse(brief: Brief): Promise<CoursePlan>;
  generateStep(ctx: StepGenerationContext): Promise<unknown>;
  reviewCode(input: CodeReviewInput): Promise<CodeReview>;
  simulateRun(input: { language: string; files: { name: string; content: string }[]; mission: string }): Promise<SimulatedRun>;
  tutorStream(input: { messages: ChatMessage[]; context: string; language: string; persona?: string }, signal?: AbortSignal): AsyncGenerator<string>;
  generateReview(input: ReviewGenerationInput): Promise<ReviewExercise>;
  gradeReview(input: { exercise: ReviewExercise; comments: ReviewComment[]; preliminary: (string | null)[] }): Promise<ReviewGrading>;
  generateScenario(input: { role: ScenarioRole; level: Level; theme: string | null }): Promise<ScenarioSetup>;
  playScenarioTurn(input: { state: ScenarioState; role: ScenarioRole; level: Level; isLast: boolean }): Promise<TurnOutcome>;
  askCharacter(input: { state: ScenarioState; characterId: string; question: string }): Promise<string>;
  generateQuestions(input: { category: QuestionCategory | "mix"; count: number; level: Level; avoid: string[] }): Promise<ArenaQuestion[]>;
}

/** Garantit la structure pédagogique attendue, quel que soit le plan renvoyé par le modèle. */
export function normalizePlan(plan: CoursePlan, brief: Brief): CoursePlan {
  let gameIndex = 0;
  const lastModule = plan.modules.length - 1;
  // Formats téléphone : au plus un exercice dans l'éditeur (le dernier du parcours), voire aucun ; les autres deviennent des chasses à l'erreur, jouables au doigt.
  const codeSteps = plan.modules.flatMap((m, mi) => m.steps.map((s, si) => ({ mi, si, type: s.type }))).filter((s) => s.type === "code");
  const limitCode = brief.isTechnical && brief.codeExercises !== "editor";
  const keptCode = brief.codeExercises === "single" ? codeSteps.at(-1) : undefined;
  const modules = plan.modules.map((m, mi) => {
    const isLast = mi === lastModule;
    let steps: PlanStep[] = m.steps
      .map((s, si): PlanStep => (limitCode && s.type === "code" && (mi !== keptCode?.mi || si !== keptCode?.si) ? { ...s, type: "game", gameKind: "spotbug" } : s))
      .filter((s) => brief.isTechnical || s.type !== "code")
      .map((s): PlanStep => ({ ...s, type: s.type === "boss" && !isLast ? "quiz" : s.type }));

    if (steps[0]?.type !== "lesson") {
      steps.unshift({ type: "lesson", title: `Bienvenue dans « ${m.title} »`, summary: m.description || m.title, gameKind: null });
    }
    steps = steps.map((s): PlanStep =>
      s.type === "game" ? { ...s, gameKind: s.gameKind ?? GAME_KINDS[gameIndex++ % GAME_KINDS.length] } : { ...s, gameKind: null },
    );

    const endType = isLast ? "boss" : "quiz";
    const last = steps[steps.length - 1];
    if (last.type === "quiz" || last.type === "boss") {
      steps[steps.length - 1] = { ...last, type: endType };
      // Un seul boss, en toute fin de parcours.
      steps = steps.map((s, i): PlanStep => (s.type === "boss" && i !== steps.length - 1 ? { ...s, type: "quiz" } : s));
    } else {
      steps = steps.slice(0, 9);
      steps.push({
        type: endType,
        title: isLast ? "Le boss final 🐉" : `Quiz : ${m.title}`,
        summary: `Évaluation des notions du module : ${steps.map((s) => s.title).join(", ")}`,
        gameKind: null,
      });
    }
    return { ...m, steps: steps.slice(-10) };
  });
  return { ...plan, modules };
}

function shuffle<T>(items: T[], random = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Identifiants uniques, options mélangées (la bonne réponse ne doit pas être prévisible), Vrai/Faux dans l'ordre. */
export function finalizeQuiz(quiz: QuizContent, random = Math.random): QuizContent {
  return {
    ...quiz,
    questions: quiz.questions.map((q, i) => {
      const options = q.kind === "truefalse" ? q.options : shuffle(q.options, random);
      return { ...q, id: `q${i + 1}`, options };
    }),
  };
}

export function sameIndexSet(a: number[], b: number[]): boolean {
  const sa = new Set(a);
  const sb = new Set(b);
  return sa.size === sb.size && [...sa].every((x) => sb.has(x));
}
