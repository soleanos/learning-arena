import { randomUUID } from "node:crypto";
import type { ActivityRow } from "@arena/domain/gamification";
import type { Brief, ContentStatus, CoursePlan } from "@arena/domain/schemas";
import { buildCard, buildCourseView, flattenPlan } from "./shared";
import { resetProgressDocument } from "./reset";
import type { CompletionResult, CourseRow, Doc, DocTx, LeaderboardRow, ModuleRow, PracticeKind, PracticeRecord, StepRecord, Store, UserRecord } from "./types";
import { nowIso } from "@arena/domain/clock";

interface MemoryData {
  users: Map<string, UserRecord>;
  courses: Map<string, CourseRow>;
  modules: Map<string, ModuleRow>;
  steps: Map<string, StepRecord>;
  badges: Map<string, Map<string, string>>;
  activity: Map<string, ActivityRow[]>;
  practice: Map<string, PracticeRecord>;
  docs: Map<string, Doc>;
}

const globalForMemory = globalThis as unknown as { __arenaMemory?: MemoryData };

function data(): MemoryData {
  globalForMemory.__arenaMemory ??= {
    users: new Map(),
    courses: new Map(),
    modules: new Map(),
    steps: new Map(),
    badges: new Map(),
    activity: new Map(),
    practice: new Map(),
    docs: new Map(),
  };
  globalForMemory.__arenaMemory.practice ??= new Map();
  globalForMemory.__arenaMemory.docs ??= new Map();
  return globalForMemory.__arenaMemory;
}

let atomicChain: Promise<unknown> = Promise.resolve();
const docKey = (collection: string, id: string) => `${collection}\u0000${id}`;

const clone = <T>(value: T): T => structuredClone(value);

export class MemoryStore implements Store {
  readonly kind = "memory" as const;

  async health() {
    return true;
  }

  async ensureUser(id: string, identity: { displayName: string; avatar: string }) {
    const d = data();
    let user = d.users.get(id);
    if (!user) {
      user = { id, ...identity, xp: 0, streak: 0, bestStreak: 0, lastActiveDate: null, createdAt: nowIso() };
      d.users.set(id, user);
    }
    return clone(user);
  }

  async getUser(id: string) {
    const user = data().users.get(id);
    return user ? clone(user) : null;
  }

  async updateUser(id: string, patch: { displayName?: string; avatar?: string }) {
    const user = data().users.get(id);
    if (!user) throw new Error("Utilisateur introuvable");
    if (patch.displayName) user.displayName = patch.displayName;
    if (patch.avatar) user.avatar = patch.avatar;
    return clone(user);
  }

  async applyProgress(id: string, update: { xpDelta: number; streak: number; bestStreak: number; lastActiveDate: string }) {
    const user = data().users.get(id);
    if (!user) throw new Error("Utilisateur introuvable");
    user.xp += update.xpDelta;
    user.streak = update.streak;
    user.bestStreak = update.bestStreak;
    user.lastActiveDate = update.lastActiveDate;
    return clone(user);
  }

  async adjustXp(id: string, delta: number) {
    const user = data().users.get(id);
    if (!user) throw new Error("Utilisateur introuvable");
    user.xp = Math.max(0, user.xp + delta);
    return clone(user);
  }

  async resetProgress(userId: string) {
    await this.atomic(async (tx) => {
      const d = data();
      const user = d.users.get(userId);
      if (!user) throw new Error("Utilisateur introuvable");
      for (const doc of d.docs.values()) {
        const next = resetProgressDocument(doc, userId);
        if (next === null) await tx.delete(doc.collection, doc.id);
        else if (next !== undefined) await tx.put(doc.collection, doc.id, next, doc.owner);
      }
      for (const course of d.courses.values()) {
        if (course.userId === userId) await this.deleteCourse(userId, course.id);
      }
      for (const [id, practice] of d.practice) if (practice.userId === userId) d.practice.delete(id);
      d.badges.delete(userId);
      d.activity.delete(userId);
      Object.assign(user, { xp: 0, streak: 0, bestStreak: 0, lastActiveDate: null });
    });
  }

  async createCourse(userId: string, brief: Brief, plan: CoursePlan) {
    const d = data();
    const id = randomUUID();
    d.courses.set(id, {
      id,
      userId,
      topic: brief.topic,
      title: plan.title,
      tagline: plan.tagline,
      description: plan.description,
      emoji: plan.emoji,
      color: plan.color,
      brief,
      skills: plan.skills,
      estimatedMinutes: plan.estimatedMinutes,
      createdAt: nowIso(),
      completedAt: null,
    });
    const { modules, steps } = flattenPlan(id, plan, randomUUID);
    modules.forEach((m) => d.modules.set(m.id, m));
    steps.forEach((s) => d.steps.set(s.id, s));
    return id;
  }

