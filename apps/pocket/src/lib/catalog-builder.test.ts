import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildPocketCatalog } from "./catalog-builder";

const VALID_LESSON_CONTENT = {
  intro: "Bienvenue dans cette première leçon dédiée aux fondations.",
  sections: [
    { kind: "hook", emoji: "🎬", title: "Accroche", markdown: "Voici une accroche détaillée pour bien démarrer la leçon." },
    { kind: "concept", emoji: "💡", title: "Concept clé", markdown: "Explication claire du concept fondamental avec exemple." },
    { kind: "recap", emoji: "🏁", title: "Récapitulatif", markdown: "Les éléments essentiels à retenir pour la suite." },
  ],
  quickChecks: [],
  keyTakeaways: ["Premier point clé", "Deuxième point clé"],
  mnemonic: null,
};

function makeCourseJson(title: string, modules: { title: string; steps: { type: string; title: string; content: unknown }[] }[]) {
  return {
    format: "arena-course",
    version: 1,
    exportedAt: "2026-12-01T10:00:00.000Z",
    brief: {
      topic: title,
      level: "debutant",
      goal: "Apprendre efficacement",
      timePerDay: "15 min",
      isTechnical: false,
      codeLanguage: null,
      codeExercises: "none",
      language: "français",
      interests: null,
    },
    plan: {
      title,
      tagline: "Apprendre pas à pas",
      description: "Description complète du parcours.",
      emoji: "🎓",
      color: "violet",
      skills: ["Compétence 1"],
      estimatedMinutes: 60,
      modules: modules.map((m) => ({
        title: m.title,
        description: "Module description",
        emoji: "📘",
        steps: m.steps.map((s) => ({
          type: s.type,
          title: s.title,
          summary: "Résumé de l'étape suffisamment long",
          gameKind: null,
          content: s.content,
        })),
      })),
    },
  };
}

const tempDirs: string[] = [];
function makeTmpRepo(): { repoRoot: string; outDir: string } {
  const dir = mkdtempSync(join(tmpdir(), "arena-pocket-test-"));
  tempDirs.push(dir);
  mkdirSync(join(dir, "parcours"), { recursive: true });
  return { repoRoot: dir, outDir: join(dir, "out") };
}

afterEach(() => {
  while (tempDirs.length) {
    rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("buildPocketCatalog", () => {
  it("filtre les étapes sans contenu et supprime les modules vides", () => {
    const { repoRoot, outDir } = makeTmpRepo();
    const course = makeCourseJson("Test Filtrage", [
      {
        title: "Module 1",
        steps: [
          { type: "lesson", title: "Leçon prête", content: VALID_LESSON_CONTENT },
          { type: "lesson", title: "Leçon vide", content: null },
        ],
      },
      {
        title: "Module 2 vide",
        steps: [
          { type: "lesson", title: "Vide 1", content: null },
          { type: "lesson", title: "Vide 2", content: null },
        ],
      },
    ]);
    writeFileSync(join(repoRoot, "parcours", "parcours-test.json"), JSON.stringify(course));

    const res = buildPocketCatalog({ repoRoot, outDir });
    expect(res.catalog.source).toBe("fallback");
    expect(res.courses).toHaveLength(1);
    expect(res.courses[0].readySteps).toBe(1);
    expect(res.courses[0].totalPlannedSteps).toBe(4);
    expect(res.courses[0].modules).toHaveLength(1);
    expect(res.courses[0].modules[0].steps).toHaveLength(1);
    expect(res.courses[0].modules[0].steps[0].title).toBe("Leçon prête");

    const catalogDisk = JSON.parse(readFileSync(join(outDir, "catalog.json"), "utf8"));
    expect(catalogDisk.courses).toHaveLength(1);
  });

  it("conserve des identifiants stables lorsqu'une étape est insérée lors d'une republication", () => {
    const { repoRoot, outDir } = makeTmpRepo();
    const v1 = makeCourseJson("Stabilité IDs", [
      {
        title: "Fondations",
        steps: [
          { type: "lesson", title: "Étape A", content: VALID_LESSON_CONTENT },
          { type: "lesson", title: "Étape B", content: VALID_LESSON_CONTENT },
        ],
      },
      {
        title: "Pratique",
        steps: [
          { type: "lesson", title: "Étape C", content: VALID_LESSON_CONTENT },
          { type: "lesson", title: "Étape D", content: null },
        ],
      },
    ]);
    writeFileSync(join(repoRoot, "parcours", "parcours-stable.json"), JSON.stringify(v1));
    const res1 = buildPocketCatalog({ repoRoot, outDir });
    const idB1 = res1.courses[0].modules[0].steps[1].id;
    const idC1 = res1.courses[0].modules[1].steps[0].id;

    // Insertion d'une nouvelle étape avant B et activation de D
    const v2 = makeCourseJson("Stabilité IDs", [
      {
        title: "Fondations",
        steps: [
          { type: "lesson", title: "Étape A", content: VALID_LESSON_CONTENT },
          { type: "lesson", title: "Nouvelle étape", content: VALID_LESSON_CONTENT },
          { type: "lesson", title: "Étape B", content: VALID_LESSON_CONTENT },
        ],
      },
      {
        title: "Pratique",
        steps: [
          { type: "lesson", title: "Étape C", content: VALID_LESSON_CONTENT },
          { type: "lesson", title: "Étape D", content: VALID_LESSON_CONTENT },
        ],
      },
    ]);
    writeFileSync(join(repoRoot, "parcours", "parcours-stable.json"), JSON.stringify(v2));
    const res2 = buildPocketCatalog({ repoRoot, outDir });
    const idB2 = res2.courses[0].modules[0].steps[2].id;
    const idC2 = res2.courses[0].modules[1].steps[0].id;

    expect(idB2).toBe(idB1);
    expect(idC2).toBe(idC1);
  });

  it("priorise parcours/published dès qu'un fichier y est présent", () => {
    const { repoRoot, outDir } = makeTmpRepo();
    mkdirSync(join(repoRoot, "parcours", "published"), { recursive: true });
    const fallbackCourse = makeCourseJson("Brouillon", [
      {
        title: "M1",
        steps: [
          { type: "lesson", title: "L1", content: VALID_LESSON_CONTENT },
          { type: "lesson", title: "L2", content: VALID_LESSON_CONTENT },
        ],
      },
      {
        title: "M2",
        steps: [
          { type: "lesson", title: "L3", content: VALID_LESSON_CONTENT },
          { type: "lesson", title: "L4", content: VALID_LESSON_CONTENT },
        ],
      },
    ]);
    const publishedCourse = makeCourseJson("Parcours Publié", [
      {
        title: "M1",
        steps: [
          { type: "lesson", title: "P1", content: VALID_LESSON_CONTENT },
          { type: "lesson", title: "P2", content: VALID_LESSON_CONTENT },
        ],
      },
      {
        title: "M2",
        steps: [
          { type: "lesson", title: "P3", content: VALID_LESSON_CONTENT },
          { type: "lesson", title: "P4", content: VALID_LESSON_CONTENT },
        ],
      },
    ]);
    writeFileSync(join(repoRoot, "parcours", "brouillon.json"), JSON.stringify(fallbackCourse));
    writeFileSync(join(repoRoot, "parcours", "published", "publie.json"), JSON.stringify(publishedCourse));

    const res = buildPocketCatalog({ repoRoot, outDir });
    expect(res.catalog.source).toBe("published");
    expect(res.courses).toHaveLength(1);
    expect(res.courses[0].title).toBe("Parcours Publié");
  });
});
