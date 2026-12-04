import { randomUUID } from "node:crypto";
import type { ActivityRow } from "@arena/domain/gamification";
import type { Brief, ContentStatus, CourseColor, CoursePlan, GameKind, StepType } from "@arena/domain/schemas";
import { nowIso } from "@arena/domain/clock";
import { MIGRATIONS } from "./migrations";
import { PROGRESS_COLLECTIONS, resetProgressDocument, SHARED_PROGRESS_COLLECTIONS } from "./reset";
import { buildCard, buildCourseView, flattenPlan } from "./shared";
import type { Row, SqlClient, SqlDriver } from "./sql-driver";
import type { CompletionResult, CourseRow, Doc, DocTx, LeaderboardRow, ModuleRow, PracticeKind, PracticeRecord, StepRecord, Store, UserRecord } from "./types";

const iso = (v: unknown): string | null => (v == null ? null : v instanceof Date ? v.toISOString() : String(v));
const dateOnly = (v: unknown): string | null => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));

function mapUser(r: Row): UserRecord {
  return {
    id: r.id as string,
    displayName: r.display_name as string,
    avatar: r.avatar as string,
    xp: Number(r.xp),
    streak: Number(r.streak),
    bestStreak: Number(r.best_streak),
    lastActiveDate: dateOnly(r.last_active_date),
    createdAt: iso(r.created_at)!,
  };
}

function mapCourse(r: Row): CourseRow {
  return {
    id: r.id as string,
    userId: r.user_id as string,
    topic: r.topic as string,
    title: r.title as string,
    tagline: r.tagline as string,
    description: r.description as string,
    emoji: r.emoji as string,
    color: r.color as CourseColor,
    brief: r.brief as Brief,
    skills: (r.skills as string[]) ?? [],
    estimatedMinutes: Number(r.estimated_minutes),
    createdAt: iso(r.created_at)!,
    completedAt: iso(r.completed_at),
  };
}

function mapModule(r: Row): ModuleRow {
  return {
    id: r.id as string,
    courseId: r.course_id as string,
    position: Number(r.position),
    title: r.title as string,
    description: r.description as string,
    emoji: r.emoji as string,
  };
}

function mapStep(r: Row): StepRecord {
  return {
    id: r.id as string,
    courseId: r.course_id as string,
    moduleId: r.module_id as string,
    position: Number(r.position),
    type: r.type as StepType,
    gameKind: (r.game_kind as GameKind | null) ?? null,
    title: r.title as string,
    summary: r.summary as string,
    status: r.status as StepRecord["status"],
    contentStatus: r.content_status as ContentStatus,
    content: r.content ?? null,
    contentError: (r.content_error as string | null) ?? null,
    score: r.score == null ? null : Number(r.score),
    maxScore: r.max_score == null ? null : Number(r.max_score),
    xpEarned: Number(r.xp_earned ?? 0),
    completedAt: iso(r.completed_at),
  };
}

function mapPractice<T>(r: Row): PracticeRecord<T> {
  return {
    id: r.id as string,
    userId: r.user_id as string,
    kind: r.kind as PracticeKind,
    status: r.status as string,
    level: r.level as string,
    meta: (r.meta as Record<string, unknown>) ?? {},
    data: r.data as T,
    score: r.score == null ? null : Number(r.score),
    createdAt: iso(r.created_at)!,
    completedAt: iso(r.completed_at),
  };
}

function mapDoc<T>(r: Row): Doc<T> {
  return {
    collection: r.collection as string,
    id: r.id as string,
    owner: (r.owner as string | null) ?? null,
    data: r.data as T,
    createdAt: iso(r.created_at)!,
    updatedAt: iso(r.updated_at)!,
  };
}

const UPSERT_DOC =
  "INSERT INTO documents(collection, id, owner, data, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$5) ON CONFLICT (collection, id) DO UPDATE SET data = EXCLUDED.data, owner = COALESCE(EXCLUDED.owner, documents.owner), updated_at = EXCLUDED.updated_at";

export class PostgresStore implements Store {
  readonly kind: "postgres" | "pglite";
  private ready: Promise<void> | null = null;

  constructor(private readonly db: SqlDriver) {
    this.kind = db.name;
  }