  private stepsOf(courseId: string) {
    return [...data().steps.values()].filter((s) => s.courseId === courseId).sort((a, b) => a.position - b.position);
  }

  async listCourses(userId: string) {
    return [...data().courses.values()]
      .filter((c) => c.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((c) => buildCard(c, this.stepsOf(c.id)));
  }

  async listAllCourses(limit: number | null = 500) {
    return [...data().courses.values()]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit ?? undefined)
      .map((c) => clone(c));
  }

  async getCourseRow(userId: string, courseId: string) {
    const course = data().courses.get(courseId);
    return course && course.userId === userId ? clone(course) : null;
  }

  async getCourse(userId: string, courseId: string) {
    const course = await this.getCourseRow(userId, courseId);
    if (!course) return null;
    const modules = [...data().modules.values()].filter((m) => m.courseId === courseId);
    return clone(buildCourseView(course, modules, this.stepsOf(courseId)));
  }

  async deleteCourse(userId: string, courseId: string) {
    const d = data();
    const course = d.courses.get(courseId);
    if (!course || course.userId !== userId) return false;
    d.courses.delete(courseId);
    for (const [id, m] of d.modules) if (m.courseId === courseId) d.modules.delete(id);
    for (const [id, s] of d.steps) if (s.courseId === courseId) d.steps.delete(id);
    return true;
  }

  async getStep(userId: string, stepId: string) {
    const d = data();
    const step = d.steps.get(stepId);
    if (!step || d.courses.get(step.courseId)?.userId !== userId) return null;
    return clone(step);
  }

  async getCourseSteps(userId: string, courseId: string) {
    if (data().courses.get(courseId)?.userId !== userId) return [];
    return clone(this.stepsOf(courseId));
  }

  async getModule(moduleId: string) {
    const m = data().modules.get(moduleId);
    return m ? clone(m) : null;
  }

  async setStepContent(stepId: string, status: ContentStatus, content: unknown, error: string | null) {
    const step = data().steps.get(stepId);
    if (!step) return;
    step.contentStatus = status;
    step.content = content === undefined ? step.content : clone(content);
    step.contentError = error;
  }

  async completeStep(userId: string, stepId: string, result: { score: number; maxScore: number; xp: number; passed: boolean }): Promise<CompletionResult> {
    const d = data();
    const step = d.steps.get(stepId);
    const course = step ? d.courses.get(step.courseId) : undefined;
    if (!step || !course || course.userId !== userId) throw new Error("Étape introuvable");
    const steps = this.stepsOf(step.courseId);
    const next = steps.find((s) => s.position === step.position + 1) ?? null;
    let firstCompletion = false;
    let courseCompleted = false;

    if (result.passed) {
      if (step.status !== "completed") {
        firstCompletion = true;
        step.status = "completed";
        step.completedAt = nowIso();
        step.score = result.score;
        step.maxScore = result.maxScore;
        step.xpEarned = result.xp;
        if (next && next.status === "locked") next.status = "available";
        if (!course.completedAt && steps.every((s) => s.status === "completed")) {
          course.completedAt = nowIso();
          courseCompleted = true;
        }
      } else if (step.maxScore && result.score / result.maxScore > (step.score ?? 0) / step.maxScore) {
        step.score = result.score;
        step.maxScore = result.maxScore;
      }
    }
    return { firstCompletion, nextStepId: next?.id ?? null, courseCompleted };
  }

  async addActivity(userId: string, kind: string, xp: number, meta: Record<string, unknown>) {
    const d = data();
    const list = d.activity.get(userId) ?? [];
    list.push({ kind, xp, meta: clone(meta), createdAt: nowIso() });
    d.activity.set(userId, list);
  }

  async listActivity(userId: string) {
    return clone(data().activity.get(userId) ?? []);
  }

  async listBadges(userId: string) {
    return new Map(data().badges.get(userId) ?? []);
  }

  async awardBadges(userId: string, ids: string[]) {
    const d = data();
    const owned = d.badges.get(userId) ?? new Map<string, string>();
    for (const id of ids) if (!owned.has(id)) owned.set(id, nowIso());
    d.badges.set(userId, owned);
  }

  async leaderboard(limit: number): Promise<LeaderboardRow[]> {
    return [...data().users.values()]
      .filter((u) => u.xp > 0)
      .sort((a, b) => b.xp - a.xp)
      .slice(0, limit)
      .map(({ id, displayName, avatar, xp, streak }) => ({ id, displayName, avatar, xp, streak }));
  }

  async createPractice(userId: string, kind: PracticeKind, init: { status: string; level: string; meta: Record<string, unknown>; data: unknown }) {
    const id = randomUUID();
    data().practice.set(id, { id, userId, kind, ...clone(init), score: null, createdAt: nowIso(), completedAt: null });
    return id;
  }

