import { z } from "zod";
import type { CourseRow, Store } from "@arena/db/types";
import { CourseImportSchema, EXPORT_FORMAT, validateCourseImport, type CourseImportInput } from "@arena/domain/course-import";
import { nowIso } from "@arena/domain/clock";
import { planFromCourse } from "./publication";
import { HttpError } from "../server/http";

export { CourseImportSchema };
export const CourseCutoffSchema = z.object({ before: z.iso.date() });

/** Parcours complet (structure + contenus générés) dans un format portable, sans progression ni identifiants. */
export async function exportAdminCourse(store: Store, id: string) {
  const row = await findCourse(store, id);
  const course = await store.getCourse(row.userId, id);
  if (!course) throw new HttpError(404, "Parcours introuvable");
  const steps = await store.getCourseSteps(row.userId, id);
  const contents = new Map(steps.map((s) => [s.id, s.contentStatus === "ready" ? s.content : null]));
  const plan = planFromCourse(course);
  return {
    format: EXPORT_FORMAT,
    version: 1 as const,
    exportedAt: nowIso(),
    brief: course.brief,
    plan: {
      ...plan,
      modules: plan.modules.map((m, mi) => ({
        ...m,
        steps: m.steps.map((s, si) => ({ ...s, content: contents.get(course.modules[mi].steps[si].id) ?? null })),
      })),
    },
  };
}

/** Importe un parcours JSON dans l'espace de l'utilisateur ; en mode strict, refuse tout contenu manquant ou invalide. */
export async function importCourse(
  store: Store,
  userId: string,
  input: CourseImportInput,
  options: { requireComplete?: boolean } = {},
) {
  const report = validateCourseImport(input);
  if (!report.ok) {
    throw new HttpError(400, `Structure de parcours invalide : ${report.structureErrors.join(" ; ")}`);
  }
  if (options.requireComplete && (report.missing.length > 0 || report.invalid.length > 0)) {
    const parts: string[] = [];
    if (report.invalid.length) {
      parts.push(`${report.invalid.length} étape(s) au contenu invalide (${report.invalid.slice(0, 3).map((s) => `M${s.moduleIndex}.E${s.stepIndex} ${s.stepTitle}`).join(", ")})`);
    }
    if (report.missing.length) {
      parts.push(`${report.missing.length} étape(s) sans contenu (${report.missing.slice(0, 3).map((s) => `M${s.moduleIndex}.E${s.stepIndex} ${s.stepTitle}`).join(", ")})`);
    }
    throw new HttpError(422, `Parcours incomplet : ${parts.join(" ; ")}.`);
  }

  const plan = {
    ...report.data.plan,
    modules: report.data.plan.modules.map((m) => ({ ...m, steps: m.steps.map(({ content: _content, ...s }) => s) })),
  };
  const id = await store.createCourse(userId, report.data.brief, plan);
  const steps = await store.getCourseSteps(userId, id);
  for (const [i, step] of steps.entries()) {
    const parsed = report.parsedContents[i];
    if (parsed == null) continue;
    await store.setStepContent(step.id, "ready", parsed, null);
  }
  return {
    id,
    title: plan.title,
    steps: steps.length,
    contents: report.readySteps,
    missing: report.missing,
    invalid: report.invalid,
  };
}

/** Crée le parcours importé dans l'espace de l'administrateur ; les contenus invalides sont régénérés à la demande. */
export async function importAdminCourse(store: Store, userId: string, input: CourseImportInput) {
  return importCourse(store, userId, input, { requireComplete: false });
}

async function findCourse(store: Store, id: string) {
  const row = (await store.listAllCourses(null)).find((c) => c.id === id);
  if (!row) throw new HttpError(404, "Parcours introuvable");
  return row;
}

export async function launchAdminCourse(store: Store, userId: string, sourceId: string) {
  const row = await findCourse(store, sourceId);
  if (row.userId === userId) return { id: sourceId };
  const adoptionId = `admin:${sourceId}:${userId}`;
  const previous = await store.docGet<{ courseId: string }>("course_adoptions", adoptionId);
  if (previous && await store.getCourseRow(userId, previous.data.courseId)) return { id: previous.data.courseId };
  const course = await store.getCourse(row.userId, sourceId);
  if (!course) throw new HttpError(404, "Parcours introuvable");
  const id = await store.createCourse(userId, course.brief, planFromCourse(course));
  // Une copie de test ne peut pas être republiée comme un parcours original.
  await store.docPut("course_adoptions", adoptionId, { courseId: id, pubId: sourceId }, userId);
  return { id };
}

async function removeCourse(store: Store, row: CourseRow) {
  const adoptions = await store.docList<{ courseId: string }>("course_adoptions", { owner: row.userId, limit: null });
  if (!(await store.deleteCourse(row.userId, row.id))) throw new HttpError(404, "Parcours introuvable");
  await store.docDelete("course_pubs", row.id);
  for (const doc of adoptions) {
    if (doc.data.courseId === row.id) await store.docDelete("course_adoptions", doc.id);
  }
}

export async function deleteAdminCourse(store: Store, id: string) {
  await removeCourse(store, await findCourse(store, id));
  return { deleted: 1 };
}

export async function coursesBefore(store: Store, before: string) {
  const cutoff = Date.parse(`${before}T00:00:00.000Z`);
  return (await store.listAllCourses(null)).filter((c) => Date.parse(c.createdAt) < cutoff);
}

export async function purgeAdminCourses(store: Store, before: string) {
  const rows = await coursesBefore(store, before);
  let deleted = 0;
  for (const row of rows) {
    try {
      await removeCourse(store, row);
      deleted++;
    } catch (error) {
      console.error("[arena] purge des parcours interrompue", { deleted, courseId: row.id }, error);
      throw new HttpError(500, `Purge interrompue après ${deleted} suppression(s). Actualisez la liste avant de réessayer.`);
    }
  }
  return { deleted };
}
