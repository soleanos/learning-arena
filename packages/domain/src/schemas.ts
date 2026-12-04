import { z } from "zod";
import type { ThemeName } from "./themes";

/* ------------------------------------------------------------------ */
/* Brief & plan                                                        */
/* ------------------------------------------------------------------ */

export const LEVELS = ["debutant", "intermediaire", "avance"] as const;
export const LevelSchema = z.enum(LEVELS);
export type Level = z.infer<typeof LevelSchema>;

export const LEVEL_LABELS: Record<Level, string> = {
  debutant: "Débutant",
  intermediaire: "Intermédiaire",
  avance: "Avancé",
};

export const CODE_EXERCISE_MODES = ["editor", "single", "none"] as const;
export type CodeExerciseMode = (typeof CODE_EXERCISE_MODES)[number];

export const BriefSchema = z.object({
  topic: z.string().trim().min(2).max(200),
  level: LevelSchema.catch("debutant"),
  goal: z.string().trim().max(400).catch(""),
  timePerDay: z.string().trim().max(60).catch("15 min"),
  isTechnical: z.boolean().catch(false),
  codeLanguage: z.string().trim().max(40).nullish().transform((v) => v || null),
  /**
   * Exercices dans l'éditeur de code (sujets techniques) : un par module, un seul pour tout le parcours (format mobile),
   * ou aucun (parcours 100 % téléphone : le code se pratique en quiz, chasse à l'erreur et textes à trous).
   */
  codeExercises: z.enum(CODE_EXERCISE_MODES).catch("editor"),
  language: z.string().trim().min(2).max(40).catch("français"),
  interests: z.string().trim().max(300).nullish().transform((v) => v || null),
});
export type Brief = z.infer<typeof BriefSchema>;

export const STEP_TYPES = ["lesson", "quiz", "code", "game", "flashcards", "boss"] as const;
export const StepTypeSchema = z.enum(STEP_TYPES);
export type StepType = z.infer<typeof StepTypeSchema>;

export const GAME_KINDS = ["memory", "order", "truefalse", "fillblank", "categorize", "anagram", "spotbug"] as const;
export const GameKindSchema = z.enum(GAME_KINDS);
export type GameKind = z.infer<typeof GameKindSchema>;

export const COURSE_COLORS = ["violet", "sky", "emerald", "amber", "rose", "fuchsia", "cyan", "orange"] as const;
export const CourseColorSchema = z.enum(COURSE_COLORS);
export type CourseColor = z.infer<typeof CourseColorSchema>;

export const PlanStepSchema = z.object({
  type: StepTypeSchema,
  title: z.string().trim().min(2).max(120),
  summary: z.string().trim().min(5).max(600),
  gameKind: GameKindSchema.nullish().transform((v) => v ?? null),
});
export type PlanStep = z.infer<typeof PlanStepSchema>;

export const PlanModuleSchema = z.object({
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).catch(""),
  emoji: z.string().trim().max(16).catch("📘"),
  steps: z.array(PlanStepSchema).min(2).max(10),
});
export type PlanModule = z.infer<typeof PlanModuleSchema>;

export const CoursePlanSchema = z.object({
  title: z.string().trim().min(2).max(120),
  tagline: z.string().trim().max(200).catch(""),
  description: z.string().trim().max(1200).catch(""),
  emoji: z.string().trim().max(16).catch("🎓"),
  color: CourseColorSchema.catch("violet"),
  skills: z.array(z.string().trim().min(1).max(160)).max(10).catch([]),
  estimatedMinutes: z.number().int().min(10).max(6000).catch(120),
  modules: z.array(PlanModuleSchema).min(2).max(8),
});
export type CoursePlan = z.infer<typeof CoursePlanSchema>;

/* ------------------------------------------------------------------ */
/* Contenus d'étape                                                    */
/* ------------------------------------------------------------------ */

export const SECTION_KINDS = ["hook", "concept", "analogy", "example", "funfact", "pitfall", "recap"] as const;

export const QuickCheckSchema = z
  .object({
    question: z.string().trim().min(5).max(400),
    options: z.array(z.string().trim().min(1).max(200)).min(2).max(4),
    correctIndex: z.number().int().min(0),
    explanation: z.string().trim().min(5).max(800),
  })
  .refine((q) => q.correctIndex < q.options.length, { message: "correctIndex hors limites" });
export type QuickCheck = z.infer<typeof QuickCheckSchema>;

