import { z } from "zod";
import {
  BriefSchema,
  CoursePlanSchema,
  PlanModuleSchema,
  PlanStepSchema,
  contentSchemaFor,
  type GameContent,
  type GameKind,
  type StepType,
} from "./schemas";

export const EXPORT_FORMAT = "arena-course";

export const ExportStepSchema = PlanStepSchema.extend({ content: z.unknown().nullish() });
export const ExportPlanSchema = CoursePlanSchema.extend({
  modules: z.array(PlanModuleSchema.extend({ steps: z.array(ExportStepSchema).min(2).max(10) })).min(2).max(8),
});
export const CourseImportSchema = z.object({
  format: z.literal(EXPORT_FORMAT),
  version: z.literal(1),
  brief: BriefSchema,
  plan: ExportPlanSchema,
});
export type CourseImportInput = z.infer<typeof CourseImportSchema>;

export interface StepLocation {
  moduleIndex: number;
  stepIndex: number;
  moduleTitle: string;
  stepTitle: string;
  type: StepType;
  gameKind: GameKind | null;
}

export interface StepValidationError extends StepLocation {
  issues: string[];
}

export type CourseImportValidation =
  | {
      ok: false;
      structureErrors: string[];
    }
  | {
      ok: true;
      data: CourseImportInput;
      totalSteps: number;
      readySteps: number;
      parsedContents: (unknown | null)[];
      missing: StepLocation[];
      invalid: StepValidationError[];
    };

/** Extrait et parse un JSON éventuellement entouré de balises Markdown ```json ... ``` (sortie ChatGPT). */
export function parseCourseJsonText(rawText: string): { ok: true; value: unknown } | { ok: false; error: string } {
  const trimmed = rawText.trim();
  if (!trimmed) return { ok: false, error: "Aucun JSON fourni." };
  const stripped = trimmed.replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, "$1").trim();
  try {
    return { ok: true, value: JSON.parse(stripped) };
  } catch (error) {
    return { ok: false, error: `JSON invalide : ${(error as Error).message}` };
  }
}

function formatZodIssues(issues: z.core.$ZodIssue[]): string[] {
  return issues.slice(0, 12).map((issue) => {
    const path = issue.path.length ? issue.path.join(".") : "(racine)";
    return `${path} : ${issue.message}`;
  });
}

/**
 * Valide un parcours exporté/créé hors Arena (structure + contenu de chaque étape).
 * Infère automatiquement `gameKind` sur les étapes `game` si seul `content.game.kind` est renseigné.
 */
export function validateCourseImport(raw: unknown): CourseImportValidation {
  const top = CourseImportSchema.safeParse(raw);
  if (!top.success) {
    return { ok: false, structureErrors: formatZodIssues(top.error.issues) };
  }

  const data = top.data;
  const parsedContents: (unknown | null)[] = [];
  const missing: StepLocation[] = [];
  const invalid: StepValidationError[] = [];
  let readySteps = 0;

  const normalizedModules = data.plan.modules.map((mod, moduleIndex) => ({
    ...mod,
    steps: mod.steps.map((step, stepIndex) => {
      const location: StepLocation = {
        moduleIndex: moduleIndex + 1,
        stepIndex: stepIndex + 1,
        moduleTitle: mod.title,
        stepTitle: step.title,
        type: step.type,
        gameKind: step.gameKind ?? null,
      };
      if (step.content == null) {
        parsedContents.push(null);
        missing.push(location);
        return step;
      }
      const parsed = contentSchemaFor(step.type).safeParse(step.content);
      if (!parsed.success) {
        parsedContents.push(null);
        invalid.push({ ...location, issues: formatZodIssues(parsed.error.issues) });
        return step;
      }
      let nextGameKind = step.gameKind ?? null;
      if (step.type === "game") {
        const contentKind = (parsed.data as GameContent).game.kind;
        if (nextGameKind && nextGameKind !== contentKind) {
          parsedContents.push(null);
          invalid.push({
            ...location,
            issues: [`gameKind (${nextGameKind}) ne correspond pas à content.game.kind (${contentKind})`],
          });
          return step;
        }
        nextGameKind = contentKind;
      }
      parsedContents.push(parsed.data);
      readySteps++;
      return { ...step, gameKind: nextGameKind };
    }),
  }));

  return {
    ok: true,
    data: { ...data, plan: { ...data.plan, modules: normalizedModules } },
    totalSteps: parsedContents.length,
    readySteps,
    parsedContents,
    missing,
    invalid,
  };
}

/** Génère un message prêt à coller dans ChatGPT pour corriger toutes les erreurs détectées. */
export function formatFixPromptForChatGPT(validation: CourseImportValidation): string {
  const lines = [
    "Le fichier JSON du parcours Arena a des erreurs de validation. Corrige uniquement les points ci-dessous et régénère le fichier .json téléchargeable complet :",
    "",
  ];
  if (!validation.ok) {
    lines.push("Erreurs de structure :");
    for (const err of validation.structureErrors) lines.push(`- ${err}`);
    return lines.join("\n");
  }
  if (validation.invalid.length) {
    lines.push("Étapes avec contenu invalide :");
    for (const step of validation.invalid) {
      lines.push(`- Module ${step.moduleIndex} (« ${step.moduleTitle} »), étape ${step.stepIndex} (« ${step.stepTitle} », type=${step.type}) :`);
      for (const issue of step.issues) lines.push(`  • ${issue}`);
    }
    lines.push("");
  }
  if (validation.missing.length) {
    lines.push("Étapes sans contenu (content manquant ou null — à remplir intégralement) :");
    for (const step of validation.missing) {
      lines.push(`- Module ${step.moduleIndex} (« ${step.moduleTitle} »), étape ${step.stepIndex} (« ${step.stepTitle} », type=${step.type}${step.gameKind ? `, gameKind=${step.gameKind}` : ""})`);
    }
  }
  return lines.join("\n").trim();
}
