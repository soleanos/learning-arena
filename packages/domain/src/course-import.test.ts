import { describe, expect, it } from "vitest";
import { formatFixPromptForChatGPT, parseCourseJsonText, validateCourseImport } from "./course-import";

const VALID_LESSON = {
  intro: "Bienvenue dans cette leçon d'introduction complète sur TypeScript.",
  sections: [
    { kind: "hook", emoji: "🎬", title: "Accroche", markdown: "Voici une accroche suffisamment longue pour dépasser vingt caractères." },
    { kind: "concept", emoji: "📖", title: "Concept", markdown: "Voici une explication claire et détaillée du concept étudié." },
    { kind: "recap", emoji: "✅", title: "Résumé", markdown: "Voici les points essentiels à retenir à la fin de la leçon." },
  ],
  quickChecks: [],
  keyTakeaways: ["Premier point essentiel", "Deuxième point essentiel"],
  mnemonic: null,
};

const VALID_QUIZ = {
  intro: "Testez vos connaissances sur le module.",
  questions: [1, 2, 3].map((i) => ({
    id: `q${i}`,
    kind: "single" as const,
    question: `Question numéro ${i} suffisamment détaillée ?`,
    code: null,
    codeLanguage: null,
    options: [
      { text: "Option A", correct: true, rationale: "Bonne réponse." },
      { text: "Option B", correct: false, rationale: "Faux, B ne convient pas." },
      { text: "Option C", correct: false, rationale: "Faux, C ne convient pas." },
    ],
    explanation: "Explication détaillée de la bonne réponse.",
    hint: null,
    difficulty: 1,
  })),
};

const VALID_GAME = {
  intro: "Associez chaque terme à sa définition.",
  game: {
    kind: "memory" as const,
    pairs: [
      { a: "Type", b: "Contrat de forme" },
      { a: "Interface", b: "Structure d'objet" },
      { a: "Union", b: "Choix entre plusieurs types" },
      { a: "Générique", b: "Type paramétré" },
    ],
  },
};

const sampleCourse = () => ({
  format: "arena-course" as const,
  version: 1 as const,
  brief: { topic: "TypeScript", level: "debutant", goal: "Écrire du code typé", isTechnical: true, codeLanguage: "typescript" },
  plan: {
    title: "TypeScript pratique",
    tagline: "Typage au quotidien",
    description: "Un parcours complet.",
    emoji: "🟦",
    color: "sky",
    skills: ["Typage statique"],
    estimatedMinutes: 90,
    modules: [
      {
        title: "Bases",
        description: "Découvrir les types",
        emoji: "📘",
        steps: [
          { type: "lesson", title: "Introduction", summary: "Comprendre les bases du typage", gameKind: null, content: VALID_LESSON },
          { type: "game", title: "Memory des types", summary: "Retrouver les paires de concepts", gameKind: null, content: VALID_GAME },
        ],
      },
      {
        title: "Validation",
        description: "Tester ses acquis",
        emoji: "🏆",
        steps: [
          { type: "lesson", title: "Bonnes pratiques", summary: "Éviter any et typer les API", gameKind: null, content: VALID_LESSON },
          { type: "boss", title: "Examen final", summary: "Valider l'ensemble du parcours", gameKind: null, content: VALID_QUIZ },
        ],
      },
    ],
  },
});

describe("course-import", () => {
  it("extrait un JSON entouré de balises Markdown ChatGPT", () => {
    const parsed = parseCourseJsonText('```json\n{"format":"arena-course","version":1}\n```');
    expect(parsed).toEqual({ ok: true, value: { format: "arena-course", version: 1 } });
  });

  it("valide un parcours complet et infère gameKind depuis content.game.kind", () => {
    const result = validateCourseImport(sampleCourse());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.totalSteps).toBe(4);
    expect(result.readySteps).toBe(4);
    expect(result.missing).toEqual([]);
    expect(result.invalid).toEqual([]);
    expect(result.data.plan.modules[0].steps[1].gameKind).toBe("memory");
  });

  it("rapporte précisément les étapes invalides ou manquantes et génère le prompt de correction ChatGPT", () => {
    const broken = sampleCourse();
    broken.plan.modules[0].steps[0].content = { intro: "trop court", sections: [] } as never;
    broken.plan.modules[1].steps[1].content = null as never;

    const result = validateCourseImport(broken);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.readySteps).toBe(2);
    expect(result.invalid).toHaveLength(1);
    expect(result.invalid[0]).toMatchObject({ moduleIndex: 1, stepIndex: 1, stepTitle: "Introduction" });
    expect(result.missing).toHaveLength(1);
    expect(result.missing[0]).toMatchObject({ moduleIndex: 2, stepIndex: 2, stepTitle: "Examen final" });

    const prompt = formatFixPromptForChatGPT(result);
    expect(prompt).toContain("Module 1 (« Bases »), étape 1 (« Introduction »");
    expect(prompt).toContain("Module 2 (« Validation »), étape 2 (« Examen final »");
  });
});