export const LessonContentSchema = z.object({
  intro: z.string().trim().min(10).max(800),
  sections: z
    .array(
      z.object({
        kind: z.enum(SECTION_KINDS).catch("concept"),
        emoji: z.string().trim().max(16).catch("✨"),
        title: z.string().trim().min(2).max(140),
        markdown: z.string().trim().min(20).max(6000),
      }),
    )
    .min(3)
    .max(9),
  quickChecks: z.array(QuickCheckSchema).max(3).catch([]),
  keyTakeaways: z.array(z.string().trim().min(3).max(300)).min(2).max(7),
  mnemonic: z.string().trim().max(300).nullish().transform((v) => v || null),
});
export type LessonContent = z.infer<typeof LessonContentSchema>;

export const QuizOptionSchema = z.object({
  text: z.string().trim().min(1).max(400),
  correct: z.boolean(),
  rationale: z.string().trim().min(3).max(600),
});

export const QuizQuestionSchema = z
  .object({
    id: z.string().trim().min(1).max(40),
    kind: z.enum(["single", "multiple", "truefalse"]),
    question: z.string().trim().min(8).max(800),
    code: z.string().max(3000).nullish().transform((v) => v || null),
    codeLanguage: z.string().max(40).nullish().transform((v) => v || null),
    options: z.array(QuizOptionSchema).min(2).max(6),
    explanation: z.string().trim().min(10).max(1500),
    hint: z.string().trim().max(400).nullish().transform((v) => v || null),
    difficulty: z.number().int().min(1).max(3).catch(2),
  })
  .superRefine((q, ctx) => {
    const correct = q.options.filter((o) => o.correct).length;
    const texts = q.options.map((o) => o.text.trim().toLowerCase());
    if (new Set(texts).size !== texts.length) {
      ctx.addIssue({ code: "custom", message: `Question ${q.id} : options en double` });
    }
    if (q.kind === "single" && correct !== 1) {
      ctx.addIssue({ code: "custom", message: `Question ${q.id} (single) : exactement 1 bonne réponse attendue, ${correct} trouvée(s)` });
    }
    if (q.kind === "truefalse" && (q.options.length !== 2 || correct !== 1)) {
      ctx.addIssue({ code: "custom", message: `Question ${q.id} (truefalse) : 2 options dont 1 correcte attendues` });
    }
    if (q.kind === "multiple" && (correct < 2 || correct === q.options.length)) {
      ctx.addIssue({ code: "custom", message: `Question ${q.id} (multiple) : au moins 2 bonnes réponses et au moins 1 mauvaise attendues` });
    }
    if (q.kind !== "truefalse" && q.options.length < 3) {
      ctx.addIssue({ code: "custom", message: `Question ${q.id} : au moins 3 options attendues` });
    }
  });
export type QuizQuestion = z.infer<typeof QuizQuestionSchema>;

export const QuizContentSchema = z.object({
  intro: z.string().trim().min(5).max(800),
  questions: z.array(QuizQuestionSchema).min(3).max(15),
});
export type QuizContent = z.infer<typeof QuizContentSchema>;

export const MAX_CODE_FILES = 10;

export function isSafeFilePath(name: string): boolean {
  return /^[\w.\-/]+$/.test(name) && !name.startsWith("/") && !name.endsWith("/") && !name.split("/").some((s) => s === "" || s === "." || s === "..");
}

const FilePathSchema = z.string().trim().min(1).max(80).refine(isSafeFilePath, "nom de fichier invalide");

export const CodeFileSchema = z.object({
  name: FilePathSchema,
  content: z.string().max(20000),
  readOnly: z.boolean().catch(false),
});
export type CodeFile = z.infer<typeof CodeFileSchema>;

export const CodeContentSchema = z.object({
  language: z.string().trim().min(1).max(40),
  mission: z.string().trim().min(20).max(4000),
  objectives: z.array(z.string().trim().min(3).max(300)).min(1).max(8),
  files: z.array(CodeFileSchema).min(1).max(5),
  tests: z.string().max(10000).nullish().transform((v) => v || null),
  hints: z.array(z.string().trim().min(3).max(600)).min(1).max(5),
  solution: z.array(CodeFileSchema).min(1).max(5),
  expectedOutput: z.string().max(4000).nullish().transform((v) => v || null),
}).superRefine((code, ctx) => {
  const editable = code.files.filter((file) => !file.readOnly);
  if (!editable.length) {
    ctx.addIssue({ code: "custom", path: ["files"], message: "L'exercice doit contenir au moins un fichier modifiable." });
    return;
  }
  const missing = editable.filter((file) => !code.solution.some((solution) => solution.name === file.name));
  if (missing.length) {
    ctx.addIssue({ code: "custom", path: ["solution"], message: "Chaque fichier modifiable doit avoir une solution portant le meme nom." });
  } else if (editable.every((file) => code.solution.find((solution) => solution.name === file.name)?.content.trim() === file.content.trim())) {
    ctx.addIssue({ code: "custom", path: ["files"], message: "Le code de depart contient deja la solution : fournissez du code a completer ou a corriger dans au moins un fichier modifiable." });
  }
});
export type CodeContent = z.infer<typeof CodeContentSchema>;

