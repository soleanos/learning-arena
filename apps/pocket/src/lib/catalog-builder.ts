import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseCourseJsonText, validateCourseImport } from "@arena/domain/course-import";
import type { StepType } from "@arena/domain/schemas";
import type { PocketCatalog, PocketCourseDetail, PocketCourseMeta, PocketModule, PocketStep, StepBreakdown } from "./types";

export interface BuildCatalogOptions {
  repoRoot: string;
  outDir: string;
}

export interface BuildCatalogResult {
  catalog: PocketCatalog;
  courses: PocketCourseDetail[];
  skipped: { file: string; reason: string }[];
}

interface OptionalExportMeta {
  exportedAt?: unknown;
  published?: {
    slug?: unknown;
    authorName?: unknown;
    authorAvatar?: unknown;
    publishedAt?: unknown;
  };
}

export function slugify(input: string): string {
  const clean = input
    .toLocaleLowerCase("fr-FR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return clean || "item";
}

function shortHash(input: string): string {
  return createHash("sha256").update(input).digest("hex").slice(0, 8);
}

function emptyBreakdown(): StepBreakdown {
  return { lesson: 0, quiz: 0, code: 0, game: 0, flashcards: 0, boss: 0 };
}

function listJsonFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.toLowerCase().endsWith(".json"))
    .sort((a, b) => a.localeCompare(b))
    .map((f) => join(dir, f));
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

export function buildCourseFromRaw(
  rawValue: unknown,
  filenameSlug: string,
  usedCourseSlugs: Set<string>,
): { ok: true; course: PocketCourseDetail } | { ok: false; reason: string } {
  const validation = validateCourseImport(rawValue);
  if (!validation.ok) {
    return { ok: false, reason: `Structure invalide : ${validation.structureErrors.join(" ; ")}` };
  }

  const metaObj = (rawValue && typeof rawValue === "object" ? rawValue : {}) as OptionalExportMeta;
  const pubMeta = metaObj.published && typeof metaObj.published === "object" ? metaObj.published : undefined;

  const baseSlug = slugify(nonEmptyString(pubMeta?.slug) ?? filenameSlug);
  let slug = baseSlug;
  let suffix = 2;
  while (usedCourseSlugs.has(slug)) {
    slug = `${baseSlug}-${suffix++}`;
  }
  usedCourseSlugs.add(slug);

  const data = validation.data;
  const breakdown: StepBreakdown = emptyBreakdown();
  const usedModuleIds = new Set<string>();
  const usedStepIds = new Set<string>();

  let globalInputIndex = 0;
  let globalOutPos = 0;
  const modules: PocketModule[] = [];

  for (const mod of data.plan.modules) {
    const readySteps: PocketStep[] = [];
    for (const step of mod.steps) {
      const parsedContent = validation.parsedContents[globalInputIndex++];
      if (parsedContent == null) continue;

      const stepBaseId = `${slug}:${slugify(mod.title).slice(0, 28)}:${step.type}:${shortHash(`${mod.title}\0${step.title}\0${step.type}`)}`;
      let stepId = stepBaseId;
      let stepDedup = 2;
      while (usedStepIds.has(stepId)) {
        stepId = `${stepBaseId}-${stepDedup++}`;
      }
      usedStepIds.add(stepId);

      breakdown[step.type as StepType]++;
      readySteps.push({
        id: stepId,
        position: globalOutPos++,
        type: step.type,
        gameKind: step.gameKind ?? null,
        title: step.title,
        summary: step.summary,
        content: parsedContent,
      });
    }

    if (readySteps.length === 0) continue;

    const modBaseId = `${slug}:m:${slugify(mod.title).slice(0, 28)}:${shortHash(mod.title)}`;
    let modId = modBaseId;
    let modDedup = 2;
    while (usedModuleIds.has(modId)) {
      modId = `${modBaseId}-${modDedup++}`;
    }
    usedModuleIds.add(modId);

    modules.push({
      id: modId,
      position: modules.length,
      title: mod.title,
      description: mod.description,
      emoji: mod.emoji,
      steps: readySteps,
    });
  }

  if (globalOutPos === 0) {
    return { ok: false, reason: "Aucune étape générée et valide dans ce parcours" };
  }

  const totalPlannedSteps = validation.totalSteps;
  const readyStepsCount = globalOutPos;
  const estimatedMinutes =
    totalPlannedSteps > 0
      ? Math.max(5, Math.round(data.plan.estimatedMinutes * (readyStepsCount / totalPlannedSteps)))
      : data.plan.estimatedMinutes;

  const course: PocketCourseDetail = {
    slug,
    title: data.plan.title,
    tagline: data.plan.tagline,
    description: data.plan.description,
    emoji: data.plan.emoji,
    color: data.plan.color,
    level: data.brief.level,
    topic: data.brief.topic,
    skills: data.plan.skills,
    estimatedMinutes,
    readySteps: readyStepsCount,
    totalPlannedSteps,
    moduleCount: modules.length,
    stepBreakdown: breakdown,
    authorName: nonEmptyString(pubMeta?.authorName),
    authorAvatar: nonEmptyString(pubMeta?.authorAvatar),
    publishedAt: nonEmptyString(pubMeta?.publishedAt),
    exportedAt: nonEmptyString(metaObj.exportedAt),
    brief: data.brief,
    modules,
  };

  return { ok: true, course };
}

