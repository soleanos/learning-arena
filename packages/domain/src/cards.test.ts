import { describe, expect, it } from "vitest";
import { CARD_DOMAINS, CARD_FAMILIES, CARDS, drawPack, FAMILY_META, familiesOf, RARITIES } from "./cards/catalog";
import { buildCardQuiz, QUIZ_OPTIONS } from "./cards/quiz";

describe("catalogue de cartes", () => {
  it("a des identifiants, noms, définitions et réflexes uniques (indispensable au quiz)", () => {
    for (const key of ["id", "name", "definition", "tip"] as const) {
      expect(new Set(CARDS.map((c) => c[key].toLowerCase())).size, key).toBe(CARDS.length);
    }
  });

  it("couvre chaque domaine et chaque famille avec toutes les raretés", () => {
    for (const d of CARD_DOMAINS) expect(familiesOf(d).length).toBeGreaterThan(0);
    for (const f of CARD_FAMILIES) {
      const cards = CARDS.filter((c) => c.family === f);
      expect(new Set(cards.map((c) => c.rarity)), `${f} (${FAMILY_META[f].domain})`).toEqual(new Set(["commune", "rare", "epique", "legendaire"]));
    }
  });

  it("garantit la rareté minimale de la dernière carte d'un booster", () => {
    for (let i = 0; i < 50; i++) {
      const pack = drawPack(5, Math.random, "epique");
      expect(pack).toHaveLength(5);
      expect(RARITIES.indexOf(pack[4].rarity)).toBeGreaterThanOrEqual(RARITIES.indexOf("epique"));
    }
  });
});

describe("quiz de maîtrise", () => {
  it("génère 3 questions à 4 choix uniques dont un seul correspond à la carte", () => {
    for (const card of CARDS) {
      const quiz = buildCardQuiz(card);
      expect(quiz.map((q) => q.kind)).toEqual(["definition", "concept", "tip"]);
      for (const q of quiz) {
        expect(q.options).toHaveLength(QUIZ_OPTIONS);
        expect(new Set(q.options).size).toBe(QUIZ_OPTIONS);
      }
      expect(quiz[0].options[quiz[0].answer]).toBe(card.definition);
      expect(quiz[1].options[quiz[1].answer]).toBe(card.name);
      expect(quiz[2].options[quiz[2].answer]).toBe(card.tip);
    }
  });

  it("choisit les leurres dans la même famille en priorité", () => {
    const card = CARDS.find((c) => c.id === "taeg")!;
    const quiz = buildCardQuiz(card);
    const family = new Set(CARDS.filter((c) => c.family === card.family).map((c) => c.name));
    expect(quiz[1].options.every((o) => family.has(o))).toBe(true);
  });

  it("ne place pas toujours la bonne réponse au même endroit", () => {
    const card = CARDS[0];
    const positions = new Set(Array.from({ length: 40 }, () => buildCardQuiz(card)[0].answer));
    expect(positions.size).toBeGreaterThan(1);
  });
});
