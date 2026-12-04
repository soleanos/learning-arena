import { z } from "zod";
import { credit } from "../economy/wallet";
import { emitEvent } from "../integrations/webhooks";
import type { Brief, CourseColor, CoursePlan, CourseView, Level } from "@arena/domain/schemas";
import type { RequestContext } from "../server/context";
import { HttpError } from "../server/http";
import type { CourseRow, Store } from "@arena/db/types";
import { nowIso } from "@arena/domain/clock";
import type { PublicationStatus, PublicCourseView, SimilarCourse, AdminCourseRow } from "@arena/domain/views";
export type { PublicationStatus, PublicCourseView, SimilarCourse, AdminCourseRow } from "@arena/domain/views";

/** private : jamais proposé ; pending : en attente de revue ; public : visible par tous ; rejected : refusé ; withdrawn : retiré par un admin. */

export interface CoursePublication {
  courseId: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  status: Exclude<PublicationStatus, "private">;
  topic: string;
  title: string;
  tagline: string;
  description: string;
  emoji: string;
  color: CourseColor;
  level: Level;
  skills: string[];
  estimatedMinutes: number;
  moduleCount: number;
  stepCount: number;
  brief: Brief;
  plan: CoursePlan;
  message: string | null;
  note: string | null;
  requestedAt: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  uses: number;
}

const COLLECTION = "course_pubs";
const ADOPTIONS = "course_adoptions";
export const PUBLISH_REWARD = 150;
export const ADOPTION_REWARD = 10;

export const PublicationRequestSchema = z.object({ message: z.string().trim().max(400).optional() });
export const ReviewSchema = z.object({ decision: z.enum(["approve", "reject", "withdraw"]), note: z.string().trim().max(400).optional() });
export const SimilarRequestSchema = z.object({ topic: z.string().trim().min(2).max(200) });

/* ------------------------------------------------------------------ */
/* Similarité de sujet                                                 */
/* ------------------------------------------------------------------ */

const STOP_WORDS = new Set(
  (
    "a au aux avec ce ces dans de des du en et je j la le les l d un une pour par sur sous mon ma mes ton ta tes son sa ses notre votre leur qui que quoi " +
    "veux voudrais souhaite aimerais apprendre comprendre maitriser decouvrir initiation introduction intro bases base debuter debutant debutants avance avances " +
    "intermediaire cours parcours formation guide tout tous toute toutes comment faire mieux bien niveau contexte professionnel professionnelle pratique pratiques " +
    "entreprise metier travail usage utiliser the of to and for with in on my learn learning understand basics beginner beginners advanced course how"
  ).split(" "),
);

/** Normalise un texte en mots-clés comparables (minuscules, sans accents, mots vides retirés, pluriels simples). */
export function subjectTokens(text: string): Set<string> {
  const words = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/c\+\+/g, "cpp")
    .replace(/c#/g, "csharp")
    .replace(/\.net\b/g, "dotnet")
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w))
    .map((w) => (w.length > 4 && /[sx]$/.test(w) ? w.slice(0, -1) : w));
  return new Set(words);
}

/**
 * Score 0..1 et verdict « même sujet » : les mots-clés de la demande doivent être couverts à 75 % par le parcours candidat
 * (sujet, titre, compétences) et proches de son sujet (Dice ≥ 0,5). « Java » ne correspond donc pas à « JavaScript »,
 * ni « Python pour la data science » à un parcours « Python » généraliste.
 */
export function subjectMatch(query: string, candidate: { topic: string; title: string; skills?: string[] }): { score: number; same: boolean } {
  const q = subjectTokens(query);
  if (q.size === 0) return { score: 0, same: false };
  const t = subjectTokens(candidate.topic);
  const k = new Set([...t, ...subjectTokens(candidate.title), ...subjectTokens((candidate.skills ?? []).join(" "))]);
  const covered = [...q].filter((w) => k.has(w)).length / q.size;
  const shared = [...q].filter((w) => t.has(w)).length;
  const dice = t.size ? (2 * shared) / (q.size + t.size) : 0;
  const score = Math.round((0.6 * covered + 0.4 * dice) * 100) / 100;
  return { score, same: covered >= 0.75 && dice >= 0.5 };
}

/* ------------------------------------------------------------------ */
/* Vues                                                                */
/* ------------------------------------------------------------------ */

export function planFromCourse(course: CourseView): CoursePlan {
  return {
    title: course.title,
    tagline: course.tagline,
    description: course.description,
    emoji: course.emoji,
    color: course.color,
    skills: course.skills,
    estimatedMinutes: course.estimatedMinutes,
    modules: course.modules.map((m) => ({
      title: m.title,
      description: m.description,
      emoji: m.emoji,
      steps: m.steps.map((s) => ({ type: s.type, title: s.title, summary: s.summary, gameKind: s.gameKind })),
    })),
  };
}