export const MemoryGameSchema = z.object({
  kind: z.literal("memory"),
  pairs: z
    .array(z.object({ a: z.string().trim().min(1).max(120), b: z.string().trim().min(1).max(160) }))
    .min(4)
    .max(8),
});
export const OrderGameSchema = z.object({
  kind: z.literal("order"),
  prompt: z.string().trim().min(5).max(400),
  items: z.array(z.string().trim().min(1).max(200)).min(4).max(8),
  explanation: z.string().trim().min(5).max(1200),
});
export const TrueFalseGameSchema = z.object({
  kind: z.literal("truefalse"),
  secondsPerStatement: z.number().int().min(5).max(30).catch(12),
  statements: z
    .array(z.object({ text: z.string().trim().min(5).max(300), answer: z.boolean(), explanation: z.string().trim().min(5).max(600) }))
    .min(5)
    .max(14),
});
export const FillBlankGameSchema = z
  .object({
    kind: z.literal("fillblank"),
    text: z.string().trim().min(20).max(3000),
    distractors: z.array(z.string().trim().min(1).max(80)).max(8).catch([]),
    explanation: z.string().trim().min(5).max(1200),
  })
  .refine((g) => extractBlanks(g.text).length >= 2, { message: "Au moins 2 trous [[...]] attendus dans text" });

export const CategorizeGameSchema = z
  .object({
    kind: z.literal("categorize"),
    prompt: z.string().trim().min(5).max(300),
    categories: z
      .array(z.object({ id: z.string().trim().min(1).max(30), label: z.string().trim().min(1).max(60), emoji: z.string().trim().max(8).catch("📦") }))
      .min(2)
      .max(3),
    items: z
      .array(z.object({ text: z.string().trim().min(1).max(140), categoryId: z.string().trim().min(1).max(30), explanation: z.string().trim().max(400).catch("") }))
      .min(6)
      .max(10),
  })
  .superRefine((g, ctx) => {
    const ids = new Set(g.categories.map((c) => c.id));
    if (ids.size !== g.categories.length) ctx.addIssue({ code: "custom", message: "Identifiants de catégories en double" });
    for (const item of g.items) {
      if (!ids.has(item.categoryId)) ctx.addIssue({ code: "custom", message: `Élément « ${item.text} » : catégorie ${item.categoryId} inconnue` });
    }
    for (const c of g.categories) {
      if (!g.items.some((i) => i.categoryId === c.id)) ctx.addIssue({ code: "custom", message: `Catégorie ${c.id} sans élément` });
    }
  });

/** Mot en capitales sans accents ni espaces (pour les tuiles du jeu « Mot mystère »). */
export function normalizeWord(word: string): string {
  return word
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[Œœ]/g, "OE")
    .replace(/[Ææ]/g, "AE")
    .toUpperCase();
}

export const AnagramGameSchema = z.object({
  kind: z.literal("anagram"),
  words: z
    .array(
      z.object({
        word: z
          .string()
          .trim()
          .transform(normalizeWord)
          .pipe(z.string().regex(/^[A-Z]{3,14}$/, "Un seul mot de 3 à 14 lettres, sans espace ni chiffre")),
        clue: z.string().trim().min(5).max(220),
      }),
    )
    .min(4)
    .max(6),
});

export const SpotBugRoundSchema = z
  .object({
    prompt: z.string().trim().min(5).max(300),
    language: z.string().trim().min(1).max(30).catch("text"),
    lines: z.array(z.string().max(160)).min(3).max(14),
    wrongLines: z.array(z.number().int().min(0)).min(1).max(3),
    explanation: z.string().trim().min(5).max(900),
    fix: z.string().trim().max(600).catch(""),
  })
  .refine((r) => r.wrongLines.every((i) => i < r.lines.length && r.lines[i].trim().length > 0) && new Set(r.wrongLines).size === r.wrongLines.length, {
    message: "wrongLines doit désigner des lignes non vides existantes (index 0-based), sans doublon",
  });

