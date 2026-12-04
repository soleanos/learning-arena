import { getAi } from "../ai";
import { mockGradeReview } from "../ai/mock-practice";
import {
  REVIEW_LANGUAGES,
  type ReviewCategory,
  type ReviewComment,
  type ReviewExercise,
  type ReviewInsights,
  type ReviewResult,
  type ReviewSummary,
  type ReviewView,
  type ScenarioRole,
  type ScenarioState,
  type ScenarioSummary,
  type ScenarioView,
} from "@arena/domain/practice-schemas";
import { pickHintIssue, preliminaryMatch, reviewInsights, scoreReview } from "@arena/domain/review-scoring";
import { consume } from "../economy/wallet";
import type { Level, PracticeReward } from "@arena/domain/schemas";
import type { PracticeRecord } from "@arena/db/types";
import type { RequestContext } from "./context";
import { HttpError } from "./http";
import { grantXp } from "./learning";

/* ------------------------------------------------------------------ */
/* Revue de merge request                                              */
/* ------------------------------------------------------------------ */

interface ReviewData {
  exercise: ReviewExercise;
  hintsUsed: number;
  hintedIssues: string[];
  submission: { verdict: "approve" | "request_changes" | "comment"; summary: string; comments: ReviewComment[] } | null;
  result: ReviewResult | null;
}

const MOCK_LANGUAGES = ["javascript", "python", "java"];

function toReviewView(record: PracticeRecord<ReviewData>): ReviewView {
  const { exercise, submission, result, hintsUsed } = record.data;
  const submitted = record.status === "submitted";
  return {
    id: record.id,
    status: submitted ? "submitted" : "open",
    level: record.level as Level,
    focus: (record.meta.focus as ReviewCategory | null) ?? null,
    createdAt: record.createdAt,
    hintsUsed,
    exercise: {
      title: exercise.title,
      description: exercise.description,
      context: exercise.context,
      author: exercise.author,
      sourceBranch: exercise.sourceBranch,
      targetBranch: exercise.targetBranch,
      language: exercise.language,
      files: exercise.files.map((f) => ({ path: f.path, language: f.language, startLine: f.startLine, lines: f.lines.map(({ t, c }) => ({ t, c })) })),
      issueCount: submitted ? exercise.issues.length : 0,
    },
    submission: submitted ? submission : null,
    result: submitted ? result : null,
  };
}

async function loadReview(ctx: RequestContext, id: string) {
  const record = await ctx.store.getPractice<ReviewData>(ctx.user.id, id, "review");
  if (!record) throw new HttpError(404, "Revue introuvable");
  return record;
}

export async function createReview(ctx: RequestContext, input: { language?: string | null; level: Level; focus?: ReviewCategory | null; topic?: string | null }): Promise<string> {
  const pool = ctx.llmMode === "mock" ? MOCK_LANGUAGES : [...REVIEW_LANGUAGES];
  const topic = input.topic?.trim() || null;
  // Avec un sujet libre et sans langage imposé, le modèle choisit le langage cohérent avec le sujet.
  const language = input.language?.toLowerCase() || (topic && ctx.llmMode !== "mock" ? null : pool[Math.floor(Math.random() * pool.length)]);
  const previous = await ctx.store.listPractice<ReviewData>(ctx.user.id, "review", 10);
  const generated = await getAi(ctx.llmMode).generateReview({
    language,
    level: input.level,
    focus: input.focus ?? null,
    topic,
    avoidTitles: previous.map((p) => p.data.exercise.title),
  });
  const exercise = { ...generated, language: generated.language.toLowerCase() };
  return ctx.store.createPractice(ctx.user.id, "review", {
    status: "open",
    level: input.level,
    meta: { language: exercise.language, focus: input.focus ?? null, topic },
    data: { exercise, hintsUsed: 0, hintedIssues: [], submission: null, result: null } satisfies ReviewData,
  });
}

export async function getReviewView(ctx: RequestContext, id: string): Promise<ReviewView> {
  return toReviewView(await loadReview(ctx, id));
}

export async function listReviews(ctx: RequestContext): Promise<{ reviews: ReviewSummary[]; insights: ReviewInsights }> {
  const records = await ctx.store.listPractice<ReviewData>(ctx.user.id, "review", 100);
  return {
    reviews: records.map((r) => ({
      id: r.id,
      title: r.data.exercise.title,
      language: r.data.exercise.language,
      level: r.level as Level,
      status: r.status === "submitted" ? "submitted" : "open",
      score: r.score,
      createdAt: r.createdAt,
    })),
    insights: reviewInsights(records.map((r) => ({ level: r.level as Level, result: r.status === "submitted" ? r.data.result : null }))),
  };
}

