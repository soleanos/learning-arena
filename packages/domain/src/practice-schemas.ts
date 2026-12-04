import { z } from "zod";
import { LevelSchema, type Level } from "./schemas";

/* ------------------------------------------------------------------ */
/* Dojo de revue de code                                               */
/* ------------------------------------------------------------------ */

export const REVIEW_CATEGORIES = ["bug", "security", "performance", "error-handling", "concurrency", "tests", "design", "readability", "data", "api"] as const;
export const ReviewCategorySchema = z.enum(REVIEW_CATEGORIES);
export type ReviewCategory = z.infer<typeof ReviewCategorySchema>;

export const REVIEW_SEVERITIES = ["blocker", "major", "minor"] as const;
export const ReviewSeveritySchema = z.enum(REVIEW_SEVERITIES);
export type ReviewSeverity = z.infer<typeof ReviewSeveritySchema>;

export const REVIEW_LANGUAGES = ["javascript", "typescript", "python", "java", "csharp", "go", "sql", "kotlin", "php"] as const;

// Les textes descriptifs trop longs sont tronqués, jamais le code.
const clipped = (min: number, max: number) =>
  z.string().transform((s) => s.trim().slice(0, max)).pipe(z.string().min(min));

const ReviewLineSchema = z.object({
  t: z.enum(["ctx", "add", "del"]).catch("ctx"),
  c: z.string().max(400, "Une ligne de code ne doit pas dépasser 400 caractères : répartissez le code sur plusieurs entrées lines sans rien omettre.")
    .refine((s) => !/[\r\n]/.test(s), "Le champ c doit contenir une seule ligne physique : répartissez le code sur plusieurs entrées lines en conservant l'indentation."),
  issues: z.array(z.string().max(20)).max(4).catch([]),
});

const ReviewFileSchema = z.object({
  path: z.string().trim().min(1).max(160),
  language: z.string().trim().max(40).catch("plaintext"),
  startLine: z.number().int().min(1).catch(1),
  lines: z.array(ReviewLineSchema).min(1).max(150),
});

const ReviewIssueSchema = z.object({
  id: z.string().trim().min(1).max(20),
  title: clipped(3, 160),
  category: ReviewCategorySchema.catch("bug"),
  severity: ReviewSeveritySchema.catch("major"),
  explanation: clipped(10, 1500),
  fix: z.string().trim().min(5).max(2500, "La correction doit tenir en 2500 caractères avec des blocs de code complets, sans tronquer le code."),
  lesson: clipped(5, 400),
  hint: clipped(5, 300),
});
export type ReviewIssue = z.infer<typeof ReviewIssueSchema>;

export const ReviewExerciseSchema = z
  .object({
    title: clipped(5, 160),
    description: clipped(10, 3000),
    context: clipped(10, 1500),
    author: z.object({ name: z.string().trim().min(2).max(60), role: z.string().trim().max(60).catch("Développeur·se"), avatar: z.string().trim().max(16).catch("🧑‍💻") }),
    sourceBranch: z.string().trim().min(1).max(100).catch("feature/changement"),
    targetBranch: z.string().trim().min(1).max(60).catch("main"),
    language: z.string().trim().min(1).max(40),
    files: z.array(ReviewFileSchema).min(1).max(4),
    issues: z.array(ReviewIssueSchema).min(2).max(8),
    expectedVerdict: z.enum(["approve", "request_changes"]).catch("request_changes"),
  })
  .superRefine((ex, ctx) => {
    const ids = new Set(ex.issues.map((i) => i.id));
    if (ids.size !== ex.issues.length) ctx.addIssue({ code: "custom", message: "Identifiants de problèmes en double" });
    const tagged = new Set(ex.files.flatMap((f) => f.lines.flatMap((l) => l.issues)));
    for (const id of ids) if (!tagged.has(id)) ctx.addIssue({ code: "custom", message: `Le problème ${id} n'est rattaché à aucune ligne (champ issues des lignes)` });
    for (const id of tagged) if (!ids.has(id)) ctx.addIssue({ code: "custom", message: `La ligne référence un problème inconnu : ${id}` });
    const total = ex.files.reduce((n, f) => n + f.lines.length, 0);
    if (total > 220) ctx.addIssue({ code: "custom", message: `Diff trop long (${total} lignes, 220 max)` });
  });
