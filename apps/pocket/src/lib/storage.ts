import { z } from "zod";
import { COMPANION_IDS, DEFAULT_COMPANION, type CompanionId } from "@arena/domain/companions";
import {
  BADGES,
  computeStats,
  computeStepXp,
  levelFromXp,
  levelTitle,
  nextStreak,
  randomIdentity,
  todayIso,
  type ActivityRow,
} from "@arena/domain/gamification";
import type { BadgeView, RewardView, StepStatus, UserView } from "@arena/domain/schemas";
import { parseTheme, type ThemeName } from "@arena/domain/themes";
import type {
  PocketCourseDetail,
  PocketRuntimeCourse,
  PocketRuntimeModule,
  PocketRuntimeStep,
  PocketState,
  PocketStep,
} from "./types";

const STORAGE_KEY = "arena_pocket_v1";

export const OFFLINE_BADGE_IDS = [
  "premiers-pas",
  "sans-faute",
  "codeur",
  "boss-slayer",
  "elephant",
  "diplome",
  "marathon",
  "assidu",
  "centurion",
  "triple-diplome",
  "bibliotheque",
  "codeur-confirme",
  "chasseur-boss",
  "machine-100",
  "photographique",
  "serie-3",
  "serie-7",
  "serie-14",
  "serie-30",
  "serie-100",
  "niveau-5",
  "niveau-10",
  "niveau-20",
] as const;

const OFFLINE_BADGE_SET = new Set<string>(OFFLINE_BADGE_IDS);
export const OFFLINE_BADGES = BADGES.filter((b) => OFFLINE_BADGE_SET.has(b.id));

let memoryFallback: PocketState | null = null;

export function createDefaultState(now = new Date().toISOString()): PocketState {
  const identity = randomIdentity();
  return {
    version: 1,
    user: {
      displayName: identity.displayName,
      avatar: identity.avatar,
      xp: 0,
      streak: 0,
      bestStreak: 0,
      lastActiveDate: null,
      createdAt: now,
    },
    preferences: {
      companion: DEFAULT_COMPANION,
      theme: "verdo",
      freeBrowse: false,
    },
    steps: {},
    coursesCompleted: {},
    activities: [],
    earnedBadgeIds: [],
  };
}

const BackupSchema = z.object({
  version: z.literal(1),
  user: z.object({
    displayName: z.string().trim().min(1).max(40),
    avatar: z.string().trim().min(1).max(16),
    xp: z.number().int().min(0),
    streak: z.number().int().min(0),
    bestStreak: z.number().int().min(0),
    lastActiveDate: z.string().nullable(),
    createdAt: z.string(),
  }),
  preferences: z.object({
    companion: z.enum(COMPANION_IDS).catch(DEFAULT_COMPANION),
    theme: z.string().transform((v) => parseTheme(v) ?? "verdo"),
    freeBrowse: z.boolean().catch(false),
  }),
  steps: z.record(
    z.string(),
    z.object({
      status: z.literal("completed"),
      score: z.number(),
      maxScore: z.number().positive(),
      xpEarned: z.number().int().min(0),
      completedAt: z.string(),
    }),
  ),
  coursesCompleted: z.record(z.string(), z.string()),
  activities: z.array(
    z.object({
      kind: z.string(),
      xp: z.number(),
      meta: z.record(z.string(), z.unknown()),
      createdAt: z.string(),
    }),
  ),
  earnedBadgeIds: z.array(z.string()),
});

export function loadState(): PocketState {
  if (typeof window === "undefined") return createDefaultState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const fresh = memoryFallback ?? createDefaultState();
      saveState(fresh);
      return fresh;
    }
    const parsed = BackupSchema.safeParse(JSON.parse(raw));
    if (parsed.success) {
      memoryFallback = parsed.data;
      return parsed.data;
    }
  } catch {
    // mode privé ou localStorage inaccessible
  }
  if (!memoryFallback) memoryFallback = createDefaultState();
  return memoryFallback;
}