function publicView(p: CoursePublication): PublicCourseView {
  return {
    id: p.courseId,
    topic: p.topic,
    title: p.title,
    tagline: p.tagline,
    description: p.description,
    emoji: p.emoji,
    color: p.color,
    level: p.level,
    skills: p.skills,
    estimatedMinutes: p.estimatedMinutes,
    moduleCount: p.moduleCount,
    stepCount: p.stepCount,
    author: { name: p.authorName, avatar: p.authorAvatar },
    publishedAt: p.reviewedAt,
    uses: p.uses,
    modules: p.plan.modules.map((m) => ({ title: m.title, emoji: m.emoji, steps: m.steps.length })),
  };
}

async function snapshot(store: Store, ownerId: string, courseId: string, previous: CoursePublication | null): Promise<CoursePublication> {
  const course = await store.getCourse(ownerId, courseId);
  if (!course) throw new HttpError(404, "Parcours introuvable");
  const author = await store.getUser(ownerId);
  const plan = planFromCourse(course);
  return {
    courseId,
    authorId: ownerId,
    authorName: author?.displayName ?? "Anonyme",
    authorAvatar: author?.avatar ?? "🦊",
    status: previous?.status ?? "pending",
    topic: course.topic,
    title: course.title,
    tagline: course.tagline,
    description: course.description,
    emoji: course.emoji,
    color: course.color,
    level: course.level,
    skills: course.skills,
    estimatedMinutes: course.estimatedMinutes,
    moduleCount: plan.modules.length,
    stepCount: plan.modules.reduce((s, m) => s + m.steps.length, 0),
    brief: course.brief,
    plan,
    message: previous?.message ?? null,
    note: previous?.note ?? null,
    requestedAt: previous?.requestedAt ?? null,
    reviewedAt: previous?.reviewedAt ?? null,
    reviewedBy: previous?.reviewedBy ?? null,
    uses: previous?.uses ?? 0,
  };
}

async function getPublication(store: Store, courseId: string) {
  return (await store.docGet<CoursePublication>(COLLECTION, courseId))?.data ?? null;
}

/* ------------------------------------------------------------------ */
/* Apprenant                                                           */
/* ------------------------------------------------------------------ */

export async function publicationStatus(ctx: RequestContext, courseId: string): Promise<{ status: PublicationStatus; note: string | null; adoptedFrom: string | null; uses: number }> {
  const course = await ctx.store.getCourseRow(ctx.user.id, courseId);
  if (!course) throw new HttpError(404, "Parcours introuvable");
  const [pub, origin] = await Promise.all([getPublication(ctx.store, courseId), ctx.store.docFind<{ courseId: string; pubId: string }>(ADOPTIONS, { courseId }, 1)]);
  return { status: pub && pub.authorId === ctx.user.id ? pub.status : "private", note: pub?.note ?? null, adoptedFrom: origin[0]?.data.pubId ?? null, uses: pub?.uses ?? 0 };
}

/** L'auteur propose son parcours : il passe « en attente » et les administrateurs sont notifiés. */
export async function requestPublication(ctx: RequestContext, courseId: string, message: string | null) {
  const course = await ctx.store.getCourseRow(ctx.user.id, courseId);
  if (!course) throw new HttpError(404, "Parcours introuvable");
  const origin = await ctx.store.docFind(ADOPTIONS, { courseId }, 1);
  if (origin.length) throw new HttpError(409, "Ce parcours est une copie et ne peut pas être republié.");
  const previous = await getPublication(ctx.store, courseId);
  if (previous?.status === "public") throw new HttpError(409, "Ce parcours est déjà public.");
  if (previous?.status === "pending") return { status: "pending" as const };
  const pub = await snapshot(ctx.store, ctx.user.id, courseId, previous);
  await ctx.store.docPut<CoursePublication>(
    COLLECTION,
    courseId,
    { ...pub, status: "pending", message, note: null, requestedAt: nowIso(), reviewedAt: null, reviewedBy: null },
    ctx.user.id,
  );
  emitEvent({
    type: "course.publish_requested",
    title: `📬 ${ctx.user.avatar} ${ctx.user.displayName} propose le parcours « ${pub.title} » à la publication`,
    text: message ? `« ${message} »` : `${pub.moduleCount} modules · ${pub.stepCount} étapes · sujet : ${pub.topic}`,
    data: { courseId, userId: ctx.user.id },
  });
  return { status: "pending" as const };
}

