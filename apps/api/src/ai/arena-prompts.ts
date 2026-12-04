import { z } from "zod";
import { ArenaQuestionBaseSchema, CATEGORY_META, QuestionCategorySchema, type QuestionCategory } from "@arena/domain/arena/questions";
import type { Level } from "@arena/domain/schemas";
import { PRO_STYLE } from "./practice-prompts";

export const GeneratedQuestionsSchema = z.object({
  questions: z
    .array(
      ArenaQuestionBaseSchema.omit({ id: true, category: true }).extend({ category: QuestionCategorySchema.optional() }).refine((q) => new Set(q.options.map((o) => o.toLowerCase())).size === 4, {
        message: "Options en double",
      }),
    )
    .min(3)
    .max(15),
});

const LEVEL_TEXT: Record<Level, string> = { debutant: "débutant", intermediaire: "intermédiaire", avance: "avancé" };

export function arenaQuestionMessages(input: { category: QuestionCategory | "mix"; count: number; level: Level; avoid: string[] }) {
  const theme = input.category === "mix" ? "toutes les catégories (code, architecture, données, sécurité, DevOps, agilité)" : CATEGORY_META[input.category].label;
  return [
    {
      role: "system" as const,
      content: `Tu rédiges des questions de quiz claires et concrètes pour des personnes qui apprennent et pratiquent les métiers du numérique (développement, architecture, données, sécurité, DevOps, agilité).
${PRO_STYLE}

Règles impératives :
- ${input.count} questions sur : ${theme}, niveau ${LEVEL_TEXT[input.level]} (difficulty ${input.level === "debutant" ? 1 : input.level === "intermediaire" ? 2 : 3}).
- Variez les sous-thèmes, les langages et les situations : diagnostic, lecture de code, choix de conception, cas concret. Ne reformulez pas une question déjà posée.
- Pour un mélange, répartissez les questions entre les catégories code, archi, data, security, devops, agile et renseignez "category".
- Questions concrètes et utiles en situation réelle (bonnes pratiques, pièges courants, fondamentaux), jamais de culture inutile ni de piège de formulation.
- Exactement 4 options courtes et de longueur comparable, une seule réponse indiscutablement correcte ; distracteurs plausibles.
- "answer" = index (0 à 3) de la bonne réponse, position variée d'une question à l'autre.
- explanation : 1 à 2 phrases qui enseignent pourquoi c'est la bonne réponse.
- Exactitude absolue ; en cas de doute sur un fait, choisissez une autre question.
${input.avoid.length ? `- Évitez ces questions déjà posées : ${input.avoid.slice(0, 20).join(" | ")}` : ""}
Répondez UNIQUEMENT avec ce JSON : {"questions":[{"category":"code","difficulty":${input.level === "debutant" ? 1 : input.level === "intermediaire" ? 2 : 3},"question":"...","options":["...","...","...","..."],"answer":2,"explanation":"..."}]}`,
    },
    { role: "user" as const, content: `Thème : ${theme}. Niveau : ${LEVEL_TEXT[input.level]}. Nombre : ${input.count}.` },
  ];
}

export function arenaVerifierMessages(questions: { id: string; question: string; options: string[] }[]) {
  return [
    {
      role: "system" as const,
      content: `Vous êtes un examinateur expert. Répondez à chaque question à choix unique en donnant l'index (0 à 3) de la bonne option. Si la question est ambiguë, fausse ou admet plusieurs réponses, renseignez "issue".
Répondez UNIQUEMENT avec ce JSON : {"answers":[{"id":"q1","answer":0,"issue":null}]}`,
    },
    { role: "user" as const, content: JSON.stringify(questions) },
  ];
}

export const ArenaVerifierSchema = z.object({
  answers: z.array(z.object({ id: z.string(), answer: z.number().int().min(0).max(3), issue: z.string().nullish() })),
});