export type ReviewExercise = z.infer<typeof ReviewExerciseSchema>;

export const ReviewCommentSchema = z.object({
  path: z.string().max(160),
  lineIndex: z.number().int().min(0),
  endLineIndex: z.number().int().min(0).optional(),
  category: ReviewCategorySchema,
  severity: ReviewSeveritySchema,
  text: z.string().trim().min(3).max(2000),
});
export type ReviewComment = z.infer<typeof ReviewCommentSchema>;

export const CreateReviewRequestSchema = z.object({
  language: z.string().trim().max(40).nullish(),
  level: LevelSchema,
  focus: ReviewCategorySchema.nullish(),
  /** Sujet libre de la MR (ex. « Spring Boot : mise en place d'une architecture hexagonale »). */
  topic: z.string().trim().max(200).nullish(),
});

export const SubmitReviewRequestSchema = z.object({
  verdict: z.enum(["approve", "request_changes", "comment"]),
  summary: z.string().trim().max(2000).catch(""),
  comments: z.array(ReviewCommentSchema).max(40),
  elapsedSeconds: z.number().int().min(0).max(86_400).catch(0),
});

export const HintRequestSchema = z.object({ comments: z.array(ReviewCommentSchema.pick({ path: true, lineIndex: true, endLineIndex: true })).max(40) });

/** Évaluation qualitative produite par l'IA (ou le mock) sur les commentaires de l'apprenant. */
export const ReviewGradingSchema = z.object({
  matched: z
    .array(z.object({ commentIndex: z.number().int().min(0), issueId: z.string(), quality: z.number().int().min(0).max(2), feedback: z.string().trim().max(600) }))
    .catch([]),
  unmatched: z
    .array(
      z.object({
        commentIndex: z.number().int().min(0),
        verdict: z.enum(["pertinent", "discutable", "faux-positif"]).catch("discutable"),
        issueId: z.string().nullish(),
        feedback: z.string().trim().max(600),
      }),
    )
    .catch([]),
  overall: z.string().trim().max(1500).catch(""),
  strengths: z.array(z.string().trim().max(300)).max(5).catch([]),
  improvements: z.array(z.string().trim().max(300)).max(5).catch([]),
});
export type ReviewGrading = z.infer<typeof ReviewGradingSchema>;

export interface ReviewIssueResult {
  issue: ReviewIssue;
  path: string;
  lineIndexes: number[];
  detected: boolean;
  categoryOk: boolean;
  severityOk: boolean;
  quality: number;
  feedback: string | null;
  commentIndexes: number[];
  points: number;
  maxPoints: number;
}

export interface ReviewCommentResult {
  index: number;
  issueId: string | null;
  verdict: "detecte" | "pertinent" | "discutable" | "faux-positif";
  feedback: string | null;
}

export interface ReviewResult {
  score: number;
  grade: { label: string; emoji: string };
  verdict: "approve" | "request_changes" | "comment";
  expectedVerdict: "approve" | "request_changes";
  verdictCorrect: boolean;
  detected: number;
  total: number;
  blockersFound: number;
  blockersTotal: number;
  issues: ReviewIssueResult[];
  comments: ReviewCommentResult[];
  breakdown: { label: string; points: number }[];
  coach: { overall: string; strengths: string[]; improvements: string[] };
  hintsUsed: number;
  elapsedSeconds: number;
}

/** Vue envoyée au client : sans les problèmes ni les marqueurs de lignes tant que la revue n'est pas soumise. */
export interface ReviewView {
  id: string;
  status: "open" | "submitted";
  level: Level;
  focus: ReviewCategory | null;
  createdAt: string;
  hintsUsed: number;
  exercise: {
    title: string;
    description: string;
    context: string;
    author: { name: string; role: string; avatar: string };
    sourceBranch: string;
    targetBranch: string;
    language: string;
    files: { path: string; language: string; startLine: number; lines: { t: "ctx" | "add" | "del"; c: string }[] }[];
    issueCount: number;
  };
  submission: { verdict: string; summary: string; comments: ReviewComment[] } | null;
  result: ReviewResult | null;
}

