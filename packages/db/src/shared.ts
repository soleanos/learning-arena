import type { CoursePlan, CourseCardView, CourseView, ModuleView, StepSummary } from "@arena/domain/schemas";
import type { CourseRow, ModuleRow, StepRecord } from "./types";

export function toSummary(step: StepRecord): StepSummary {
  return {
    id: step.id,
    moduleId: step.moduleId,
    position: step.position,
    type: step.type,
    gameKind: step.gameKind,
    title: step.title,
    summary: step.summary,
    status: step.status,
    contentStatus: step.contentStatus,
    score: step.score,
    maxScore: step.maxScore,
    xpEarned: step.xpEarned,
    completedAt: step.completedAt,
  };
}

export function buildCard(course: CourseRow, steps: Pick<StepRecord, "id" | "status" | "position">[]): CourseCardView {
  const sorted = [...steps].sort((a, b) => a.position - b.position);
  const next = sorted.find((s) => s.status === "available") ?? null;
  return {
    id: course.id,
    topic: course.topic,
    title: course.title,
    tagline: course.tagline,
    emoji: course.emoji,
    color: course.color,
    level: course.brief.level,
    createdAt: course.createdAt,
    completedAt: course.completedAt,
    progress: { completed: sorted.filter((s) => s.status === "completed").length, total: sorted.length },
    nextStepId: next?.id ?? null,
  };
}

export function buildCourseView(course: CourseRow, modules: ModuleRow[], steps: StepRecord[]): CourseView {
  const moduleViews: ModuleView[] = [...modules]
    .sort((a, b) => a.position - b.position)
    .map((m) => ({
      id: m.id,
      position: m.position,
      title: m.title,
      description: m.description,
      emoji: m.emoji,
      steps: steps.filter((s) => s.moduleId === m.id).sort((a, b) => a.position - b.position).map(toSummary),
    }));
  return {
    ...buildCard(course, steps),
    description: course.description,
    brief: course.brief,
    skills: course.skills,
    estimatedMinutes: course.estimatedMinutes,
    modules: moduleViews,
  };
}

/** Aplatit un plan en modules + étapes ordonnées (positions globales), seule la 1re étape est ouverte. */
export function flattenPlan(courseId: string, plan: CoursePlan, newId: () => string) {
  const modules: ModuleRow[] = [];
  const steps: StepRecord[] = [];
  let position = 0;
  plan.modules.forEach((m, mi) => {
    const moduleId = newId();
    modules.push({ id: moduleId, courseId, position: mi, title: m.title, description: m.description, emoji: m.emoji });
    for (const s of m.steps) {
      steps.push({
        id: newId(),
        courseId,
        moduleId,
        position,
        type: s.type,
        gameKind: s.type === "game" ? s.gameKind ?? "memory" : null,
        title: s.title,
        summary: s.summary,
        status: position === 0 ? "available" : "locked",
        contentStatus: "pending",
        content: null,
        contentError: null,
        score: null,
        maxScore: null,
        xpEarned: 0,
        completedAt: null,
      });
      position++;
    }
  });
  return { modules, steps };
}
