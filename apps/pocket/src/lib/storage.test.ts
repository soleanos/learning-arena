import { describe, expect, it } from "vitest";
import {
  buildCourseRuntimeView,
  createDefaultState,
  exportBackup,
  importBackup,
  recordStepCompletion,
} from "./storage";
import type { PocketCourseDetail } from "./types";

const SAMPLE_COURSE: PocketCourseDetail = {
  slug: "demo-course",
  title: "Démo Offline",
  tagline: "Tagline",
  description: "Description",
  emoji: "🎓",
  color: "violet",
  level: "debutant",
  topic: "Tests",
  skills: ["Test"],
  estimatedMinutes: 20,
  readySteps: 3,
  totalPlannedSteps: 3,
  moduleCount: 1,
  stepBreakdown: { lesson: 1, quiz: 1, code: 0, game: 0, flashcards: 0, boss: 1 },
  authorName: null,
  authorAvatar: null,
  publishedAt: null,
  exportedAt: null,
  brief: {
    topic: "Tests",
    level: "debutant",
    goal: "",
    timePerDay: "15 min",
    isTechnical: false,
    codeLanguage: null,
    codeExercises: "none",
    language: "français",
    interests: null,
  },
  modules: [
    {
      id: "m1",
      position: 0,
      title: "Module 1",
      description: "",
      emoji: "📘",
      steps: [
        { id: "demo-course:m1:lesson:1", position: 0, type: "lesson", gameKind: null, title: "Leçon 1", summary: "S1", content: {} },
        { id: "demo-course:m1:quiz:2", position: 1, type: "quiz", gameKind: null, title: "Quiz 1", summary: "S2", content: {} },
        { id: "demo-course:m1:boss:3", position: 2, type: "boss", gameKind: null, title: "Boss", summary: "S3", content: {} },
      ],
    },
  ],
};

describe("Pocket storage & progression", () => {
  it("déverrouille séquentiellement puis autorise l'accès libre", () => {
    let state = createDefaultState("2026-12-04T10:00:00.000Z");
    let view = buildCourseRuntimeView(SAMPLE_COURSE, state);

    expect(view.modules[0].steps.map((s) => s.status)).toEqual(["available", "locked", "locked"]);
    expect(view.nextStepId).toBe("demo-course:m1:lesson:1");

    state = { ...state, preferences: { ...state.preferences, freeBrowse: true } };
    view = buildCourseRuntimeView(SAMPLE_COURSE, state);
    expect(view.modules[0].steps.map((s) => s.status)).toEqual(["available", "available", "available"]);
  });

  it("attribue XP uniquement à la première réussite, garde le meilleur score et débloque les badges", () => {
    const state0 = createDefaultState("2026-12-04T10:00:00.000Z");
    const stepLesson = SAMPLE_COURSE.modules[0].steps[0];
    const stepQuiz = SAMPLE_COURSE.modules[0].steps[1];
    const stepBoss = SAMPLE_COURSE.modules[0].steps[2];

    // Échec du quiz (< 50 %) -> aucun XP ni complétion
    const failQuiz = recordStepCompletion(state0, SAMPLE_COURSE, stepQuiz, 1, 10, { today: "2026-12-04" });
    expect(failQuiz.reward.passed).toBe(false);
    expect(failQuiz.reward.xpGained).toBe(0);
    expect(failQuiz.nextState).toBe(state0);

    // Leçon 1 réussie
    const r1 = recordStepCompletion(state0, SAMPLE_COURSE, stepLesson, 1, 1, { today: "2026-12-04" });
    expect(r1.reward.passed).toBe(true);
    expect(r1.reward.firstCompletion).toBe(true);
    expect(r1.reward.xpGained).toBe(20);
    expect(r1.reward.newBadges.some((b) => b.id === "premiers-pas")).toBe(true);
    expect(r1.reward.nextStepId).toBe(stepQuiz.id);

    // Rejouer la leçon -> 0 XP supplémentaire
    const r1Replay = recordStepCompletion(r1.nextState, SAMPLE_COURSE, stepLesson, 1, 1, { today: "2026-12-04" });
    expect(r1Replay.reward.firstCompletion).toBe(false);
    expect(r1Replay.reward.xpGained).toBe(0);

    // Quiz réussi à 60 % puis rejoué à 100 % -> meilleur score conservé
    const r2 = recordStepCompletion(r1Replay.nextState, SAMPLE_COURSE, stepQuiz, 6, 10, { today: "2026-12-04" });
    expect(r2.reward.passed).toBe(true);
    const r2Better = recordStepCompletion(r2.nextState, SAMPLE_COURSE, stepQuiz, 10, 10, { today: "2026-12-04" });
    expect(r2Better.nextState.steps[stepQuiz.id].score).toBe(10);
    expect(r2Better.reward.newBadges.some((b) => b.id === "sans-faute")).toBe(true);

    // Boss réussi -> parcours complété + badge diplome & boss-slayer
    const r3 = recordStepCompletion(r2Better.nextState, SAMPLE_COURSE, stepBoss, 10, 10, { today: "2026-12-05" });
    expect(r3.reward.courseCompleted).toBe(true);
    expect(r3.reward.user.streak).toBe(2);
    expect(r3.reward.newBadges.some((b) => b.id === "boss-slayer")).toBe(true);
    expect(r3.reward.newBadges.some((b) => b.id === "diplome")).toBe(true);

    const view = buildCourseRuntimeView(SAMPLE_COURSE, r3.nextState);
    expect(view.completedAt).not.toBeNull();
    expect(view.progress).toEqual({ completed: 3, total: 3 });
  });

  it("exporte et importe une sauvegarde JSON valide", () => {
    const state0 = createDefaultState("2026-12-04T10:00:00.000Z");
    const r1 = recordStepCompletion(state0, SAMPLE_COURSE, SAMPLE_COURSE.modules[0].steps[0], 1, 1, { today: "2026-12-04" });
    const backup = exportBackup(r1.nextState);
    const restored = importBackup(backup);

    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.state.user.xp).toBe(20);
      expect(restored.state.earnedBadgeIds).toContain("premiers-pas");
    }

    const bad = importBackup("{invalid");
    expect(bad.ok).toBe(false);
  });
});