export interface ReviewSummary {
  id: string;
  title: string;
  language: string;
  level: Level;
  status: "open" | "submitted";
  score: number | null;
  createdAt: string;
}

export interface ReviewInsights {
  reviewsDone: number;
  averageScore: number | null;
  bestScore: number | null;
  categoryRates: { category: ReviewCategory; found: number; total: number }[];
  recommendedFocus: ReviewCategory | null;
  recommendedLevel: Level;
  lessons: { title: string; lesson: string; category: ReviewCategory; missed: boolean }[];
}

/* ------------------------------------------------------------------ */
/* Mises en situation                                                  */
/* ------------------------------------------------------------------ */

export const SCENARIO_ROLES = ["ba", "lead-dev", "dev"] as const;
export const ScenarioRoleSchema = z.enum(SCENARIO_ROLES);
export type ScenarioRole = z.infer<typeof ScenarioRoleSchema>;

export const DOCUMENT_KINDS = ["email", "ticket", "log", "metric", "chat", "spec", "code", "note"] as const;

const ScenarioDocumentSchema = z.object({
  kind: z.enum(DOCUMENT_KINDS).catch("note"),
  title: z.string().trim().min(2).max(160),
  content: z.string().trim().min(5).max(3000),
});
export type ScenarioDocument = z.infer<typeof ScenarioDocumentSchema>;

const ScenarioChoiceSchema = z.object({
  id: z.string().trim().min(1).max(10),
  label: z.string().trim().min(3).max(200),
  detail: z.string().trim().max(400).catch(""),
  quality: z.enum(["excellent", "bon", "moyen", "risque"]).nullish(),
});

export const ScenarioTurnSchema = z.object({
  narrative: z.string().trim().min(10).max(2000),
  messages: z.array(z.object({ characterId: z.string().trim().min(1).max(30), text: z.string().trim().min(2).max(800) })).max(5).catch([]),
  documents: z.array(ScenarioDocumentSchema).max(2).catch([]),
  question: z.string().trim().min(5).max(400),
  choices: z.array(ScenarioChoiceSchema).min(3).max(4),
  coachTip: z.string().trim().min(5).max(600),
  expertNotes: z.string().trim().min(5).max(1500),
});
export type ScenarioTurn = z.infer<typeof ScenarioTurnSchema>;

export const ScenarioSetupSchema = z
  .object({
    title: z.string().trim().min(3).max(140),
    pitch: z.string().trim().min(10).max(400),
    emoji: z.string().trim().max(16).catch("🎬"),
    context: z.string().trim().min(20).max(2500),
    objective: z.string().trim().min(10).max(600),
    characters: z
      .array(z.object({ id: z.string().trim().min(1).max(30), name: z.string().trim().min(2).max(60), role: z.string().trim().min(2).max(80), avatar: z.string().trim().max(16).catch("🙂") }))
      .min(2)
      .max(4),
    gauges: z.array(z.object({ id: z.string().trim().min(1).max(30), label: z.string().trim().min(2).max(40), emoji: z.string().trim().max(16).catch("📊"), value: z.number().min(0).max(100) })).min(3).max(4),
    competencies: z.array(z.object({ id: z.string().trim().min(1).max(30), label: z.string().trim().min(2).max(50) })).min(3).max(5),
    totalTurns: z.number().int().min(3).max(6).catch(4),
    documents: z.array(ScenarioDocumentSchema).max(3).catch([]),
    firstTurn: ScenarioTurnSchema,
  })
  .superRefine((s, ctx) => {
    const ids = new Set(s.characters.map((c) => c.id));
    for (const m of s.firstTurn.messages) if (!ids.has(m.characterId)) ctx.addIssue({ code: "custom", message: `Personnage inconnu : ${m.characterId}` });
  });
export type ScenarioSetup = z.infer<typeof ScenarioSetupSchema>;

