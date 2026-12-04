import { z } from "zod";
import type { AppConfig } from "../config";
import {
  BriefSchema,
  CodeContentSchema,
  CodeReviewSchema,
  CoursePlanSchema,
  FlashcardsContentSchema,
  GameContentSchema,
  LessonContentSchema,
  QuizContentSchema,
  SimulatedRunSchema,
  type Brief,
  type ChatMessage,
  type CodeContent,
  type QuizContent,
} from "@arena/domain/schemas";
import { LlmClient } from "./llm-client";
import type { LlmTask } from "./model-routing";
import {
  briefExtractionMessages,
  codeReviewMessages,
  onboardingSystemPrompt,
  plannerMessages,
  quizVerifierMessages,
  simulateRunMessages,
  stepMessages,
  tutorSystemPrompt,
  type StepGenerationContext,
} from "./prompts";
import { finalizeQuiz, normalizePlan, sameIndexSet, type AiService, type CodeReviewInput, type ReviewGenerationInput } from "./service";
import { ReviewExerciseSchema, ReviewGradingSchema, ScenarioSetupSchema, TurnOutcomeSchema, type ReviewCategory, type ReviewComment, type ReviewExercise, type ScenarioRole, type ScenarioState } from "@arena/domain/practice-schemas";
import type { Level } from "@arena/domain/schemas";
import { reviewGenerationMessages, reviewGradingMessages, scenarioAskMessages, scenarioSetupMessages, scenarioTurnMessages } from "./practice-prompts";
import { QUESTION_CATEGORIES, type ArenaQuestion, type QuestionCategory } from "@arena/domain/arena/questions";
import { arenaQuestionMessages, arenaVerifierMessages, ArenaVerifierSchema, GeneratedQuestionsSchema } from "./arena-prompts";

const VerifierSchema = z.object({
  answers: z.array(
    z.object({
      id: z.string(),
      correct: z.array(z.number().int().min(0)),
      issue: z.string().nullish(),
    }),
  ),
});

export class LiteLlmAiService implements AiService {
  readonly mode = "litellm" as const;
  private readonly client: LlmClient;

  constructor(
    private readonly config: AppConfig,
    onUsage?: (usage: { promptTokens: number; completionTokens: number; model: string }) => void,
  ) {
    this.client = new LlmClient({
      baseUrl: config.litellm.baseUrl,
      apiKey: config.litellm.apiKey,
      timeoutMs: config.litellm.timeoutMs,
      jsonMode: config.litellm.jsonMode,
      maxTokens: config.litellm.maxTokens,
      onUsage,
    });
  }

  /** Modèle et étiquette de log d'une tâche, selon la répartition gros/léger configurée. */
  private route(task: LlmTask) {
    const { model, fastModel, reasoningEffort, fastReasoningEffort, taskTiers } = this.config.litellm;
    const light = taskTiers[task] === "light";
    return { model: light ? fastModel : model, reasoningEffort: light ? fastReasoningEffort : reasoningEffort, task };
  }

  async *onboardingStream(messages: ChatMessage[], signal?: AbortSignal, persona?: string) {
    yield* this.client.stream([{ role: "system", content: onboardingSystemPrompt(persona) }, ...messages], {
      ...this.route("onboardingChat"),
      temperature: 0.8,
      maxTokens: 700,
      signal,
    });
  }

  async extractBrief(messages: ChatMessage[]): Promise<Brief> {
    return this.client.completeJson(BriefSchema, briefExtractionMessages(messages), { ...this.route("briefExtraction"), temperature: 0.2 });
  }

  async planCourse(brief: Brief) {
    const plan = await this.client.completeJson(CoursePlanSchema, plannerMessages(brief), {
      ...this.route("coursePlan"),
      temperature: 0.7,
      maxTokens: 6000,
    });
    return normalizePlan(plan, brief);
  }