export async function reviewHint(ctx: RequestContext, id: string, comments: Pick<ReviewComment, "path" | "lineIndex" | "endLineIndex">[]) {
  const record = await loadReview(ctx, id);
  if (record.status === "submitted") throw new HttpError(409, "Cette revue est déjà soumise.");
  const issue = pickHintIssue(record.data.exercise, comments, record.data.hintedIssues);
  if (!issue) {
    return { hint: "Aucun indice supplémentaire : relisez le diff avec la checklist (sécurité, erreurs, données, performance, tests).", path: null, hintsUsed: record.data.hintsUsed, charged: false };
  }
  const free = await consume(ctx.store, ctx.user.id, "free-hint");
  const data: ReviewData = { ...record.data, hintsUsed: record.data.hintsUsed + (free ? 0 : 1), hintedIssues: [...record.data.hintedIssues, issue.id] };
  await ctx.store.updatePractice(id, { data });
  const path = record.data.exercise.files.find((f) => f.lines.some((l) => l.issues.includes(issue.id)))?.path ?? null;
  return { hint: issue.hint, path, hintsUsed: data.hintsUsed, charged: !free };
}

export async function submitReview(
  ctx: RequestContext,
  id: string,
  input: { verdict: "approve" | "request_changes" | "comment"; summary: string; comments: ReviewComment[]; elapsedSeconds: number },
): Promise<{ review: ReviewView; reward: PracticeReward }> {
  const record = await loadReview(ctx, id);
  if (record.status === "submitted") throw new HttpError(409, "Cette revue est déjà soumise.");
  const { exercise } = record.data;
  const files = new Map(exercise.files.map((f) => [f.path, f.lines.length]));
  const comments = input.comments.filter((c) => files.has(c.path) && c.lineIndex < (files.get(c.path) ?? 0));

  const preliminary = preliminaryMatch(exercise, comments);
  const grading = await getAi(ctx.llmMode)
    .gradeReview({ exercise, comments, preliminary })
    .catch((error: unknown) => {
      console.warn("[arena] évaluation IA de la revue indisponible, repli heuristique", error);
      return mockGradeReview({ exercise, comments, preliminary });
    });
  const result = scoreReview({ exercise, comments, verdict: input.verdict, grading, preliminary, hintsUsed: record.data.hintsUsed, elapsedSeconds: input.elapsedSeconds });
  const data: ReviewData = { ...record.data, submission: { verdict: input.verdict, summary: input.summary, comments }, result };
  await ctx.store.updatePractice(id, { status: "submitted", data, score: result.score, completed: true });

  const xp = Math.round(20 + result.score * 0.8);
  const reward = await grantXp(ctx, "review_completed", xp, { reviewId: id, score: result.score, language: exercise.language });
  return { review: toReviewView({ ...record, status: "submitted", data, score: result.score }), reward };
}

/* ------------------------------------------------------------------ */
/* Mises en situation                                                  */
/* ------------------------------------------------------------------ */

const MAX_QUESTIONS_PER_TURN = 3;

function toScenarioView(record: PracticeRecord<ScenarioState>): ScenarioView {
  const { setup, turns, gauges, debrief, score, competencyFinal } = record.data;
  return {
    id: record.id,
    role: record.meta.role as ScenarioRole,
    level: record.level as Level,
    status: record.status === "completed" ? "completed" : "active",
    createdAt: record.createdAt,
    title: setup.title,
    pitch: setup.pitch,
    emoji: setup.emoji,
    context: setup.context,
    objective: setup.objective,
    characters: setup.characters,
    gauges: setup.gauges.map((g) => ({ id: g.id, label: g.label, emoji: g.emoji, value: gauges[g.id] ?? g.value })),
    competencies: setup.competencies,
    totalTurns: setup.totalTurns,
    documents: setup.documents,
    turns: turns.map((t) => ({
      narrative: t.turn.narrative,
      messages: t.turn.messages,
      documents: t.turn.documents,
      question: t.turn.question,
      choices: t.turn.choices.map(({ id, label, detail }) => ({ id, label, detail })),
      coachTip: t.tipUsed ? t.turn.coachTip : null,
      questions: t.questions,
      answer: t.answer,
      evaluation: t.evaluation,
    })),
    debrief,
    score,
    competencyFinal,
  };
}

async function loadScenario(ctx: RequestContext, id: string) {
  const record = await ctx.store.getPractice<ScenarioState>(ctx.user.id, id, "scenario");
  if (!record) throw new HttpError(404, "Mise en situation introuvable");
  return record;
}

function currentTurn(record: PracticeRecord<ScenarioState>) {
  if (record.status === "completed") throw new HttpError(409, "Cette mise en situation est terminée.");
  return record.data.turns[record.data.turns.length - 1];
}

export async function createScenario(ctx: RequestContext, input: { role: ScenarioRole; level: Level; theme?: string | null }): Promise<string> {
  const setup = await getAi(ctx.llmMode).generateScenario({ role: input.role, level: input.level, theme: input.theme ?? null });
  const state: ScenarioState = {
    setup,
    turns: [{ turn: setup.firstTurn, questions: [], tipUsed: false, answer: null, evaluation: null }],
    gauges: Object.fromEntries(setup.gauges.map((g) => [g.id, g.value])),
    debrief: null,
    score: null,
    competencyFinal: null,
  };
  return ctx.store.createPractice(ctx.user.id, "scenario", { status: "active", level: input.level, meta: { role: input.role, theme: input.theme ?? null }, data: state });
}

