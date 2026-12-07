import type { CompanionId } from "@arena/domain/companions";
import type { ActivityRow } from "@arena/domain/gamification";
import type { Brief, CourseColor, GameKind, Level, StepStatus, StepType } from "@arena/domain/schemas";
import type { ThemeName } from "@arena/domain/themes";

export type StepBreakdown = Record<StepType, number>;

export interface PocketCourseMeta {
  slug: string;
  title: string;
  tagline: string;
  description: string;
  emoji: string;
  color: CourseColor;
  level: Level;
  topic: string;
  skills: string[];
  estimatedMinutes: number;
  readySteps: number;
  totalPlannedSteps: number;
  moduleCount: number;
  stepBreakdown: StepBreakdown;
  authorName: string | null;
  authorAvatar: string | null;
  publishedAt: string | null;
  exportedAt: string | null;
}

export interface PocketCatalog {
  generatedAt: string;
  source: "published" | "fallback";
  courses: PocketCourseMeta[];
}

export interface PocketStep {
  id: string;
  position: number;
  type: StepType;
  gameKind: GameKind | null;
  title: string;
  summary: string;
  content: unknown;
}

export interface PocketModule {
  id: string;
  position: number;
  title: string;
  description: string;
  emoji: string;
  steps: PocketStep[];
}

export interface PocketCourseDetail extends PocketCourseMeta {
  brief: Brief;
  modules: PocketModule[];
}

export interface PocketStepProgress {
  status: "completed";
  score: number;
  maxScore: number;
  xpEarned: number;
  completedAt: string;
}

export interface PocketState {
  version: 1;
  user: {
    displayName: string;
    avatar: string;
    xp: number;
    streak: number;
    bestStreak: number;
    lastActiveDate: string | null;
    createdAt: string;
  };
  preferences: {
    companion: CompanionId;
    theme: ThemeName;
    freeBrowse: boolean;
  };
  steps: Record<string, PocketStepProgress>;
  coursesCompleted: Record<string, string>;
  activities: ActivityRow[];
  earnedBadgeIds: string[];
}

export interface PocketRuntimeStep extends PocketStep {
  moduleId: string;
  status: StepStatus;
  score: number | null;
  maxScore: number | null;
  xpEarned: number;
  completedAt: string | null;
}

export interface PocketRuntimeModule {
  id: string;
  position: number;
  title: string;
  description: string;
  emoji: string;
  steps: PocketRuntimeStep[];
}

export interface PocketRuntimeCourse extends PocketCourseMeta {
  brief: Brief;
  completedAt: string | null;
  progress: { completed: number; total: number };
  nextStepId: string | null;
  modules: PocketRuntimeModule[];
}
