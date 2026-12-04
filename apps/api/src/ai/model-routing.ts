/** Gros modèle (LLM_MODEL) ou modèle léger (LLM_MODEL_FAST). */
export type ModelTier = "heavy" | "light";

/**
 * Répartition par défaut des tâches IA entre les deux modèles.
 * heavy : générations longues et structurées, notations et vérifications où la justesse prime.
 * light : échanges conversationnels courts et extractions simples, sensibles à la latence.
 */
export const DEFAULT_TASK_TIERS = {
  onboardingChat: "light",
  briefExtraction: "light",
  coursePlan: "heavy",
  stepGeneration: "heavy",
  quizVerification: "heavy",
  codeReview: "heavy",
  codeSimulation: "light",
  tutorChat: "light",
  reviewGeneration: "heavy",
  reviewGrading: "heavy",
  scenarioSetup: "heavy",
  scenarioTurn: "heavy",
  characterChat: "light",
  arenaQuestions: "heavy",
  arenaVerification: "heavy",
} as const satisfies Record<string, ModelTier>;

export type LlmTask = keyof typeof DEFAULT_TASK_TIERS;
export type TaskTiers = Record<LlmTask, ModelTier>;

/** Applique LLM_TASK_TIERS (ex. « scenarioTurn=light,tutorChat=heavy ») ; les entrées inconnues sont ignorées. */
export function parseTaskTiers(raw: string | undefined): TaskTiers {
  const tiers: TaskTiers = { ...DEFAULT_TASK_TIERS };
  for (const entry of (raw ?? "").split(",")) {
    const [task, tier] = entry.split("=").map((s) => s.trim());
    if (task in tiers && (tier === "heavy" || tier === "light")) tiers[task as LlmTask] = tier;
  }
  return tiers;
}