export function saveState(state: PocketState): void {
  memoryFallback = state;
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    window.localStorage.setItem("arena_theme", state.preferences.theme);
  } catch {
    // quota ou mode privé : le fallback mémoire reste actif pour la session
  }
}

export function toPocketUserView(user: PocketState["user"]): UserView {
  const lvl = levelFromXp(user.xp);
  return {
    id: "pocket-local",
    displayName: user.displayName,
    avatar: user.avatar,
    xp: user.xp,
    level: lvl.level,
    levelTitle: levelTitle(lvl.level),
    levelProgress: { current: lvl.current, needed: lvl.needed },
    streak: user.streak,
    bestStreak: user.bestStreak,
    createdAt: user.createdAt,
  };
}

export function buildCourseRuntimeView(course: PocketCourseDetail, state: PocketState): PocketRuntimeCourse {
  const freeBrowse = state.preferences.freeBrowse;
  let prevCompleted = true;
  let completed = 0;
  let total = 0;
  let firstAvailableId: string | null = null;

  const modules: PocketRuntimeModule[] = course.modules.map((mod) => {
    const steps: PocketRuntimeStep[] = mod.steps.map((step) => {
      total++;
      const progress = state.steps[step.id];
      let status: StepStatus;
      if (progress) {
        status = "completed";
        completed++;
      } else if (freeBrowse || prevCompleted) {
        status = "available";
        if (!firstAvailableId) firstAvailableId = step.id;
      } else {
        status = "locked";
      }
      prevCompleted = Boolean(progress);

      return {
        ...step,
        moduleId: mod.id,
        status,
        score: progress?.score ?? null,
        maxScore: progress?.maxScore ?? null,
        xpEarned: progress?.xpEarned ?? 0,
        completedAt: progress?.completedAt ?? null,
      };
    });

    return {
      id: mod.id,
      position: mod.position,
      title: mod.title,
      description: mod.description,
      emoji: mod.emoji,
      steps,
    };
  });

  const completedAt = completed === total && total > 0 ? (state.coursesCompleted[course.slug] ?? null) : null;

  return {
    ...course,
    completedAt,
    progress: { completed, total },
    nextStepId: firstAvailableId,
    modules,
  };
}