export async function listPublicCourses(store: Store, query?: string): Promise<PublicCourseView[]> {
  const docs = await store.docFind<CoursePublication>(COLLECTION, { status: "public" }, 500);
  const all = docs.map((d) => d.data);
  const q = query?.trim();
  const ranked = q
    ? all
        .map((p) => ({ p, s: subjectMatch(q, p).score }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s)
        .map((x) => x.p)
    : all.sort((a, b) => b.uses - a.uses || (b.reviewedAt ?? "").localeCompare(a.reviewedAt ?? ""));
  return ranked.map(publicView);
}

/** Parcours existants sur le même sujet (publics et personnels), à proposer avant d'en générer un nouveau. */
export async function findSimilarCourses(ctx: RequestContext, topic: string): Promise<SimilarCourse[]> {
  const [pubs, mine, adoptions] = await Promise.all([
    ctx.store.docFind<CoursePublication>(COLLECTION, { status: "public" }, 500),
    ctx.store.listCourses(ctx.user.id),
    ctx.store.docList<{ courseId: string; pubId: string }>(ADOPTIONS, { owner: ctx.user.id, limit: 500 }),
  ]);
  const adopted = new Set(adoptions.map((a) => a.data.pubId));
  const mineIds = new Set(mine.map((c) => c.id));
  const results: SimilarCourse[] = [];
  for (const c of mine) {
    const m = subjectMatch(topic, { topic: c.topic, title: c.title });
    if (m.same) results.push({ kind: "mine", id: c.id, title: c.title, topic: c.topic, emoji: c.emoji, level: c.level, score: m.score, author: null, uses: 0, stepCount: c.progress.total });
  }
  for (const { data: p } of pubs) {
    if (mineIds.has(p.courseId) || adopted.has(p.courseId)) continue;
    const m = subjectMatch(topic, p);
    if (m.same) results.push({ kind: "public", id: p.courseId, title: p.title, topic: p.topic, emoji: p.emoji, level: p.level, score: m.score, author: p.authorName, uses: p.uses, stepCount: p.stepCount });
  }
  return results.sort((a, b) => b.score - a.score || b.uses - a.uses).slice(0, 5);
}

/** Copie personnelle d'un parcours public (plan identique, progression propre, aucun appel IA de planification). */
export async function adoptPublicCourse(ctx: RequestContext, pubId: string): Promise<{ id: string; existing: boolean }> {
  const pub = await getPublication(ctx.store, pubId);
  if (!pub || pub.status !== "public") throw new HttpError(404, "Parcours public introuvable");
  if (pub.authorId === ctx.user.id && (await ctx.store.getCourseRow(ctx.user.id, pubId))) return { id: pubId, existing: true };
  const adoptionId = `${pubId}:${ctx.user.id}`;
  const previous = await ctx.store.docGet<{ courseId: string; pubId: string }>(ADOPTIONS, adoptionId);
  if (previous && (await ctx.store.getCourseRow(ctx.user.id, previous.data.courseId))) return { id: previous.data.courseId, existing: true };

  const id = await ctx.store.createCourse(ctx.user.id, pub.brief, pub.plan);
  await ctx.store.docPut(ADOPTIONS, adoptionId, { courseId: id, pubId }, ctx.user.id);
  await ctx.store.addActivity(ctx.user.id, "course_created", 0, { courseId: id, topic: pub.topic, adoptedFrom: pubId });
  if (!previous) {
    await ctx.store.atomic(async (tx) => {
      const doc = await tx.get<CoursePublication>(COLLECTION, pubId);
      if (doc) await tx.put(COLLECTION, pubId, { ...doc.data, uses: doc.data.uses + 1 }, doc.owner);
    });
    if (pub.authorId !== ctx.user.id) await credit(ctx.store, pub.authorId, ADOPTION_REWARD, `Votre parcours « ${pub.title} » a été suivi`, pubId, `course-use:${adoptionId}`).catch(() => undefined);
  }
  return { id, existing: false };
}

/* ------------------------------------------------------------------ */
/* Administration                                                      */
/* ------------------------------------------------------------------ */

export async function listCoursesForAdmin(store: Store, filter: "all" | PublicationStatus = "all"): Promise<{ courses: AdminCourseRow[]; pending: number }> {
  const [rows, pubs, adoptions] = await Promise.all([
    store.listAllCourses(null),
    store.docList<CoursePublication>(COLLECTION, { limit: null }),
    store.docList<{ courseId: string }>(ADOPTIONS, { limit: null }),
  ]);
  const byId = new Map(pubs.map((d) => [d.id, d.data]));
  const adoptedIds = new Set(adoptions.map((a) => a.data.courseId));
  const owners = new Map((await store.listUsers([...new Set(rows.map((r) => r.userId))])).map((u) => [u.id, u]));
  const courses = rows.map((r: CourseRow): AdminCourseRow => {
    const pub = byId.get(r.id);
    const owner = owners.get(r.userId);
    return {
      id: r.id,
      ownerId: r.userId,
      ownerName: owner?.displayName ?? "Anonyme",
      ownerAvatar: owner?.avatar ?? "🦊",
      title: r.title,
      topic: r.topic,
      emoji: r.emoji,
      level: r.brief.level,
      createdAt: r.createdAt,
      status: pub?.status ?? "private",
      message: pub?.message ?? null,
      note: pub?.note ?? null,
      requestedAt: pub?.requestedAt ?? null,
      reviewedAt: pub?.reviewedAt ?? null,
      uses: pub?.uses ?? 0,
      adopted: adoptedIds.has(r.id),
    };
  });
  const order: Record<PublicationStatus, number> = { pending: 0, public: 1, private: 2, rejected: 3, withdrawn: 4 };
  return {
    pending: courses.filter((c) => c.status === "pending").length,
    courses: courses
      .filter((c) => filter === "all" || c.status === filter)
      .sort((a, b) => order[a.status] - order[b.status] || (b.requestedAt ?? b.createdAt).localeCompare(a.requestedAt ?? a.createdAt)),
  };
}

export async function pendingPublicationCount(store: Store): Promise<number> {
  return (await store.docFind(COLLECTION, { status: "pending" }, 500)).length;
}

async function findOwner(store: Store, courseId: string): Promise<string> {
  const pub = await getPublication(store, courseId);
  if (pub) return pub.authorId;
  const row = (await store.listAllCourses(null)).find((r) => r.id === courseId);
  if (!row) throw new HttpError(404, "Parcours introuvable");
  return row.userId;
}

/** Plan complet d'un parcours (modules et étapes) pour la revue administrateur. */
export async function getCourseForAdmin(store: Store, courseId: string) {
  const ownerId = await findOwner(store, courseId);
  const [course, pub] = await Promise.all([store.getCourse(ownerId, courseId), getPublication(store, courseId)]);
  const plan = course ? planFromCourse(course) : pub?.plan;
  if (!plan) throw new HttpError(404, "Parcours introuvable");
  return {
    id: courseId,
    status: pub?.status ?? ("private" as PublicationStatus),
    title: plan.title,
    tagline: plan.tagline,
    description: plan.description,
    emoji: plan.emoji,
    topic: course?.topic ?? pub?.topic ?? "",
    level: course?.level ?? pub?.level ?? "debutant",
    goal: course?.brief.goal ?? pub?.brief.goal ?? "",
    skills: plan.skills,
    modules: plan.modules,
    message: pub?.message ?? null,
  };
}

/** Décision d'un administrateur : publier (avec ou sans demande préalable), refuser ou retirer un parcours public. */
export async function reviewCourse(store: Store, courseId: string, decision: "approve" | "reject" | "withdraw", note: string | null, reviewer: string) {
  const ownerId = await findOwner(store, courseId);
  const previous = await getPublication(store, courseId);
  const now = nowIso();
  if (decision === "approve") {
    const origin = await store.docFind(ADOPTIONS, { courseId }, 1);
    if (origin.length) throw new HttpError(409, "Ce parcours est une copie et ne peut pas être republié.");
    const base = await snapshot(store, ownerId, courseId, previous);
    const pub: CoursePublication = { ...base, status: "public", note, reviewedAt: now, reviewedBy: reviewer, requestedAt: base.requestedAt ?? now };
    await store.docPut(COLLECTION, courseId, pub, ownerId);
    if (previous?.status !== "public") {
      await credit(store, ownerId, PUBLISH_REWARD, `Parcours publié : ${pub.title}`, courseId, `course-pub:${courseId}`).catch(() => undefined);
      await store.addActivity(ownerId, "course_published", 0, { courseId });
      emitEvent({
        type: "course.published",
        title: `📚 Nouveau parcours public : ${pub.emoji} « ${pub.title} »`,
        text: `Proposé par ${pub.authorAvatar} ${pub.authorName} · ${pub.moduleCount} modules · ${pub.stepCount} étapes`,
        data: { courseId, userId: ownerId },
      });
    }
    return { status: "public" as const };
  }
  if (!previous) throw new HttpError(409, "Ce parcours n'a pas été proposé à la publication.");
  if (decision === "reject" && previous.status !== "pending") throw new HttpError(409, "Seule une demande en attente peut être refusée.");
  if (decision === "withdraw" && previous.status !== "public") throw new HttpError(409, "Seul un parcours public peut être retiré.");
  const status = decision === "reject" ? ("rejected" as const) : ("withdrawn" as const);
  await store.docPut<CoursePublication>(COLLECTION, courseId, { ...previous, status, note, reviewedAt: now, reviewedBy: reviewer }, ownerId);
  return { status };
}