export const SpotBugGameSchema = z.object({
  kind: z.literal("spotbug"),
  rounds: z.array(SpotBugRoundSchema).min(2).max(4),
});

export const GameSchema = z.union([MemoryGameSchema, OrderGameSchema, TrueFalseGameSchema, FillBlankGameSchema, CategorizeGameSchema, AnagramGameSchema, SpotBugGameSchema]);
export type GameData = z.infer<typeof GameSchema>;

export const GameContentSchema = z.object({
  intro: z.string().trim().min(5).max(800),
  game: GameSchema,
});
export type GameContent = z.infer<typeof GameContentSchema>;

export const FlashcardsContentSchema = z.object({
  intro: z.string().trim().min(5).max(800),
  cards: z
    .array(
      z.object({
        front: z.string().trim().min(1).max(300),
        back: z.string().trim().min(1).max(800),
        emoji: z.string().trim().max(16).nullish().transform((v) => v || null),
      }),
    )
    .min(4)
    .max(14),
});
export type FlashcardsContent = z.infer<typeof FlashcardsContentSchema>;

export function contentSchemaFor(type: StepType) {
  switch (type) {
    case "lesson":
      return LessonContentSchema;
    case "quiz":
    case "boss":
      return QuizContentSchema;
    case "code":
      return CodeContentSchema;
    case "game":
      return GameContentSchema;
    case "flashcards":
      return FlashcardsContentSchema;
  }
}

/** Les trous d'un texte à compléter sont notés [[réponse]]. */
export function extractBlanks(text: string): string[] {
  return [...text.matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1].trim());
}

/* ------------------------------------------------------------------ */
/* Code review                                                         */
/* ------------------------------------------------------------------ */

export const CodeReviewSchema = z.object({
  passed: z.boolean(),
  score: z.number().min(0).max(100),
  headline: z.string().trim().min(2).max(200),
  summary: z.string().trim().min(5).max(4000),
  strengths: z.array(z.string().trim().min(2).max(400)).max(6).catch([]),
  improvements: z.array(z.string().trim().min(2).max(400)).max(8).catch([]),
  lineComments: z
    .array(
      z.object({
        file: z.string().trim().min(1).max(80),
        line: z.number().int().min(1),
        severity: z.enum(["error", "warning", "info"]).catch("info"),
        message: z.string().trim().min(2).max(600),
      }),
    )
    .max(20)
    .catch([]),
  nextHint: z.string().trim().max(600).nullish().transform((v) => v || null),
});
export type CodeReview = z.infer<typeof CodeReviewSchema>;

export const SimulatedRunSchema = z.object({
  stdout: z.string().max(8000).catch(""),
  stderr: z.string().max(8000).catch(""),
  exitCode: z.number().int().catch(0),
});
export type SimulatedRun = z.infer<typeof SimulatedRunSchema>;

export const TestResultSchema = z.object({
  name: z.string().max(300),
  passed: z.boolean(),
  error: z.string().max(2000).nullish(),
});
export type TestResult = z.infer<typeof TestResultSchema>;

/* ------------------------------------------------------------------ */
/* Requêtes API                                                        */
/* ------------------------------------------------------------------ */

export const ChatMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().max(8000),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const ChatRequestSchema = z.object({
  messages: z.array(ChatMessageSchema).min(1).max(40),
});

export const CreateCourseRequestSchema = z.object({ brief: BriefSchema, generateAll: z.boolean().optional() });

export const CompleteStepRequestSchema = z.object({
  score: z.number().min(0).max(1000),
  maxScore: z.number().min(1).max(1000),
  perfect: z.boolean().optional(),
});

export const CodeRequestSchema = z.object({
  stepId: z.string().uuid(),
  files: z.array(z.object({ name: FilePathSchema, content: z.string().max(20000) })).min(1).max(MAX_CODE_FILES),
  testResults: z.array(TestResultSchema).max(50).optional(),
});

export const TutorRequestSchema = z.object({
  stepId: z.string().uuid().optional(),
  courseId: z.string().uuid().optional(),
  messages: z.array(ChatMessageSchema).min(1).max(30),
});

export const UpdateMeRequestSchema = z.object({
  displayName: z.string().trim().min(2).max(40).optional(),
  avatar: z.string().trim().min(1).max(16).optional(),
});