export async function getScenarioView(ctx: RequestContext, id: string): Promise<ScenarioView> {
  return toScenarioView(await loadScenario(ctx, id));
}

export async function listScenarios(ctx: RequestContext): Promise<ScenarioSummary[]> {
  const records = await ctx.store.listPractice<ScenarioState>(ctx.user.id, "scenario", 100);
  return records.map((r) => ({
    id: r.id,
    role: r.meta.role as ScenarioRole,
    level: r.level as Level,
    title: r.data.setup.title,
    emoji: r.data.setup.emoji,
    status: r.status === "completed" ? "completed" : "active",
    score: r.score,
    createdAt: r.createdAt,
  }));
}

export async function scenarioTip(ctx: RequestContext, id: string): Promise<ScenarioView> {
  const record = await loadScenario(ctx, id);
  const turn = currentTurn(record);
  if (!turn.tipUsed && !turn.answer) {
    turn.tipUsed = true;
    await ctx.store.updatePractice(id, { data: record.data });
  }
  return toScenarioView(record);
}

export async function askCharacter(ctx: RequestContext, id: string, input: { characterId: string; question: string }): Promise<ScenarioView> {
  const record = await loadScenario(ctx, id);
  const turn = currentTurn(record);
  if (turn.answer) throw new HttpError(409, "La décision de ce tour est déjà prise.");
  if (!record.data.setup.characters.some((c) => c.id === input.characterId)) throw new HttpError(400, "Interlocuteur inconnu");
  if (turn.questions.length >= MAX_QUESTIONS_PER_TURN) throw new HttpError(429, `Vous avez déjà posé ${MAX_QUESTIONS_PER_TURN} questions pour ce tour : il est temps de décider.`);
  const answer = await getAi(ctx.llmMode).askCharacter({ state: record.data, characterId: input.characterId, question: input.question });
  turn.questions.push({ characterId: input.characterId, question: input.question, answer: answer.slice(0, 1200) });
  await ctx.store.updatePractice(id, { data: record.data });
  return toScenarioView(record);
}

export async function answerScenario(
  ctx: RequestContext,
  id: string,
  input: { choiceId?: string | null; text?: string | null },
): Promise<{ scenario: ScenarioView; reward: PracticeReward | null }> {
  const record = await loadScenario(ctx, id);
  const state = record.data;
  const turn = currentTurn(record);
  if (turn.answer) throw new HttpError(409, "La décision de ce tour est déjà prise.");
  if (input.choiceId && !turn.turn.choices.some((c) => c.id === input.choiceId)) throw new HttpError(400, "Option inconnue");

  turn.answer = { choiceId: input.choiceId ?? null, text: input.text?.trim() || null };
  const isLast = state.turns.length >= state.setup.totalTurns;
  let outcome;
  try {
    outcome = await getAi(ctx.llmMode).playScenarioTurn({ state, role: record.meta.role as ScenarioRole, level: record.level as Level, isLast });
  } catch (error) {
    turn.answer = null;
    throw error;
  }

  const evaluation = { ...outcome.evaluation, points: Math.max(0, outcome.evaluation.points - (turn.tipUsed ? 1 : 0)) };
  turn.evaluation = evaluation;
  for (const delta of evaluation.gaugeDeltas) {
    if (delta.id in state.gauges) state.gauges[delta.id] = Math.max(0, Math.min(100, Math.round(state.gauges[delta.id] + delta.delta)));
  }

  let reward: PracticeReward | null = null;
  if (isLast) {
    const evaluations = state.turns.map((t) => t.evaluation!).filter(Boolean);
    const avg = evaluations.reduce((s, e) => s + e.points, 0) / Math.max(1, evaluations.length);
    state.score = Math.max(0, Math.min(100, Math.round(avg * 10)));
    state.debrief = outcome.debrief ?? null;
    state.competencyFinal = state.setup.competencies.map((c) => {
      const scores = evaluations.flatMap((e) => e.competencyScores.filter((s) => s.id === c.id).map((s) => s.score));
      return { id: c.id, label: c.label, score: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) : state.score! };
    });
    await ctx.store.updatePractice(id, { status: "completed", data: state, score: state.score, completed: true });
    reward = await grantXp(ctx, "scenario_completed", Math.round(30 + state.score * 0.9), { scenarioId: id, score: state.score, role: record.meta.role });
    record.status = "completed";
  } else if (outcome.nextTurn) {
    state.turns.push({ turn: outcome.nextTurn, questions: [], tipUsed: false, answer: null, evaluation: null });
    await ctx.store.updatePractice(id, { data: state });
  }
  return { scenario: toScenarioView(record), reward };
}
