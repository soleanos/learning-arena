import type { ActivityRow } from "@arena/domain/gamification";
import type {
  Brief,
  ContentStatus,
  CourseCardView,
  CourseColor,
  CoursePlan,
  CourseView,
  GameKind,
  StepStatus,
  StepSummary,
  StepType,
} from "@arena/domain/schemas";

export interface UserRecord {
  id: string;
  displayName: string;
  avatar: string;
  xp: number;
  streak: number;
  bestStreak: number;
  lastActiveDate: string | null;
  createdAt: string;
}

export interface CourseRow {
  id: string;
  userId: string;
  topic: string;
  title: string;
  tagline: string;
  description: string;
  emoji: string;
  color: CourseColor;
  brief: Brief;
  skills: string[];
  estimatedMinutes: number;
  createdAt: string;
  completedAt: string | null;
}

export interface ModuleRow {
  id: string;
  courseId: string;
  position: number;
  title: string;
  description: string;
  emoji: string;
}

export interface StepRecord extends StepSummary {
  courseId: string;
  content: unknown;
  contentError: string | null;
}

export interface CompletionResult {
  firstCompletion: boolean;
  nextStepId: string | null;
  courseCompleted: boolean;
}

export interface LeaderboardRow {
  id: string;
  displayName: string;
  avatar: string;
  xp: number;
  streak: number;
}

export type PracticeKind = "review" | "scenario" | "table" | "battle";

/** Document JSON générique (portefeuille, inventaire, salles de jeu, cartes…). */
export interface Doc<T = unknown> {
  collection: string;
  id: string;
  owner: string | null;
  data: T;
  createdAt: string;
  updatedAt: string;
}

/** Transaction : chaque lecture verrouille la clé lue jusqu'à la fin du bloc. */
export interface DocTx {
  get<T>(collection: string, id: string): Promise<Doc<T> | null>;
  put<T>(collection: string, id: string, data: T, owner?: string | null): Promise<void>;
  delete(collection: string, id: string): Promise<void>;
}

/** Session d'entraînement (revue de MR ou mise en situation) ; `data` porte l'état complet, y compris les éléments cachés. */
export interface PracticeRecord<T = unknown> {
  id: string;
  userId: string;
  kind: PracticeKind;
  status: string;
  level: string;
  meta: Record<string, unknown>;
  data: T;
  score: number | null;
  createdAt: string;
  completedAt: string | null;
}

export type StoreMode = "postgres" | "mongodb" | "pglite" | "memory";

export interface Store {
  readonly kind: StoreMode;
  health(): Promise<boolean>;
  /** Ferme les connexions (arrêt gracieux) ; optionnel pour le stockage mémoire. */
  close?(): Promise<void>;
  ensureUser(id: string, identity: { displayName: string; avatar: string }): Promise<UserRecord>;
  getUser(id: string): Promise<UserRecord | null>;
  updateUser(id: string, patch: { displayName?: string; avatar?: string }): Promise<UserRecord>;
  resetProgress(userId: string): Promise<void>;
  applyProgress(id: string, update: { xpDelta: number; streak: number; bestStreak: number; lastActiveDate: string }): Promise<UserRecord>;
  /** Ajustement administrateur de l'XP totale (plancher à 0), sans toucher à la série ni à la dernière activité. */
  adjustXp(id: string, delta: number): Promise<UserRecord>;
  createCourse(userId: string, brief: Brief, plan: CoursePlan): Promise<string>;
  listCourses(userId: string): Promise<CourseCardView[]>;
  /** Parcours de l'instance, du plus récent au plus ancien ; null retire la limite. */
  listAllCourses(limit?: number | null): Promise<CourseRow[]>;
  getCourse(userId: string, courseId: string): Promise<CourseView | null>;
  deleteCourse(userId: string, courseId: string): Promise<boolean>;
  getStep(userId: string, stepId: string): Promise<StepRecord | null>;
  getCourseSteps(userId: string, courseId: string): Promise<StepRecord[]>;
  getCourseRow(userId: string, courseId: string): Promise<CourseRow | null>;
  getModule(moduleId: string): Promise<ModuleRow | null>;
  setStepContent(stepId: string, status: ContentStatus, content: unknown, error: string | null): Promise<void>;
  completeStep(userId: string, stepId: string, result: { score: number; maxScore: number; xp: number; passed: boolean }): Promise<CompletionResult>;
  addActivity(userId: string, kind: string, xp: number, meta: Record<string, unknown>): Promise<void>;
  listActivity(userId: string): Promise<ActivityRow[]>;
  listBadges(userId: string): Promise<Map<string, string>>;
  awardBadges(userId: string, ids: string[]): Promise<void>;
  leaderboard(limit: number): Promise<LeaderboardRow[]>;
  createPractice(userId: string, kind: PracticeKind, init: { status: string; level: string; meta: Record<string, unknown>; data: unknown }): Promise<string>;
  getPractice<T>(userId: string, id: string, kind: PracticeKind): Promise<PracticeRecord<T> | null>;
  updatePractice(id: string, patch: { status?: string; data?: unknown; score?: number | null; completed?: boolean }): Promise<void>;
  listPractice<T>(userId: string, kind: PracticeKind, limit?: number): Promise<PracticeRecord<T>[]>;
  listUsers(ids: string[]): Promise<UserRecord[]>;
  searchUsers(query: string, limit: number): Promise<UserRecord[]>;
  /** XP cumulée par utilisateur depuis une date (null = depuis toujours), éventuellement jusqu'à une date exclue. */
  xpSince(sinceIso: string | null, limit: number, untilIso?: string | null): Promise<{ userId: string; xp: number }[]>;
  docGet<T>(collection: string, id: string): Promise<Doc<T> | null>;
  docList<T>(collection: string, opts?: { owner?: string; limit?: number | null }): Promise<Doc<T>[]>;
  docFind<T>(collection: string, match: Record<string, string | number | boolean | null>, limit?: number): Promise<Doc<T>[]>;
  docPut<T>(collection: string, id: string, data: T, owner?: string | null): Promise<void>;
  docDelete(collection: string, id: string): Promise<void>;
  atomic<R>(fn: (tx: DocTx) => Promise<R>): Promise<R>;
}

export type { StepStatus, StepType, GameKind };