  async getPractice<T>(userId: string, id: string, kind: PracticeKind) {
    const record = data().practice.get(id);
    return record && record.userId === userId && record.kind === kind ? (clone(record) as PracticeRecord<T>) : null;
  }

  async updatePractice(id: string, patch: { status?: string; data?: unknown; score?: number | null; completed?: boolean }) {
    const record = data().practice.get(id);
    if (!record) return;
    if (patch.status !== undefined) record.status = patch.status;
    if (patch.data !== undefined) record.data = clone(patch.data);
    if (patch.score !== undefined) record.score = patch.score;
    if (patch.completed) record.completedAt = nowIso();
  }

  async listPractice<T>(userId: string, kind: PracticeKind, limit = 100) {
    return [...data().practice.values()]
      .filter((p) => p.userId === userId && p.kind === kind)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((p) => clone(p) as PracticeRecord<T>);
  }

  async listUsers(ids: string[]) {
    const set = new Set(ids);
    return [...data().users.values()].filter((u) => set.has(u.id)).map(clone);
  }

  async searchUsers(query: string, limit: number) {
    const q = query.toLowerCase();
    return [...data().users.values()]
      .filter((u) => u.displayName.toLowerCase().includes(q))
      .sort((a, b) => b.xp - a.xp)
      .slice(0, limit)
      .map(clone);
  }

  async xpSince(sinceIso: string | null, limit: number, untilIso: string | null = null) {
    const d = data();
    const rows = sinceIso
      ? [...d.activity.entries()].map(([userId, list]) => ({ userId, xp: list.filter((a) => a.createdAt >= sinceIso && (!untilIso || a.createdAt < untilIso)).reduce((s, a) => s + a.xp, 0) }))
      : [...d.users.values()].map((u) => ({ userId: u.id, xp: u.xp }));
    return rows.filter((r) => r.xp > 0).sort((a, b) => b.xp - a.xp).slice(0, limit);
  }

  async docGet<T>(collection: string, id: string) {
    const doc = data().docs.get(docKey(collection, id));
    return doc ? (clone(doc) as Doc<T>) : null;
  }

  async docList<T>(collection: string, opts: { owner?: string; limit?: number | null } = {}) {
    return [...data().docs.values()]
      .filter((d) => d.collection === collection && (opts.owner === undefined || d.owner === opts.owner))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, opts.limit === null ? undefined : opts.limit ?? 500)
      .map((d) => clone(d) as Doc<T>);
  }

  async docFind<T>(collection: string, match: Record<string, string | number | boolean | null>, limit = 200) {
    const entries = Object.entries(match);
    return [...data().docs.values()]
      .filter((d) => d.collection === collection && entries.every(([k, v]) => (d.data as Record<string, unknown>)?.[k] === v))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit)
      .map((d) => clone(d) as Doc<T>);
  }

  async docPut<T>(collection: string, id: string, value: T, owner: string | null = null) {
    const d = data();
    const key = docKey(collection, id);
    const existing = d.docs.get(key);
    const now = nowIso();
    d.docs.set(key, { collection, id, owner: owner ?? existing?.owner ?? null, data: clone(value), createdAt: existing?.createdAt ?? now, updatedAt: now });
  }

  async docDelete(collection: string, id: string) {
    data().docs.delete(docKey(collection, id));
  }

  async atomic<R>(fn: (tx: DocTx) => Promise<R>): Promise<R> {
    // Sections atomiques sérialisées ; les écritures ne sont appliquées qu'en cas de succès.
    const run = atomicChain.then(async () => {
      const writes = new Map<string, { collection: string; id: string; value: unknown; owner: string | null } | null>();
      const tx: DocTx = {
        get: async <T>(collection: string, id: string) => {
          const key = docKey(collection, id);
          if (writes.has(key)) {
            const w = writes.get(key);
            if (!w) return null;
            const now = nowIso();
            return { collection, id, owner: w.owner, data: clone(w.value) as T, createdAt: now, updatedAt: now };
          }
          return this.docGet<T>(collection, id);
        },
        put: async <T>(collection: string, id: string, value: T, owner: string | null = null) => {
          writes.set(docKey(collection, id), { collection, id, value: clone(value), owner });
        },
        delete: async (collection: string, id: string) => {
          writes.set(docKey(collection, id), null);
        },
      };
      const result = await fn(tx);
      for (const [key, w] of writes) {
        if (w) await this.docPut(w.collection, w.id, w.value, w.owner);
        else data().docs.delete(key);
      }
      return result;
    });
    atomicChain = run.catch(() => undefined);
    return run;
  }
}
