import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createStore, type Store, type StoreMode } from "@arena/db";
import { nowIso } from "@arena/domain/clock";
import { EXPORT_FORMAT, validateCourseImport } from "@arena/domain/course-import";
import type { CourseView } from "@arena/domain/schemas";

interface CoursePublicationDoc {
  courseId: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  status: string;
  reviewedAt: string | null;
}

const repoRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
for (const name of [".env.local", ".env"]) {
  const envPath = resolve(repoRoot, name);
  if (existsSync(envPath)) process.loadEnvFile(envPath);
}

const args = new Set(process.argv.slice(2));
const strict = args.has("--strict");
const includeAll = args.has("--all");
const autoPush = args.has("--push");
const help = args.has("--help") || args.has("-h");

if (help) {
  console.log(`Usage : npm run publish:offline -- [options]

Exporte les parcours publiés depuis la base locale Arena vers parcours/published/
pour déploiement automatique sur GitHub Pages (Arena Pocket hors-ligne).

Options :
  --strict   Échoue si un parcours contient des étapes sans contenu ou invalides
  --all      Exporte aussi les parcours privés (pas seulement les parcours publics)
  --push     Effectue git add, commit et push si parcours/published/ a changé
  --help     Affiche cette aide
`);
  process.exit(0);
}

function slugify(input: string): string {
  return (
    input
      .toLocaleLowerCase("fr-FR")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "parcours"
  );
}

function resolveStore(): Store {
  const defaultPgliteDir = join(homedir(), ".arena", "pglite");
  const rawStore = process.env.STORE_MODE?.trim().toLowerCase() as StoreMode | undefined;
  const mode: StoreMode =
    rawStore && ["postgres", "mongodb", "pglite", "memory"].includes(rawStore)
      ? rawStore
      : process.env.DATABASE_URL
        ? "postgres"
        : process.env.MONGODB_URI
          ? "mongodb"
          : "pglite";

  const rawPglite = process.env.PGLITE_DATA_DIR?.trim();
  const pgliteDir = rawPglite ? (isAbsolute(rawPglite) ? rawPglite : join(defaultPgliteDir, rawPglite)) : defaultPgliteDir;

  if (mode === "pglite" && !existsSync(pgliteDir)) {
    throw new Error(`Dossier PGlite introuvable (${pgliteDir}). Lance d'abord Arena en local au moins une fois.`);
  }

  return createStore({
    mode,
    databaseUrl: process.env.DATABASE_URL || "",
    mongodb: {
      uri: process.env.MONGODB_URI?.trim() || "",
      database: process.env.MONGODB_DB?.trim() || "arena",
      transactions: process.env.MONGODB_TRANSACTIONS !== "false",
    },
    pgliteDir,
  });
}

function planPayload(course: CourseView, contents: Map<string, unknown>, meta: { slug: string; authorName: string | null; authorAvatar: string | null; publishedAt: string | null }) {
  return {
    format: EXPORT_FORMAT,
    version: 1 as const,
    exportedAt: nowIso(),
    published: meta,
    brief: course.brief,
    plan: {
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
        steps: m.steps.map((s) => ({
          type: s.type,
          title: s.title,
          summary: s.summary,
          gameKind: s.gameKind,
          content: contents.get(s.id) ?? null,
        })),
      })),
    },
  };
}

function runGit(gitArgs: string[]) {
  const res = spawnSync("git", gitArgs, { cwd: repoRoot, stdio: "inherit" });
  if (res.status !== 0) {
    throw new Error(`Commande git échouée : git ${gitArgs.join(" ")}`);
  }
}