export const QUALITIES = ["excellent", "bon", "moyen", "risque"] as const;

export const TurnEvaluationSchema = z.object({
  quality: z.enum(QUALITIES).catch("moyen"),
  points: z.number().min(0).max(10),
  feedback: z.string().trim().min(10).max(2000),
  consequence: z.string().trim().min(5).max(1200),
  gaugeDeltas: z.array(z.object({ id: z.string(), delta: z.number().min(-40).max(40) })).catch([]),
  competencyScores: z.array(z.object({ id: z.string(), score: z.number().min(0).max(10) })).catch([]),
});
export type TurnEvaluation = z.infer<typeof TurnEvaluationSchema>;

export const ScenarioDebriefSchema = z.object({
  outcome: z.enum(["success", "partial", "failure"]).catch("partial"),
  headline: z.string().trim().min(3).max(200),
  summary: z.string().trim().min(10).max(2000),
  bestApproach: z.string().trim().min(10).max(3000),
  strengths: z.array(z.string().trim().max(300)).max(5).catch([]),
  improvements: z.array(z.string().trim().max(300)).max(5).catch([]),
  keyLessons: z.array(z.string().trim().max(300)).min(1).max(6),
});
export type ScenarioDebrief = z.infer<typeof ScenarioDebriefSchema>;

export const TurnOutcomeSchema = z.object({
  evaluation: TurnEvaluationSchema,
  nextTurn: ScenarioTurnSchema.nullish(),
  debrief: ScenarioDebriefSchema.nullish(),
});
export type TurnOutcome = z.infer<typeof TurnOutcomeSchema>;

export const CreateScenarioRequestSchema = z.object({
  role: ScenarioRoleSchema,
  level: LevelSchema,
  theme: z.string().trim().max(200).nullish(),
});

export const ScenarioAnswerRequestSchema = z
  .object({ choiceId: z.string().max(10).nullish(), text: z.string().trim().max(2000).nullish() })
  .refine((a) => !!a.choiceId || (a.text?.length ?? 0) >= 5, { message: "Choisissez une option ou rédigez une réponse (5 caractères minimum)." });

export const ScenarioAskRequestSchema = z.object({ characterId: z.string().max(30), question: z.string().trim().min(3).max(600) });

export interface ScenarioTurnRecord {
  turn: ScenarioTurn;
  questions: { characterId: string; question: string; answer: string }[];
  tipUsed: boolean;
  answer: { choiceId: string | null; text: string | null } | null;
  evaluation: TurnEvaluation | null;
}

export interface ScenarioState {
  setup: ScenarioSetup;
  turns: ScenarioTurnRecord[];
  gauges: Record<string, number>;
  debrief: ScenarioDebrief | null;
  score: number | null;
  competencyFinal: { id: string; label: string; score: number }[] | null;
}

export interface ScenarioTurnView {
  narrative: string;
  messages: { characterId: string; text: string }[];
  documents: ScenarioDocument[];
  question: string;
  choices: { id: string; label: string; detail: string }[];
  coachTip: string | null;
  questions: { characterId: string; question: string; answer: string }[];
  answer: { choiceId: string | null; text: string | null } | null;
  evaluation: TurnEvaluation | null;
}

export interface ScenarioView {
  id: string;
  role: ScenarioRole;
  level: Level;
  status: "active" | "completed";
  createdAt: string;
  title: string;
  pitch: string;
  emoji: string;
  context: string;
  objective: string;
  characters: ScenarioSetup["characters"];
  gauges: { id: string; label: string; emoji: string; value: number }[];
  competencies: ScenarioSetup["competencies"];
  totalTurns: number;
  documents: ScenarioDocument[];
  turns: ScenarioTurnView[];
  debrief: ScenarioDebrief | null;
  score: number | null;
  competencyFinal: { id: string; label: string; score: number }[] | null;
}

export interface ScenarioSummary {
  id: string;
  role: ScenarioRole;
  level: Level;
  title: string;
  emoji: string;
  status: "active" | "completed";
  score: number | null;
  createdAt: string;
}