  private migrate(): Promise<void> {
    this.ready ??= this.db
      .transaction(async (c) => {
        if (this.db.name === "postgres") await c.query("SELECT pg_advisory_xact_lock(727274)");
        await c.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())");
        const { rows } = await c.query("SELECT version FROM schema_migrations");
        const applied = new Set(rows.map((r) => r.version as string));
        for (const m of MIGRATIONS) {
          if (applied.has(m.version)) continue;
          await c.exec(m.sql);
          await c.query("INSERT INTO schema_migrations(version) VALUES ($1)", [m.version]);
          console.info(`[arena] migration ${m.version} appliquée (${this.db.name})`);
        }
      })
      .catch((error) => {
        this.ready = null;
        throw error;
      });
    return this.ready;
  }

  private async q(text: string, params: unknown[] = []): Promise<Row[]> {
    await this.migrate();
    return (await this.db.query(text, params)).rows;
  }

  private async tx<T>(fn: (client: SqlClient) => Promise<T>): Promise<T> {
    await this.migrate();
    return this.db.transaction(fn);
  }

  async close() {
    await this.db.close();
  }

  async health() {
    try {
      await this.q("SELECT 1");
      return true;
    } catch {
      return false;
    }
  }

  async ensureUser(id: string, identity: { displayName: string; avatar: string }) {
    await this.q("INSERT INTO users(id, display_name, avatar) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING", [id, identity.displayName, identity.avatar]);
    const rows = await this.q("SELECT * FROM users WHERE id = $1", [id]);
    return mapUser(rows[0]);
  }

  async getUser(id: string) {
    const rows = await this.q("SELECT * FROM users WHERE id = $1", [id]);
    return rows[0] ? mapUser(rows[0]) : null;
  }

  async resetProgress(userId: string) {
    await this.tx(async (c) => {
      const user = await c.query("SELECT id FROM users WHERE id = $1 FOR UPDATE", [userId]);
      if (!user.rows.length) throw new Error("Utilisateur introuvable");
      const docs = await c.query(
        "SELECT collection, id FROM documents WHERE (owner = $1 AND collection = ANY($2::text[])) OR collection = ANY($3::text[]) ORDER BY collection, id",
        [userId, PROGRESS_COLLECTIONS, SHARED_PROGRESS_COLLECTIONS],
      );
      for (const row of docs.rows) {
        await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`${row.collection}:${row.id}`]);
        const fresh = await c.query("SELECT * FROM documents WHERE collection = $1 AND id = $2", [row.collection, row.id]);
        if (!fresh.rows[0]) continue;
        const doc = mapDoc(fresh.rows[0]);
        const next = resetProgressDocument(doc, userId);
        if (next === null) await c.query("DELETE FROM documents WHERE collection = $1 AND id = $2", [doc.collection, doc.id]);
        else if (next !== undefined) await c.query(UPSERT_DOC, [doc.collection, doc.id, doc.owner, JSON.stringify(next), nowIso()]);
      }
      await c.query("DELETE FROM courses WHERE user_id = $1", [userId]);
      await c.query("DELETE FROM practice_sessions WHERE user_id = $1", [userId]);
      await c.query("DELETE FROM badges WHERE user_id = $1", [userId]);
      await c.query("DELETE FROM activity WHERE user_id = $1", [userId]);
      await c.query("UPDATE users SET xp = 0, streak = 0, best_streak = 0, last_active_date = NULL WHERE id = $1", [userId]);
    });
  }

  async updateUser(id: string, patch: { displayName?: string; avatar?: string }) {
    const rows = await this.q("UPDATE users SET display_name = COALESCE($2, display_name), avatar = COALESCE($3, avatar) WHERE id = $1 RETURNING *", [
      id,
      patch.displayName ?? null,
      patch.avatar ?? null,
    ]);
    if (!rows[0]) throw new Error("Utilisateur introuvable");
    return mapUser(rows[0]);
  }

  async applyProgress(id: string, u: { xpDelta: number; streak: number; bestStreak: number; lastActiveDate: string }) {
    const rows = await this.q("UPDATE users SET xp = xp + $2, streak = $3, best_streak = $4, last_active_date = $5 WHERE id = $1 RETURNING *", [
      id,
      u.xpDelta,
      u.streak,
      u.bestStreak,
      u.lastActiveDate,
    ]);
    return mapUser(rows[0]);
  }

  async adjustXp(id: string, delta: number) {
    const rows = await this.q("UPDATE users SET xp = GREATEST(0, xp + $2) WHERE id = $1 RETURNING *", [id, delta]);
    if (!rows[0]) throw new Error("Utilisateur introuvable");
    return mapUser(rows[0]);
  }

  async listUsers(ids: string[]) {
    if (ids.length === 0) return [];
    const rows = await this.q("SELECT * FROM users WHERE id = ANY(string_to_array($1, ',')::uuid[])", [ids.join(",")]);
    return rows.map(mapUser);
  }

  async searchUsers(query: string, limit: number) {
    const rows = await this.q("SELECT * FROM users WHERE display_name ILIKE $1 ORDER BY xp DESC LIMIT $2", [`%${query.replace(/[%_\\]/g, "\\$&")}%`, limit]);
    return rows.map(mapUser);
  }

  async xpSince(sinceIso: string | null, limit: number, untilIso: string | null = null) {
    const rows = sinceIso
      ? await this.q(
          "SELECT user_id, SUM(xp)::int AS xp FROM activity WHERE created_at >= $1 AND ($3::timestamptz IS NULL OR created_at < $3) GROUP BY user_id HAVING SUM(xp) > 0 ORDER BY xp DESC LIMIT $2",
          [sinceIso, limit, untilIso],
        )
      : await this.q("SELECT id AS user_id, xp FROM users WHERE xp > 0 ORDER BY xp DESC LIMIT $1", [limit]);
    return rows.map((r) => ({ userId: r.user_id as string, xp: Number(r.xp) }));
  }

  async createCourse(userId: string, brief: Brief, plan: CoursePlan) {
    const id = randomUUID();
    const { modules, steps } = flattenPlan(id, plan, randomUUID);
    await this.tx(async (c) => {
      await c.query(
        `INSERT INTO courses(id, user_id, topic, title, tagline, description, emoji, color, brief, skills, estimated_minutes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [id, userId, brief.topic, plan.title, plan.tagline, plan.description, plan.emoji, plan.color, JSON.stringify(brief), JSON.stringify(plan.skills), plan.estimatedMinutes],
      );
      for (const m of modules) {
        await c.query("INSERT INTO modules(id, course_id, position, title, description, emoji) VALUES ($1,$2,$3,$4,$5,$6)", [m.id, id, m.position, m.title, m.description, m.emoji]);
      }
      for (const s of steps) {
        await c.query(
          `INSERT INTO steps(id, course_id, module_id, position, type, game_kind, title, summary, status, content_status)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
          [s.id, id, s.moduleId, s.position, s.type, s.gameKind, s.title, s.summary, s.status, s.contentStatus],
        );
      }
    });
    return id;
  }

  async listCourses(userId: string) {
    const courses = (await this.q("SELECT * FROM courses WHERE user_id = $1 ORDER BY created_at DESC", [userId])).map(mapCourse);
    if (courses.length === 0) return [];
    const steps = await this.q("SELECT id, course_id, status, position FROM steps WHERE course_id = ANY(string_to_array($1, ',')::uuid[])", [courses.map((c) => c.id).join(",")]);
    return courses.map((c) =>
      buildCard(
        c,
        steps.filter((s) => s.course_id === c.id).map((s) => ({ id: s.id as string, status: s.status as StepRecord["status"], position: Number(s.position) })),
      ),
    );
  }

  async listAllCourses(limit: number | null = 500) {
    return (await this.q("SELECT * FROM courses ORDER BY created_at DESC LIMIT $1", [limit])).map(mapCourse);
  }

  async getCourseRow(userId: string, courseId: string) {
    const rows = await this.q("SELECT * FROM courses WHERE id = $1 AND user_id = $2", [courseId, userId]);
    return rows[0] ? mapCourse(rows[0]) : null;
  }

  async getCourse(userId: string, courseId: string) {
    const course = await this.getCourseRow(userId, courseId);
    if (!course) return null;
    const modules = await this.q("SELECT * FROM modules WHERE course_id = $1 ORDER BY position", [courseId]);
    const steps = await this.q("SELECT * FROM steps WHERE course_id = $1 ORDER BY position", [courseId]);
    return buildCourseView(course, modules.map(mapModule), steps.map(mapStep));
  }

  async deleteCourse(userId: string, courseId: string) {
    const rows = await this.q("DELETE FROM courses WHERE id = $1 AND user_id = $2 RETURNING id", [courseId, userId]);
    return rows.length > 0;
  }

  async getStep(userId: string, stepId: string) {
    const rows = await this.q("SELECT s.* FROM steps s JOIN courses c ON c.id = s.course_id WHERE s.id = $1 AND c.user_id = $2", [stepId, userId]);
    return rows[0] ? mapStep(rows[0]) : null;
  }

  async getCourseSteps(userId: string, courseId: string) {
    const rows = await this.q("SELECT s.* FROM steps s JOIN courses c ON c.id = s.course_id WHERE s.course_id = $1 AND c.user_id = $2 ORDER BY s.position", [courseId, userId]);
    return rows.map(mapStep);
  }

  async getModule(moduleId: string) {
    const rows = await this.q("SELECT * FROM modules WHERE id = $1", [moduleId]);
    return rows[0] ? mapModule(rows[0]) : null;
  }

  async setStepContent(stepId: string, status: ContentStatus, content: unknown, error: string | null) {
    if (content === undefined) {
      await this.q("UPDATE steps SET content_status = $2, content_error = $3, updated_at = now() WHERE id = $1", [stepId, status, error]);
    } else {
      await this.q("UPDATE steps SET content_status = $2, content = $3, content_error = $4, updated_at = now() WHERE id = $1", [
        stepId,
        status,
        content === null ? null : JSON.stringify(content),
        error,
      ]);
    }
  }

  async completeStep(userId: string, stepId: string, result: { score: number; maxScore: number; xp: number; passed: boolean }): Promise<CompletionResult> {
    return this.tx(async (c) => {
      const stepRows = await c.query("SELECT s.* FROM steps s JOIN courses co ON co.id = s.course_id WHERE s.id = $1 AND co.user_id = $2 FOR UPDATE OF s", [stepId, userId]);
      if (!stepRows.rows[0]) throw new Error("Étape introuvable");
      const step = mapStep(stepRows.rows[0]);
      const nextRows = await c.query("SELECT id, status FROM steps WHERE course_id = $1 AND position = $2", [step.courseId, step.position + 1]);
      const next = nextRows.rows[0] as { id: string; status: string } | undefined;
      let firstCompletion = false;
      let courseCompleted = false;

      if (result.passed) {
        if (step.status !== "completed") {
          firstCompletion = true;
          await c.query("UPDATE steps SET status = 'completed', completed_at = $5, score = $2, max_score = $3, xp_earned = $4, updated_at = $5 WHERE id = $1", [
            stepId,
            Math.round(result.score),
            Math.round(result.maxScore),
            result.xp,
            nowIso(),
          ]);
          if (next && next.status === "locked") await c.query("UPDATE steps SET status = 'available' WHERE id = $1", [next.id]);
          const remaining = await c.query("SELECT count(*)::int AS n FROM steps WHERE course_id = $1 AND status <> 'completed'", [step.courseId]);
          if (Number(remaining.rows[0].n) === 0) {
            const updated = await c.query("UPDATE courses SET completed_at = $2 WHERE id = $1 AND completed_at IS NULL RETURNING id", [step.courseId, nowIso()]);
            courseCompleted = updated.rows.length === 1;
          }
        } else if (step.maxScore && result.score / result.maxScore > (step.score ?? 0) / step.maxScore) {
          await c.query("UPDATE steps SET score = $2, max_score = $3, updated_at = now() WHERE id = $1", [stepId, Math.round(result.score), Math.round(result.maxScore)]);
        }
      }
      return { firstCompletion, nextStepId: next?.id ?? null, courseCompleted };
    });
  }

  async addActivity(userId: string, kind: string, xp: number, meta: Record<string, unknown>) {
    await this.q("INSERT INTO activity(user_id, kind, xp, meta, created_at) VALUES ($1,$2,$3,$4,$5)", [userId, kind, xp, JSON.stringify(meta), nowIso()]);
  }

  async listActivity(userId: string): Promise<ActivityRow[]> {
    const rows = await this.q("SELECT kind, xp, meta, created_at FROM activity WHERE user_id = $1 ORDER BY created_at", [userId]);
    return rows.map((r) => ({ kind: r.kind as string, xp: Number(r.xp), meta: (r.meta as Record<string, unknown>) ?? {}, createdAt: iso(r.created_at)! }));
  }

  async listBadges(userId: string) {
    const rows = await this.q("SELECT badge_id, awarded_at FROM badges WHERE user_id = $1", [userId]);
    return new Map(rows.map((r) => [r.badge_id as string, iso(r.awarded_at)!]));
  }

  async awardBadges(userId: string, ids: string[]) {
    for (const id of ids) await this.q("INSERT INTO badges(user_id, badge_id, awarded_at) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [userId, id, nowIso()]);
  }

  async leaderboard(limit: number): Promise<LeaderboardRow[]> {
    const rows = await this.q("SELECT id, display_name, avatar, xp, streak FROM users WHERE xp > 0 ORDER BY xp DESC LIMIT $1", [limit]);
    return rows.map((r) => ({ id: r.id as string, displayName: r.display_name as string, avatar: r.avatar as string, xp: Number(r.xp), streak: Number(r.streak) }));
  }

  async createPractice(userId: string, kind: PracticeKind, init: { status: string; level: string; meta: Record<string, unknown>; data: unknown }) {
    const id = randomUUID();
    await this.q("INSERT INTO practice_sessions(id, user_id, kind, status, level, meta, data) VALUES ($1,$2,$3,$4,$5,$6,$7)", [
      id,
      userId,
      kind,
      init.status,
      init.level,
      JSON.stringify(init.meta),
      JSON.stringify(init.data),
    ]);
    return id;
  }

  async getPractice<T>(userId: string, id: string, kind: PracticeKind) {
    const rows = await this.q("SELECT * FROM practice_sessions WHERE id = $1 AND user_id = $2 AND kind = $3", [id, userId, kind]);
    return rows[0] ? mapPractice<T>(rows[0]) : null;
  }

  async updatePractice(id: string, patch: { status?: string; data?: unknown; score?: number | null; completed?: boolean }) {
    await this.q(
      `UPDATE practice_sessions SET
         status = COALESCE($2, status),
         data = COALESCE($3::jsonb, data),
         score = CASE WHEN $4::boolean THEN $5::int ELSE score END,
         completed_at = CASE WHEN $6::boolean THEN $7::timestamptz ELSE completed_at END
       WHERE id = $1`,
      [id, patch.status ?? null, patch.data === undefined ? null : JSON.stringify(patch.data), patch.score !== undefined, patch.score == null ? null : Math.round(patch.score), !!patch.completed, nowIso()],
    );
  }

  async listPractice<T>(userId: string, kind: PracticeKind, limit = 100) {
    const rows = await this.q("SELECT * FROM practice_sessions WHERE user_id = $1 AND kind = $2 ORDER BY created_at DESC LIMIT $3", [userId, kind, limit]);
    return rows.map((r) => mapPractice<T>(r));
  }

  async docGet<T>(collection: string, id: string) {
    const rows = await this.q("SELECT * FROM documents WHERE collection = $1 AND id = $2", [collection, id]);
    return rows[0] ? mapDoc<T>(rows[0]) : null;
  }

  async docList<T>(collection: string, opts: { owner?: string; limit?: number | null } = {}) {
    const limit = opts.limit === undefined ? 500 : opts.limit;
    const rows = opts.owner
      ? await this.q("SELECT * FROM documents WHERE collection = $1 AND owner = $2 ORDER BY created_at DESC LIMIT $3", [collection, opts.owner, limit])
      : await this.q("SELECT * FROM documents WHERE collection = $1 ORDER BY created_at DESC LIMIT $2", [collection, limit]);
    return rows.map((r) => mapDoc<T>(r));
  }

  async docFind<T>(collection: string, match: Record<string, string | number | boolean | null>, limit = 200) {
    const rows = await this.q("SELECT * FROM documents WHERE collection = $1 AND data @> $2::jsonb ORDER BY created_at DESC LIMIT $3", [collection, JSON.stringify(match), limit]);
    return rows.map((r) => mapDoc<T>(r));
  }

  async docPut<T>(collection: string, id: string, data: T, owner: string | null = null) {
    await this.q(UPSERT_DOC, [collection, id, owner, JSON.stringify(data), nowIso()]);
  }

  async docDelete(collection: string, id: string) {
    await this.q("DELETE FROM documents WHERE collection = $1 AND id = $2", [collection, id]);
  }

  async atomic<R>(fn: (tx: DocTx) => Promise<R>): Promise<R> {
    return this.tx(async (c) => {
      const locked = new Set<string>();
      const tx: DocTx = {
        async get<T>(collection: string, id: string) {
          const key = `${collection}:${id}`;
          if (!locked.has(key)) {
            // Verrou par clé, même si le document n'existe pas encore (création concurrente).
            await c.query("SELECT pg_advisory_xact_lock(hashtext($1))", [key]);
            locked.add(key);
          }
          const res = await c.query("SELECT * FROM documents WHERE collection = $1 AND id = $2", [collection, id]);
          return res.rows[0] ? mapDoc<T>(res.rows[0]) : null;
        },
        async put<T>(collection: string, id: string, data: T, owner: string | null = null) {
          await c.query(UPSERT_DOC, [collection, id, owner, JSON.stringify(data), nowIso()]);
        },
        async delete(collection: string, id: string) {
          await c.query("DELETE FROM documents WHERE collection = $1 AND id = $2", [collection, id]);
        },
      };
      return fn(tx);
    });
  }
}