export function recordStepCompletion(
  state: PocketState,
  course: PocketCourseDetail,
  step: PocketStep,
  score: number,
  maxScore: number,
  options: { nowIsoStr?: string; today?: string } = {},
): { nextState: PocketState; reward: RewardView } {
  const now = options.nowIsoStr ?? new Date().toISOString();
  const today = options.today ?? todayIso();
  const safeMax = Math.max(1, maxScore);
  const safeScore = Math.max(0, Math.min(safeMax, score));

  const { xp, passed } = computeStepXp(step.type, safeScore, safeMax);
  const prevLevel = levelFromXp(state.user.xp).level;

  if (!passed) {
    return {
      nextState: state,
      reward: {
        xpGained: 0,
        coinsGained: 0,
        streakFrozen: false,
        firstCompletion: false,
        passed: false,
        user: toPocketUserView(state.user),
        levelUp: false,
        newBadges: [],
        nextStepId: null,
        courseCompleted: false,
      },
    };
  }

  const prevStep = state.steps[step.id];
  const firstCompletion = !prevStep;
  const xpGained = firstCompletion ? xp : 0;

  const prevRatio = prevStep ? prevStep.score / Math.max(1, prevStep.maxScore) : -1;
  const nextRatio = safeScore / safeMax;
  const keepScore = prevStep && prevRatio > nextRatio;

  const nextSteps: PocketState["steps"] = {
    ...state.steps,
    [step.id]: {
      status: "completed",
      score: keepScore ? prevStep.score : safeScore,
      maxScore: keepScore ? prevStep.maxScore : safeMax,
      xpEarned: prevStep ? prevStep.xpEarned : xpGained,
      completedAt: prevStep?.completedAt ?? now,
    },
  };

  const nextStreakVal = nextStreak(state.user.lastActiveDate, today, state.user.streak);
  const nextBestStreak = Math.max(state.user.bestStreak, nextStreakVal);
  const nextXp = state.user.xp + xpGained;
  const newLevel = levelFromXp(nextXp).level;
  const levelUp = newLevel > prevLevel;

  const nextUser: PocketState["user"] = {
    ...state.user,
    xp: nextXp,
    streak: nextStreakVal,
    bestStreak: nextBestStreak,
    lastActiveDate: today,
  };

  const flatSteps = course.modules.flatMap((m) => m.steps);
  const currentIdx = flatSteps.findIndex((s) => s.id === step.id);
  const nextStepId = currentIdx >= 0 && currentIdx + 1 < flatSteps.length ? flatSteps[currentIdx + 1].id : null;

  const allDone = flatSteps.length > 0 && flatSteps.every((s) => Boolean(nextSteps[s.id]));
  const newlyCompletedCourse = allDone && !state.coursesCompleted[course.slug];
  const nextCoursesCompleted = newlyCompletedCourse
    ? { ...state.coursesCompleted, [course.slug]: now }
    : state.coursesCompleted;

  const stepActivity: ActivityRow = {
    kind: firstCompletion ? "step_completed" : "step_replayed",
    xp: xpGained,
    meta: {
      type: step.type,
      gameKind: step.gameKind,
      passed: true,
      perfect: safeScore >= safeMax,
      courseSlug: course.slug,
      stepId: step.id,
    },
    createdAt: now,
  };

  const nextActivities: ActivityRow[] = newlyCompletedCourse
    ? [...state.activities, stepActivity, { kind: "course_completed", xp: 0, meta: { courseSlug: course.slug }, createdAt: now }]
    : [...state.activities, stepActivity];

  const stats = computeStats(nextActivities);
  const owned = new Set(state.earnedBadgeIds);
  const extras = {
    level: newLevel,
    bestStreak: nextBestStreak,
    cardsOwned: 0,
    legendaryOwned: 0,
    cosmeticsOwned: 0,
    festiveOwned: 0,
  };
  const unlockedDefs = OFFLINE_BADGES.filter((b) => !owned.has(b.id) && b.earned(stats, nextStreakVal, extras));
  const newBadges: BadgeView[] = unlockedDefs.map((b) => ({
    id: b.id,
    name: b.name,
    description: b.description,
    emoji: b.emoji,
    category: b.category,
    awardedAt: now,
  }));

  const nextState: PocketState = {
    ...state,
    user: nextUser,
    steps: nextSteps,
    coursesCompleted: nextCoursesCompleted,
    activities: nextActivities,
    earnedBadgeIds: [...state.earnedBadgeIds, ...unlockedDefs.map((b) => b.id)],
  };

  return {
    nextState,
    reward: {
      xpGained,
      coinsGained: 0,
      streakFrozen: false,
      firstCompletion,
      passed: true,
      user: toPocketUserView(nextUser),
      levelUp,
      newBadges,
      nextStepId,
      courseCompleted: newlyCompletedCourse,
    },
  };
}

export function exportBackup(state: PocketState): string {
  return JSON.stringify(state, null, 2);
}

export function importBackup(jsonText: string): { ok: true; state: PocketState } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    return { ok: false, error: "Le fichier sélectionné n'est pas un JSON valide." };
  }
  const parsed = BackupSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, error: "Ce fichier ne correspond pas à une sauvegarde Arena Pocket valide." };
  }
  return { ok: true, state: parsed.data };
}

export function getOfflineBadgeViews(state: PocketState): BadgeView[] {
  const earned = new Set(state.earnedBadgeIds);
  return OFFLINE_BADGES.map((b) => ({
    id: b.id,
    name: b.name,
    description: b.description,
    emoji: b.emoji,
    category: b.category,
    awardedAt: earned.has(b.id) ? state.user.createdAt : null,
  }));
}

export function updateCompanionPreference(state: PocketState, companion: CompanionId): PocketState {
  return { ...state, preferences: { ...state.preferences, companion } };
}

export function updateThemePreference(state: PocketState, theme: ThemeName): PocketState {
  return { ...state, preferences: { ...state.preferences, theme } };
}