/* ------------------------------------------------------------------ */
/* Vues renvoyées au client                                            */
/* ------------------------------------------------------------------ */

export type StepStatus = "locked" | "available" | "completed";
export type ContentStatus = "pending" | "generating" | "ready" | "error";

export interface StepSummary {
  id: string;
  moduleId: string;
  position: number;
  type: StepType;
  gameKind: GameKind | null;
  title: string;
  summary: string;
  status: StepStatus;
  contentStatus: ContentStatus;
  score: number | null;
  maxScore: number | null;
  xpEarned: number;
  completedAt: string | null;
}

export interface ModuleView {
  id: string;
  position: number;
  title: string;
  description: string;
  emoji: string;
  steps: StepSummary[];
}

export interface CourseCardView {
  id: string;
  topic: string;
  title: string;
  tagline: string;
  emoji: string;
  color: CourseColor;
  level: Level;
  createdAt: string;
  completedAt: string | null;
  progress: { completed: number; total: number };
  nextStepId: string | null;
}

export interface CourseView extends CourseCardView {
  description: string;
  brief: Brief;
  skills: string[];
  estimatedMinutes: number;
  modules: ModuleView[];
}

export interface StepView {
  step: StepSummary;
  module: { id: string; title: string; emoji: string; position: number };
  course: { id: string; title: string; emoji: string; color: CourseColor; isTechnical: boolean; codeLanguage: string | null };
  content: unknown;
  contentError: string | null;
  prevStepId: string | null;
  nextStepId: string | null;
  totalSteps: number;
}

export interface BadgeView {
  id: string;
  name: string;
  description: string;
  emoji: string;
  category: "apprentissage" | "regularite" | "pratique" | "arene" | "cartes" | "collection";
  awardedAt: string | null;
}

export interface UserView {
  id: string;
  displayName: string;
  avatar: string;
  xp: number;
  level: number;
  levelTitle: string;
  levelProgress: { current: number; needed: number };
  streak: number;
  bestStreak: number;
  createdAt: string;
}

export interface UserStats {
  stepsCompleted: number;
  coursesCreated: number;
  coursesCompleted: number;
  perfectQuizzes: number;
  codePassed: number;
  bossesBeaten: number;
  tutorQuestions: number;
  memoryPerfect: number;
  reviewsDone: number;
  reviewsExcellent: number;
  scenariosDone: number;
  scenariosExcellent: number;
  scenarioRoles: number;
  coursesPublished: number;
  coursesAdopted: number;
  arenaChallenges: number;
  dailyChallenges: number;
  throneChallenges: number;
  roomPodiums: number;
  roomWins: number;
  tablesPlayed: number;
  tableWins: number;
  cardsMastered: number;
  battlesWon: number;
}

export interface MeView {
  user: UserView;
  stats: UserStats;
  badges: BadgeView[];
  heatmap: { date: string; xp: number }[];
}

export interface RewardView {
  xpGained: number;
  coinsGained: number;
  streakFrozen: boolean;
  firstCompletion: boolean;
  passed: boolean;
  user: UserView;
  levelUp: boolean;
  newBadges: BadgeView[];
  nextStepId: string | null;
  courseCompleted: boolean;
}

export interface PracticeReward {
  xpGained: number;
  coinsGained: number;
  user: UserView;
  levelUp: boolean;
  newBadges: BadgeView[];
}

export interface PublicConfig {
  llmMode: "litellm" | "mock";
  storeMode: "postgres" | "mongodb" | "pglite" | "memory";
  llmProvider: "openai" | "litellm" | "copilot";
  brandName: string;
  defaultTheme: ThemeName;
  /** Mode d'authentification de l'instance ; `loginUrl` est renseigné si une connexion SSO interactive est possible. */
  auth: { mode: "browser" | "sso" | "hybrid"; sso: "header" | "oidc" | null; loginUrl: string | null; logoutUrl: string | null };
  /** Horloge métier : `simulated` si un administrateur a fixé une autre date du jour. */
  clock: { simulated: boolean; now: string };
  features: {
    quizVerification: boolean;
    tutor: boolean;
    leaderboard: boolean;
    runtimeToggle: boolean;
    prefetch: boolean;
    themeSwitch: boolean;
    reviewDojo: boolean;
    scenarios: boolean;
    arena: boolean;
    cards: boolean;
    shop: boolean;
    teams: boolean;
    publicApi: boolean;
  };
}