async function main() {
  let store: Store | null = null;
  try {
    store = resolveStore();
    await store.health();
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (/lock|busy|resource|EAGAIN|pglite/i.test(msg)) {
      console.error("Erreur : la base locale PGlite semble verrouillée par Arena (start:local).");
      console.error("Arrête le serveur local un instant (Ctrl+C), puis relance `npm run publish:offline`.");
    } else {
      console.error(`Impossible d'ouvrir le stockage Arena : ${msg}`);
    }
    await store?.close?.().catch(() => undefined);
    process.exit(1);
  }

  try {
    const pubs = await store.docFind<CoursePublicationDoc>("course_pubs", { status: "public" }, 500);
    const pubByCourseId = new Map(pubs.map((d) => [d.data.courseId, d.data]));

    const targets: { courseId: string; ownerId: string; authorName: string | null; authorAvatar: string | null; publishedAt: string | null }[] = [];
    if (includeAll) {
      const allRows = await store.listAllCourses(null);
      for (const row of allRows) {
        const pub = pubByCourseId.get(row.id);
        targets.push({
          courseId: row.id,
          ownerId: row.userId,
          authorName: pub?.authorName ?? null,
          authorAvatar: pub?.authorAvatar ?? null,
          publishedAt: pub?.reviewedAt ?? null,
        });
      }
    } else {
      for (const pub of pubByCourseId.values()) {
        targets.push({
          courseId: pub.courseId,
          ownerId: pub.authorId,
          authorName: pub.authorName,
          authorAvatar: pub.authorAvatar,
          publishedAt: pub.reviewedAt,
        });
      }
    }

    if (targets.length === 0) {
      console.log(includeAll ? "Aucun parcours trouvé dans la base locale." : "Aucun parcours public trouvé dans la base locale (utilise --all pour inclure les privés).");
      process.exit(0);
    }

    const usedSlugs = new Set<string>();
    const exportsList: { slug: string; filename: string; title: string; readySteps: number; totalSteps: number; payload: unknown }[] = [];
    const strictErrors: string[] = [];

    for (const target of targets) {
      const course = await store.getCourse(target.ownerId, target.courseId);
      if (!course) continue;
      const steps = await store.getCourseSteps(target.ownerId, target.courseId);
      const contents = new Map(steps.map((s) => [s.id, s.contentStatus === "ready" ? s.content : null]));

      const baseSlug = slugify(course.title);
      let slug = baseSlug;
      let dedup = 2;
      while (usedSlugs.has(slug)) slug = `${baseSlug}-${dedup++}`;
      usedSlugs.add(slug);

      const payload = planPayload(course, contents, {
        slug,
        authorName: target.authorName,
        authorAvatar: target.authorAvatar,
        publishedAt: target.publishedAt,
      });

      const validation = validateCourseImport(payload);
      if (!validation.ok) {
        strictErrors.push(`« ${course.title} » : structure invalide (${validation.structureErrors.join(", ")})`);
        continue;
      }

      if (strict && (validation.missing.length > 0 || validation.invalid.length > 0)) {
        strictErrors.push(
          `« ${course.title} » : ${validation.readySteps}/${validation.totalSteps} étapes prêtes (${validation.missing.length} manquante(s), ${validation.invalid.length} invalide(s))`,
        );
        continue;
      }

      if (validation.readySteps === 0) {
        console.warn(`Ignoré : « ${course.title} » (0/${validation.totalSteps} étape générée)`);
        continue;
      }

      exportsList.push({
        slug,
        filename: `parcours-${slug}.json`,
        title: course.title,
        readySteps: validation.readySteps,
        totalSteps: validation.totalSteps,
        payload,
      });
    }

    if (strictErrors.length > 0) {
      console.error("Export strict interrompu :");
      for (const err of strictErrors) console.error(`  - ${err}`);
      process.exit(1);
    }

    const publishedDir = resolve(repoRoot, "parcours", "published");
    mkdirSync(publishedDir, { recursive: true });

    const keepFiles = new Set(exportsList.map((e) => e.filename));
    for (const existing of readdirSync(publishedDir)) {
      if (existing.toLowerCase().endsWith(".json") && !keepFiles.has(existing)) {
        rmSync(join(publishedDir, existing), { force: true });
      }
    }

    for (const item of exportsList) {
      writeFileSync(join(publishedDir, item.filename), `${JSON.stringify(item.payload, null, 2)}\n`, "utf8");
      console.log(`✓ ${item.filename} — ${item.title} (${item.readySteps}/${item.totalSteps} étapes prêtes)`);
    }

    console.log(`\n${exportsList.length} parcours exporté(s) dans parcours/published/.`);

    if (autoPush) {
      runGit(["add", "parcours/published"]);
      const diff = spawnSync("git", ["diff", "--cached", "--quiet"], { cwd: repoRoot });
      if (diff.status === 0) {
        console.log("Aucun changement dans parcours/published/ : rien à pousser.");
      } else {
        runGit(["commit", "-m", "chore(parcours): mise à jour des parcours publiés hors-ligne"]);
        runGit(["push"]);
        console.log("Changements poussés : GitHub Pages va se reconstruire automatiquement.");
      }
    }
  } finally {
    await store.close?.().catch(() => undefined);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
