import { CARDS, FAMILY_META, type ConceptCard } from "./catalog";

export type QuizKind = "definition" | "concept" | "tip";

export interface QuizQuestion {
  kind: QuizKind;
  prompt: string;
  options: string[];
  answer: number;
}

export const QUIZ_OPTIONS = 4;

function shuffle<T>(items: T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Leurres pris d'abord dans la même famille, puis le même domaine, puis le reste du catalogue. */
function distractors(card: ConceptCard, count: number, random: () => number): ConceptCard[] {
  const domain = FAMILY_META[card.family].domain;
  const others = CARDS.filter((c) => c.id !== card.id);
  const tiers = [
    others.filter((c) => c.family === card.family),
    others.filter((c) => c.family !== card.family && FAMILY_META[c.family].domain === domain),
    others.filter((c) => FAMILY_META[c.family].domain !== domain),
  ];
  return tiers.flatMap((t) => shuffle(t, random)).slice(0, count);
}

function question(kind: QuizKind, prompt: string, correct: string, wrong: string[], random: () => number): QuizQuestion {
  const options = shuffle([correct, ...wrong], random);
  return { kind, prompt, options, answer: options.indexOf(correct) };
}

/** Quiz de maîtrise d'une carte : 3 questions (définition, concept, bon réflexe), 4 choix chacune. */
export function buildCardQuiz(card: ConceptCard, random: () => number = Math.random): QuizQuestion[] {
  const pick = () => distractors(card, QUIZ_OPTIONS - 1, random);
  return [
    question("definition", `Que désigne « ${card.name} » ?`, card.definition, pick().map((c) => c.definition), random),
    question("concept", `Quel concept correspond à cette définition : « ${card.definition} »`, card.name, pick().map((c) => c.name), random),
    question("tip", `Quel bon réflexe est associé à « ${card.name} » ?`, card.tip, pick().map((c) => c.tip), random),
  ];
}
