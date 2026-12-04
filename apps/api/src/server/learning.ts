import { getAi } from "../ai";
import type { StepGenerationContext } from "../ai/prompts";
import { getProfile } from "../economy/wallet";
import { badgeViews, computeHeatmap, computeStats, computeStepXp, levelFromXp, levelTitle } from "@arena/domain/gamification";
import { emitEvent } from "../integrations/webhooks";
import type {
  BadgeView,
  Brief,
  CodeContent,
  LessonContent,
  MeView,
  PracticeReward,
  QuizContent,
  RewardView,
  StepView,
  UserView,
} from "@arena/domain/schemas";
import { toSummary } from "@arena/db/shared";
import type { StepRecord, UserRecord } from "@arena/db/types";
import type { RequestContext } from "./context";
import { HttpError } from "./http";
import { applyProgress, awardNewBadges } from "./progress";
import { logEvent } from "../http/request-context";

export function toUserView(user: UserRecord): UserView {
  const lvl = levelFromXp(user.xp);
  return {
    id: user.id,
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

/* ------------------------------------------------------------------ */
/* Parcours                                                            */
/* ------------------------------------------------------------------ */

export async function createCourse(ctx: RequestContext, brief: Brief, options: { generateAll?: boolean } = {}): Promise<{ id: string; newBadges: BadgeView[] }> {
  const plan = await getAi(ctx.llmMode).planCourse(brief);
  const id = await ctx.store.createCourse(ctx.user.id, brief, plan);
  await ctx.store.addActivity(ctx.user.id, "course_created", 0, { courseId: id, topic: brief.topic });
  const newBadges = await awardNewBadges(ctx, ctx.user);
  const steps = await ctx.store.getCourseSteps(ctx.user.id, id);
  if (options.generateAll) void generateAllSteps(ctx, steps);
  // Pré-génère la première étape pour qu'elle soit prête à l'ouverture.
  else if (steps[0]) void ensureStepContent(ctx, steps[0]).catch(() => undefined);
  return { id, newBadges };
}

/** Génère tout le parcours en arrière-plan : les leçons d'abord (les autres étapes s'appuient sur elles), puis le reste. */
async function generateAllSteps(ctx: RequestContext, steps: StepRecord[]) {
  const run = async (batch: StepRecord[]) => {
    const queue = [...batch];
    await Promise.all(
      Array.from({ length: 3 }, async () => {
        for (let step = queue.shift(); step; step = queue.shift()) await ensureStepContent(ctx, step).catch(() => undefined);
      }),
    );
  };
  await run(steps.filter((s) => s.type === "lesson"));
  await run(steps.filter((s) => s.type !== "lesson"));
}

/* ------------------------------------------------------------------ */
/* Génération des étapes                                               */
/* ------------------------------------------------------------------ */

const globalForGen = globalThis as unknown as { __arenaInflight?: Map<string, Promise<void>> };
const inflight = (globalForGen.__arenaInflight ??= new Map());

function digestLesson(title: string, lesson: LessonContent, full: boolean): string {
  if (!full) return `### ${title}\n${lesson.keyTakeaways.map((k) => `- ${k}`).join("\n")}`;
  return `### ${title}\n${lesson.sections.map((s) => `#### ${s.title}\n${s.markdown}`).join("\n")}\nÀ retenir : ${lesson.keyTakeaways.join(" ; ")}`;
}

async function buildGenerationContext(ctx: RequestContext, step: StepRecord): Promise<StepGenerationContext> {
  const course = await ctx.store.getCourse(ctx.user.id, step.courseId);
  if (!course) throw new HttpError(404, "Parcours introuvable");
  const steps = await ctx.store.getCourseSteps(ctx.user.id, step.courseId);
  const moduleView = course.modules.find((m) => m.id === step.moduleId)!;
  const lastPosition = Math.max(...steps.map((s) => s.position));

  let lessonsDigest = "";
  if (step.type !== "lesson") {
    const isBoss = step.type === "boss";
    const lessons = steps.filter(
      (s) => s.type === "lesson" && s.contentStatus === "ready" && s.content && (isBoss || s.moduleId === step.moduleId) && s.position < step.position,
    );
    lessonsDigest = lessons
      .map((s) => digestLesson(s.title, s.content as LessonContent, !isBoss))
      .join("\n\n")
      .slice(0, 14000);
  }

  return {
    brief: course.brief,
    course: { title: course.title, description: course.description, skills: course.skills },
    outline: course.modules.map((m) => ({ title: m.title, steps: m.steps.map((s) => ({ title: s.title, type: s.type })) })),
    module: { title: moduleView.title, description: moduleView.description, position: moduleView.position },
    step: {
      title: step.title,
      summary: step.summary,
      type: step.type,
      gameKind: step.gameKind,
      position: step.position,
      isLastOfCourse: step.position === lastPosition,
    },
    previousSteps: moduleView.steps.filter((s) => s.position < step.position).map((s) => ({ title: s.title, summary: s.summary, type: s.type })),
    lessonsDigest,
  };
}

/** Génère le contenu d'une étape à la demande ; les appels concurrents sur la même étape partagent la même génération. */
export async function ensureStepContent(ctx: RequestContext, step: StepRecord, force = false): Promise<StepRecord> {
  if (!force && step.contentStatus === "ready" && step.content && !inflight.has(step.id)) return step;
  let pending = inflight.get(step.id);
  if (!pending) {
    pending = (async () => {
      const startedAt = performance.now();
      const metadata = { stepId: step.id, courseId: step.courseId, stepType: step.type, llmMode: ctx.llmMode };
      logEvent("info", "arena.step_generation.started", metadata);
      try {
        await ctx.store.setStepContent(step.id, "generating", undefined, null);
        const genCtx = await buildGenerationContext(ctx, step);
        const content = await getAi(ctx.llmMode).generateStep(genCtx);
        await ctx.store.setStepContent(step.id, "ready", content, null);
        logEvent("info", "arena.step_generation.completed", { ...metadata, durationMs: Math.round(performance.now() - startedAt) });
      } catch (error) {
        logEvent("error", "arena.step_generation.failed", {
          ...metadata, durationMs: Math.round(performance.now() - startedAt), errorType: error instanceof Error ? error.name : "UnknownError",
        });
        const message = error instanceof Error ? error.message : "Génération impossible";
        await ctx.store.setStepContent(step.id, step.content ? "ready" : "error", undefined, message.slice(0, 1000));
        throw error;
      } finally {
        inflight.delete(step.id);
      }
    })();
    inflight.set(step.id, pending);
  }
  await pending;
  return (await ctx.store.getStep(ctx.user.id, step.id)) ?? step;
}

export async function getStepView(ctx: RequestContext, stepId: string, options: { regenerate?: boolean } = {}): Promise<StepView> {
  const step = await ctx.store.getStep(ctx.user.id, stepId);
  if (!step) throw new HttpError(404, "Étape introuvable");
  if (step.status === "locked") throw new HttpError(403, "Cette étape est encore verrouillée : termine les précédentes d'abord !");

  let current = step;
  let contentError: string | null = null;
  try {
    current = await ensureStepContent(ctx, step, options.regenerate);
  } catch (error) {
    contentError = error instanceof Error ? error.message : "Génération impossible";
    current = (await ctx.store.getStep(ctx.user.id, stepId)) ?? step;
  }

  const course = await ctx.store.getCourseRow(ctx.user.id, step.courseId);
  const module = await ctx.store.getModule(step.moduleId);
  const steps = await ctx.store.getCourseSteps(ctx.user.id, step.courseId);
  if (!course || !module) throw new HttpError(404, "Parcours introuvable");
  const prev = steps.find((s) => s.position === step.position - 1) ?? null;
  const next = steps.find((s) => s.position === step.position + 1) ?? null;

  return {
    step: toSummary(current),
    module: { id: module.id, title: module.title, emoji: module.emoji, position: module.position },
    course: { id: course.id, title: course.title, emoji: course.emoji, color: course.color, isTechnical: course.brief.isTechnical, codeLanguage: course.brief.codeLanguage },
    content: current.contentStatus === "ready" ? current.content : null,
    contentError: current.contentStatus === "ready" ? null : contentError ?? current.contentError,
    prevStepId: prev?.id ?? null,
    nextStepId: next?.id ?? null,
    totalSteps: steps.length,
  };
}

/** Prépare l'étape suivante en arrière-plan pendant que l'apprenant travaille sur l'étape courante. */
export async function prefetchStep(ctx: RequestContext, stepId: string): Promise<void> {
  const step = await ctx.store.getStep(ctx.user.id, stepId);
  if (!step || (step.contentStatus === "ready" && step.content)) return;
  await ensureStepContent(ctx, step).catch(() => undefined);
}

/* ------------------------------------------------------------------ */
/* Progression & récompenses                                           */
/* ------------------------------------------------------------------ */

export async function completeStep(ctx: RequestContext, stepId: string, input: { score: number; maxScore: number }): Promise<RewardView> {
  const step = await ctx.store.getStep(ctx.user.id, stepId);
  if (!step) throw new HttpError(404, "Étape introuvable");
  if (step.status === "locked") throw new HttpError(403, "Étape verrouillée");

  const score = Math.min(input.score, input.maxScore);
  const { xp, passed, ratio } = computeStepXp(step.type, score, input.maxScore);
  const result = await ctx.store.completeStep(ctx.user.id, stepId, { score, maxScore: input.maxScore, xp, passed });
  const xpGained = result.firstCompletion ? xp : 0;
  let outcome: Awaited<ReturnType<typeof applyProgress>> | null = null;

  if (passed) {
    outcome = await applyProgress(ctx, {
      xp: xpGained,
      activity: {
        kind: result.firstCompletion ? "step_completed" : "step_replayed",
        meta: { type: step.type, gameKind: step.gameKind, perfect: ratio === 1, passed, courseId: step.courseId },
      },
      extraCoins: result.courseCompleted ? 100 : 0,
      reason: result.courseCompleted ? "Parcours terminé" : `Étape : ${step.title}`,
    });
    if (result.courseCompleted) {
      await ctx.store.addActivity(ctx.user.id, "course_completed", 0, { courseId: step.courseId });
      const course = await ctx.store.getCourseRow(ctx.user.id, step.courseId);
      if (course && (await getProfile(ctx.store, ctx.user.id)).shareAchievements) {
        emitEvent({
          type: "course.completed",
          title: `🎓 ${ctx.user.avatar} ${ctx.user.displayName} termine le parcours « ${course.title} »`,
          text: `${course.tagline}`,
          data: { userId: ctx.user.id, courseId: course.id },
        });
      }
    }
  }

  return {
    xpGained,
    coinsGained: outcome?.coinsGained ?? 0,
    streakFrozen: outcome?.streakFrozen ?? false,
    firstCompletion: result.firstCompletion,
    passed,
    user: toUserView(ctx.user),
    levelUp: outcome?.levelUp ?? false,
    newBadges: outcome?.newBadges ?? (await awardNewBadges(ctx, ctx.user)),
    nextStepId: passed ? result.nextStepId : null,
    courseCompleted: result.courseCompleted,
  };
}

export async function getMe(ctx: RequestContext): Promise<MeView> {
  const [activity, owned] = await Promise.all([ctx.store.listActivity(ctx.user.id), ctx.store.listBadges(ctx.user.id)]);
  return {
    user: toUserView(ctx.user),
    stats: computeStats(activity),
    badges: badgeViews(owned),
    heatmap: computeHeatmap(activity),
  };
}

export async function recordTutorQuestion(ctx: RequestContext): Promise<void> {
  await ctx.store.addActivity(ctx.user.id, "tutor_question", 0, {});
  await awardNewBadges(ctx, ctx.user);
}

/** Crédite l'XP d'une activité d'entraînement ou de jeu (série, gemmes, badges inclus). */
export async function grantXp(ctx: RequestContext, kind: string, xp: number, meta: Record<string, unknown>, extraCoins = 0): Promise<PracticeReward> {
  const outcome = await applyProgress(ctx, { xp, activity: { kind, meta }, extraCoins, reason: REWARD_REASONS[kind] ?? "Activité" });
  return { xpGained: xp, coinsGained: outcome.coinsGained, user: toUserView(outcome.user), levelUp: outcome.levelUp, newBadges: outcome.newBadges };
}

const REWARD_REASONS: Record<string, string> = {
  review_completed: "Revue de merge request",
  scenario_completed: "Mise en situation",
  arena_challenge: "Défi de l'arène",
  arena_room: "Salle en direct",
  table_completed: "Table du Savoir",
  card_battle: "Duel de concepts",
  card_mastered: "Maîtrise d'une carte",
};

/* ------------------------------------------------------------------ */
/* Code & tuteur                                                       */
/* ------------------------------------------------------------------ */

export async function getCodeExercise(ctx: RequestContext, stepId: string): Promise<{ exercise: CodeContent; brief: Brief }> {
  const step = await ctx.store.getStep(ctx.user.id, stepId);
  if (!step || step.type !== "code" || step.contentStatus !== "ready" || !step.content) throw new HttpError(404, "Exercice introuvable");
  if (step.status === "locked") throw new HttpError(403, "Étape verrouillée");
  const course = await ctx.store.getCourseRow(ctx.user.id, step.courseId);
  if (!course) throw new HttpError(404, "Parcours introuvable");
  return { exercise: step.content as CodeContent, brief: course.brief };
}

export async function buildTutorContext(ctx: RequestContext, input: { stepId?: string; courseId?: string }): Promise<{ context: string; language: string }> {
  if (input.stepId) {
    const step = await ctx.store.getStep(ctx.user.id, input.stepId);
    if (step) {
      const course = await ctx.store.getCourseRow(ctx.user.id, step.courseId);
      let detail = "";
      if (step.contentStatus === "ready" && step.content) {
        if (step.type === "lesson") detail = digestLesson(step.title, step.content as LessonContent, true);
        else if (step.type === "quiz" || step.type === "boss")
          detail = `Questions du quiz (ne donne pas directement les réponses) :\n${(step.content as QuizContent).questions.map((q) => `- ${q.question}`).join("\n")}`;
        else if (step.type === "code") {
          const code = step.content as CodeContent;
          detail = `Exercice de code (${code.language}) :\n${code.mission}\nIndices disponibles : ${code.hints.join(" | ")}`;
        } else detail = JSON.stringify(step.content).slice(0, 3000);
      }
      return {
        context: `Parcours : ${course?.title ?? ""} (sujet : ${course?.topic ?? ""}, niveau : ${course?.brief.level ?? ""})\nÉtape en cours : ${step.title} [${step.type}] — ${step.summary}\n${detail}`.slice(0, 9000),
        language: course?.brief.language ?? "français",
      };
    }
  }
  if (input.courseId) {
    const course = await ctx.store.getCourse(ctx.user.id, input.courseId);
    if (course) {
      return {
        context: `Parcours : ${course.title} (sujet : ${course.topic}, niveau : ${course.brief.level})\nObjectif : ${course.brief.goal}\nModules : ${course.modules.map((m) => m.title).join(" ; ")}`,
        language: course.brief.language,
      };
    }
  }
  return { context: "Aucun parcours sélectionné : l'apprenant explore Arena.", language: "français" };
}
