/** Compagnons d'apprentissage : chaque joueur en choisit un, qui évolue avec son niveau. */

export const COMPANION_IDS = ["pip", "folio", "tilio", "lumi"] as const;
export type CompanionId = (typeof COMPANION_IDS)[number];

/** Niveau requis pour chaque stade d'évolution (stade 0 au niveau 1). */
export const COMPANION_STAGE_LEVELS = [1, 3, 6, 10] as const;
export type CompanionStage = 0 | 1 | 2 | 3;

export interface CompanionStageInfo {
  name: string;
  blurb: string;
}

export interface CompanionInfo {
  id: CompanionId;
  itemId: string;
  name: string;
  species: string;
  emoji: string;
  /** Présentation utilisée par le tuteur IA (« Vous êtes … »). */
  persona: string;
  tagline: string;
  stages: [CompanionStageInfo, CompanionStageInfo, CompanionStageInfo, CompanionStageInfo];
}

export const COMPANIONS: Record<CompanionId, CompanionInfo> = {
  pip: {
    id: "pip",
    itemId: "companion-pip",
    name: "Pip",
    species: "petit robot",
    emoji: "🤖",
    persona: "Pip, le petit robot pédagogue d'Arena",
    tagline: "Curieux, précis, toujours partant pour démonter un problème.",
    stages: [
      { name: "Prototype", blurb: "Une antenne, un écran, beaucoup de curiosité." },
      { name: "Assembleur", blurb: "Des bras tout neufs pour bricoler vos idées." },
      { name: "Ingénieur", blurb: "Propulseurs allumés, plus rien ne l'arrête." },
      { name: "Méca-sage", blurb: "Blindage doré et anneaux d'orbite : la sagesse des machines." },
    ],
  },
  folio: {
    id: "folio",
    itemId: "companion-folio",
    name: "Folio",
    species: "renard",
    emoji: "🦊",
    persona: "Folio, le renard collectionneur d'idées d'Arena",
    tagline: "Rusé, attentif, il range chaque idée dans sa sacoche.",
    stages: [
      { name: "Renardeau", blurb: "Grandes oreilles, petites pattes, regard malin." },
      { name: "Éclaireur", blurb: "Une sacoche pour ses premières trouvailles." },
      { name: "Érudit", blurb: "Sa queue s'étoffe, son carnet déborde." },
      { name: "Renard des arcanes", blurb: "Trois queues lumineuses et des pages qui volent." },
    ],
  },
  tilio: {
    id: "tilio",
    itemId: "companion-tilio",
    name: "Tilio",
    species: "jeune arbre",
    emoji: "🌳",
    persona: "Tilio, le jeune arbre patient et bienveillant d'Arena",
    tagline: "Il grandit à chaque leçon, racine après racine.",
    stages: [
      { name: "Graine", blurb: "Deux feuilles à peine sorties de terre." },
      { name: "Pousse", blurb: "Une tige souple et ses premières branches." },
      { name: "Jeune arbre", blurb: "Un feuillage dense où nichent vos acquis." },
      { name: "Grand chêne", blurb: "Fleurs, glands et lucioles : un savoir bien enraciné." },
    ],
  },
  lumi: {
    id: "lumi",
    itemId: "companion-lumi",
    name: "Lumi",
    species: "chouette",
    emoji: "🦉",
    persona: "Lumi, la chouette pédagogue d'Arena",
    tagline: "La chouette des débuts, toujours là pour éclairer la route.",
    stages: [
      { name: "Chouetteau", blurb: "Une boule de plumes aux yeux immenses." },
      { name: "Apprentie", blurb: "Le mortier sur la tête, prête pour les cours." },
      { name: "Savante", blurb: "Aigrettes dressées et parchemin sous l'aile." },
      { name: "Grande Lumi", blurb: "Une constellation veille au-dessus d'elle." },
    ],
  },
};

export const DEFAULT_COMPANION: CompanionId = "lumi";

export function isCompanionId(value: unknown): value is CompanionId {
  return typeof value === "string" && (COMPANION_IDS as readonly string[]).includes(value);
}

/** Identifiant de compagnon à partir de l'article équipé (« companion-pip ») ; null si aucun choix valide. */
export function companionFromItem(itemId: string | null | undefined): CompanionId | null {
  const id = itemId?.replace(/^companion-/, "");
  return isCompanionId(id) ? id : null;
}

export function companionStage(level: number): CompanionStage {
  let stage = 0;
  COMPANION_STAGE_LEVELS.forEach((min, i) => {
    if (level >= min) stage = i;
  });
  return stage as CompanionStage;
}

/** Niveau de la prochaine évolution, ou null au stade final. */
export function nextEvolutionLevel(level: number): number | null {
  return COMPANION_STAGE_LEVELS.find((min) => min > level) ?? null;
}