  async generateStep(ctx: StepGenerationContext): Promise<unknown> {
    const messages = stepMessages(ctx);
    const opts = { ...this.route("stepGeneration"), temperature: 0.7, maxTokens: 8000 };
    switch (ctx.step.type) {
      case "lesson":
        return this.client.completeJson(LessonContentSchema, messages, opts);
      case "quiz":
      case "boss":
        return this.generateVerifiedQuiz(ctx, messages);
      case "code":
        return normalizeCode(await this.client.completeJson(CodeContentSchema, messages, { ...opts, temperature: 0.5 }));
      case "game":
        return this.client.completeJson(GameContentSchema, messages, opts);
      case "flashcards":
        return this.client.completeJson(FlashcardsContentSchema, messages, opts);
    }
  }

  /**
   * Génère le quiz puis le fait résoudre à l'aveugle par un second appel « examinateur ».
   * Les questions sur lesquelles l'examinateur diverge ou signale une ambiguïté sont écartées.
   */
  private async generateVerifiedQuiz(ctx: StepGenerationContext, messages: ReturnType<typeof stepMessages>): Promise<QuizContent> {
    const opts = { ...this.route("stepGeneration"), temperature: 0.6, maxTokens: 8000 };
    if (!this.config.features.quizVerification) {
      return finalizeQuiz(await this.client.completeJson(QuizContentSchema, messages, opts));
    }
    let best: QuizContent | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const quiz = await this.client.completeJson(QuizContentSchema, messages, opts);
      const flagged = await this.verifyQuiz(quiz, ctx.brief.language).catch((error: unknown) => {
        console.warn("[arena] vérification du quiz indisponible", error);
        return null;
      });
      if (flagged === null) return finalizeQuiz(quiz);
      const kept = { ...quiz, questions: quiz.questions.filter((q) => !flagged.has(q.id)) };
      const minimum = Math.max(4, Math.ceil(quiz.questions.length * 0.7));
      if (kept.questions.length >= minimum) return finalizeQuiz(kept);
      if (kept.questions.length >= 3 && (!best || kept.questions.length > best.questions.length)) best = kept;
      console.warn(`[arena] quiz « ${ctx.step.title} » : ${flagged.size} question(s) rejetée(s), nouvelle tentative`);
    }
    if (best) return finalizeQuiz(best);
    throw new Error("Impossible de produire un quiz suffisamment fiable, réessaie la génération.");
  }

  private async verifyQuiz(quiz: QuizContent, language: string): Promise<Set<string>> {
    const payload = quiz.questions.map((q) => ({ id: q.id, kind: q.kind, question: q.question, code: q.code, options: q.options.map((o) => o.text) }));
    const verdict = await this.client.completeJson(VerifierSchema, quizVerifierMessages(payload, language), { ...this.route("quizVerification"), temperature: 0 });
    const flagged = new Set<string>();
    for (const q of quiz.questions) {
      const answer = verdict.answers.find((a) => a.id === q.id);
      if (!answer) continue;
      const expected = q.options.flatMap((o, i) => (o.correct ? [i] : []));
      if (answer.issue || !sameIndexSet(expected, answer.correct)) flagged.add(q.id);
    }
    return flagged;
  }

  async reviewCode(input: CodeReviewInput) {
    return this.client.completeJson(CodeReviewSchema, codeReviewMessages(input), { ...this.route("codeReview"), temperature: 0.3, maxTokens: 3000 });
  }

  async simulateRun(input: { language: string; files: { name: string; content: string }[]; mission: string }) {
    return this.client.completeJson(SimulatedRunSchema, simulateRunMessages(input), { ...this.route("codeSimulation"), temperature: 0, maxTokens: 2000 });
  }

  async *tutorStream(input: { messages: ChatMessage[]; context: string; language: string; persona?: string }, signal?: AbortSignal) {
    yield* this.client.stream([{ role: "system", content: tutorSystemPrompt(input.context, input.language, input.persona) }, ...input.messages], {
      ...this.route("tutorChat"),
      temperature: 0.7,
      maxTokens: 900,
      signal,
    });
  }

  async generateReview(input: ReviewGenerationInput) {
    return this.client.completeJson(ReviewExerciseSchema, reviewGenerationMessages(input), { ...this.route("reviewGeneration"), temperature: input.topic ? 0.5 : 0.8, maxTokens: 9000 });
  }

  async gradeReview(input: { exercise: ReviewExercise; comments: ReviewComment[]; preliminary: (string | null)[] }) {
    return this.client.completeJson(ReviewGradingSchema, reviewGradingMessages(input), { ...this.route("reviewGrading"), temperature: 0.2, maxTokens: 4000 });
  }

  async generateScenario(input: { role: ScenarioRole; level: Level; theme: string | null }) {
    return this.client.completeJson(ScenarioSetupSchema, scenarioSetupMessages(input), { ...this.route("scenarioSetup"), temperature: input.theme ? 0.3 : 0.9, maxTokens: 7000 });
  }

  async playScenarioTurn(input: { state: ScenarioState; role: ScenarioRole; level: Level; isLast: boolean }) {
    const outcome = await this.client.completeJson(TurnOutcomeSchema, scenarioTurnMessages(input), { ...this.route("scenarioTurn"), temperature: 0.7, maxTokens: 6000 });
    if (!input.isLast && !outcome.nextTurn) throw new Error("Le tour suivant n'a pas pu être généré, réessayez.");
    if (input.isLast && !outcome.debrief) throw new Error("Le bilan n'a pas pu être généré, réessayez.");
    return outcome;
  }

  async askCharacter(input: { state: ScenarioState; characterId: string; question: string }) {
    return (await this.client.complete(scenarioAskMessages(input), { ...this.route("characterChat"), temperature: 0.8, maxTokens: 400 })).trim();
  }

  /** Questions d'arène générées puis résolues à l'aveugle par un examinateur : seules les questions concordantes sont gardées. */
  async generateQuestions(input: { category: QuestionCategory | "mix"; count: number; level: Level; avoid: string[] }): Promise<ArenaQuestion[]> {
    const generated = await this.client.completeJson(GeneratedQuestionsSchema, arenaQuestionMessages(input), { ...this.route("arenaQuestions"), temperature: 0.8, maxTokens: 6000 });
    const category = (q: { category?: string }): QuestionCategory =>
      input.category !== "mix" ? input.category : (QUESTION_CATEGORIES as readonly string[]).includes(q.category ?? "") ? (q.category as QuestionCategory) : "code";
    const questions: ArenaQuestion[] = generated.questions.map((q, i) => ({ ...q, id: `gen-${Date.now().toString(36)}-${i}`, category: category(q as { category?: string }) }));
    if (!this.config.features.quizVerification) return questions;
    const verdict = await this.client
      .completeJson(ArenaVerifierSchema, arenaVerifierMessages(questions.map((q) => ({ id: q.id, question: q.question, options: q.options }))), { ...this.route("arenaVerification"), temperature: 0 })
      .catch((error: unknown) => {
        console.warn("[arena] vérification des questions d'arène indisponible, questions écartées", error instanceof Error ? error.message : error);
        return null;
      });
    if (!verdict) return [];
    return questions.filter((q) => {
      const a = verdict.answers.find((x) => x.id === q.id);
      return a && !a.issue && a.answer === q.answer;
    });
  }
}

/** Aligne les fichiers de solution sur les fichiers de départ et force la cohérence du langage. */
export function normalizeCode(code: CodeContent): CodeContent {
  const language = code.language.toLowerCase();
  const runnable = language === "javascript" || language === "typescript";
  return {
    ...code,
    language,
    tests: runnable ? code.tests : null,
    files: code.files.map((f) => ({ ...f, readOnly: f.readOnly ?? false })),
  };
}
