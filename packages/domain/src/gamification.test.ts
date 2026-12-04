import { describe, expect, it } from "vitest";
import { companionFromItem, companionStage, nextEvolutionLevel } from "./companions";
import { computeHeatmap, computeStats, computeStepXp, evaluateBadges, levelFromXp, nextStreak, xpForLevel } from "./gamification";

describe("compagnons", () => {
  it("évoluent aux niveaux 3, 6 et 10", () => {
    expect([1, 2, 3, 5, 6, 9, 10, 25].map(companionStage)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    expect([1, 3, 9, 10].map(nextEvolutionLevel)).toEqual([3, 6, 10, null]);
  });

  it("ne reconnaissent que les articles de compagnon connus", () => {
    expect(companionFromItem("companion-folio")).toBe("folio");
    expect(companionFromItem("companion-dragon")).toBeNull();
    expect(companionFromItem(null)).toBeNull();
  });
});

describe("gamification", () => {
  it("calcule les niveaux de façon croissante", () => {
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(100);
    expect(xpForLevel(3)).toBe(250);
    expect(levelFromXp(0)).toEqual({ level: 1, current: 0, needed: 100 });
    expect(levelFromXp(260)).toEqual({ level: 3, current: 10, needed: 200 });
  });

  it("gère la série de jours", () => {
    expect(nextStreak(null, "2026-01-10", 0)).toBe(1);
    expect(nextStreak("2026-01-10", "2026-01-10", 3)).toBe(3);
    expect(nextStreak("2026-01-09", "2026-01-10", 3)).toBe(4);
    expect(nextStreak("2026-01-05", "2026-01-10", 3)).toBe(1);
    expect(nextStreak("2026-02-28", "2026-03-01", 2)).toBe(3);
  });

  it("n'accorde des XP qu'au-delà du seuil de réussite", () => {
    expect(computeStepXp("quiz", 2, 10)).toMatchObject({ xp: 0, passed: false });
    expect(computeStepXp("quiz", 10, 10)).toMatchObject({ xp: 50, passed: true });
    expect(computeStepXp("lesson", 0, 2)).toMatchObject({ xp: 20, passed: true });
    expect(computeStepXp("code", 69, 100).passed).toBe(false);
    expect(computeStepXp("code", 70, 100).passed).toBe(true);
    expect(computeStepXp("boss", 6, 10).passed).toBe(true);
  });

  it("dérive statistiques, badges et heatmap de l'activité", () => {
    const now = new Date("2026-05-10T12:00:00Z");
    const rows = [
      { kind: "course_created", xp: 0, meta: {}, createdAt: "2026-05-09T10:00:00Z" },
      { kind: "step_completed", xp: 50, meta: { type: "quiz", perfect: true, passed: true }, createdAt: "2026-05-10T10:00:00Z" },
      { kind: "step_completed", xp: 60, meta: { type: "code", passed: true }, createdAt: "2026-05-10T11:00:00Z" },
      { kind: "step_replayed", xp: 0, meta: { type: "game", gameKind: "memory", perfect: true, passed: true }, createdAt: "2026-05-10T11:30:00Z" },
    ];
    const stats = computeStats(rows);
    expect(stats).toMatchObject({ stepsCompleted: 2, coursesCreated: 1, perfectQuizzes: 1, codePassed: 1, memoryPerfect: 1 });
    expect(evaluateBadges(stats, 3, new Set(["premiers-pas"])).sort()).toEqual(["codeur", "elephant", "sans-faute", "serie-3"]);
    const heatmap = computeHeatmap(rows, 3, now);
    expect(heatmap).toEqual([
      { date: "2026-05-08", xp: 0 },
      { date: "2026-05-09", xp: 0 },
      { date: "2026-05-10", xp: 110 },
    ]);
  });

  it("compte arène, cartes et publication pour les nouveaux badges", () => {
    const at = "2026-05-10T10:00:00Z";
    const stats = computeStats([
      { kind: "card_mastered", xp: 10, meta: {}, createdAt: at },
      { kind: "card_battle", xp: 5, meta: { outcome: "victory" }, createdAt: at },
      { kind: "card_battle", xp: 1, meta: { outcome: "defeat" }, createdAt: at },
      { kind: "arena_room", xp: 20, meta: { rank: 1 }, createdAt: at },
      { kind: "arena_challenge", xp: 20, meta: { kind: "throne" }, createdAt: at },
      { kind: "course_published", xp: 0, meta: {}, createdAt: at },
    ]);
    expect(stats).toMatchObject({ cardsMastered: 1, battlesWon: 1, roomWins: 1, roomPodiums: 1, throneChallenges: 1, coursesPublished: 1 });
    const badges = evaluateBadges(stats, 1, new Set(), { level: 1, bestStreak: 1, cardsOwned: 1, legendaryOwned: 1, cosmeticsOwned: 0, festiveOwned: 1 });
    expect(badges).toEqual(expect.arrayContaining(["premier-concept", "duelliste", "main-legendaire", "esprit-fetes"]));
    expect(badges).not.toContain("erudit");
  });
});