export function buildPocketCatalog(options: BuildCatalogOptions): BuildCatalogResult {
  const { repoRoot, outDir } = options;
  const publishedDir = join(repoRoot, "parcours", "published");
  const rootParcoursDir = join(repoRoot, "parcours");

  const publishedFiles = listJsonFiles(publishedDir);
  const source: "published" | "fallback" = publishedFiles.length > 0 ? "published" : "fallback";
  const files = source === "published" ? publishedFiles : listJsonFiles(rootParcoursDir);

  const usedSlugs = new Set<string>();
  const courses: PocketCourseDetail[] = [];
  const skipped: { file: string; reason: string }[] = [];

  for (const filePath of files) {
    const rawText = readFileSync(filePath, "utf8");
    const parsed = parseCourseJsonText(rawText);
    if (!parsed.ok) {
      skipped.push({ file: filePath, reason: parsed.error });
      continue;
    }
    const rawName = basename(filePath, ".json").replace(/^parcours-/i, "");
    const built = buildCourseFromRaw(parsed.value, rawName, usedSlugs);
    if (!built.ok) {
      skipped.push({ file: filePath, reason: built.reason });
      continue;
    }
    courses.push(built.course);
  }

  // Sort courses cleanly: newest publishedAt first, then title
  courses.sort((a, b) => {
    const dateDiff = (b.publishedAt ?? b.exportedAt ?? "").localeCompare(a.publishedAt ?? a.exportedAt ?? "");
    if (dateDiff !== 0) return dateDiff;
    return a.title.localeCompare(b.title, "fr");
  });

  const summaries: PocketCourseMeta[] = courses.map(({ brief: _brief, modules: _modules, ...meta }) => meta);
  const catalog: PocketCatalog = {
    generatedAt: new Date().toISOString(),
    source,
    courses: summaries,
  };

  const coursesDir = join(outDir, "courses");
  mkdirSync(coursesDir, { recursive: true });

  // Clean stale course JSONs
  const expectedFiles = new Set(courses.map((c) => `${c.slug}.json`));
  for (const existing of readdirSync(coursesDir)) {
    if (existing.endsWith(".json") && !expectedFiles.has(existing)) {
      rmSync(join(coursesDir, existing), { force: true });
    }
  }

  writeFileSync(join(outDir, "catalog.json"), `${JSON.stringify(catalog, null, 2)}\n`, "utf8");
  for (const course of courses) {
    writeFileSync(join(coursesDir, `${course.slug}.json`), `${JSON.stringify(course)}\n`, "utf8");
  }

  return { catalog, courses, skipped };
}
