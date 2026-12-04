import type { BadgeView, StepType, UserStats } from "./schemas";
import { now as clockNow } from "./clock";

/* Niveaux : chaque niveau demande un peu plus d'XP que le précédent. */
export function xpForLevel(level: number): number {
  // XP cumulée nécessaire pour atteindre `level` (niveau 1 = 0 XP).
  let total = 0;
  for (let l = 1; l < level; l++) total += 100 + (l - 1) * 50;
  return total;
}

export function levelFromXp(xp: number): { level: number; current: number; needed: number } {
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  const base = xpForLevel(level);
  return { level, current: xp - base, needed: xpForLevel(level + 1) - base };
}

const LEVEL_TITLES = [
  "Curieux·se",
  "Apprenti·e",
  "Explorateur·rice",
  "Aventurier·ère",
  "Initié·e",
  "Expert·e en herbe",
  "Virtuose",
  "Maître·sse",
  "Sage",
  "Légende",
];

export function levelTitle(level: number): string {
  return LEVEL_TITLES[Math.min(level - 1, LEVEL_TITLES.length - 1)];
}

const BASE_XP: Record<StepType, number> = {
  lesson: 20,
  flashcards: 15,
  game: 30,
  quiz: 40,
  code: 60,
  boss: 100,
};

export const PASS_THRESHOLD: Record<StepType, number> = {
  lesson: 0,
  flashcards: 0,
  game: 0,
  quiz: 0.5,
  code: 0.7,
  boss: 0.6,
};

export function computeStepXp(type: StepType, score: number, maxScore: number): { xp: number; passed: boolean; ratio: number } {
  const ratio = maxScore > 0 ? Math.max(0, Math.min(1, score / maxScore)) : 0;
  const passed = ratio >= PASS_THRESHOLD[type];
  if (!passed) return { xp: 0, passed, ratio };
  const base = BASE_XP[type];
  const perfectBonus = ratio === 1 && type !== "lesson" && type !== "flashcards" ? Math.round(base * 0.25) : 0;
  const scaled = type === "lesson" || type === "flashcards" ? base : Math.round(base * (0.5 + ratio * 0.5));
  return { xp: scaled + perfectBonus, passed, ratio };
}

/** Dates au format AAAA-MM-JJ. */
export function nextStreak(lastActive: string | null, today: string, current: number): number {
  if (!lastActive) return 1;
  if (lastActive === today) return Math.max(current, 1);
  const diffDays = Math.round((Date.parse(today) - Date.parse(lastActive)) / 86_400_000);
  return diffDays === 1 ? current + 1 : 1;
}

export function todayIso(date = clockNow()): string {
  return date.toISOString().slice(0, 10);
}

/** Contexte hors journal d'activité : niveau, record de série, collection et inventaire. */
export interface BadgeExtras {
  level: number;
  bestStreak: number;
  cardsOwned: number;
  legendaryOwned: number;
  cosmeticsOwned: number;
  festiveOwned: number;
}

const NO_EXTRAS: BadgeExtras = { level: 1, bestStreak: 0, cardsOwned: 0, legendaryOwned: 0, cosmeticsOwned: 0, festiveOwned: 0 };

export type BadgeCategory = "apprentissage" | "regularite" | "pratique" | "arene" | "cartes" | "collection";

interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  emoji: string;
  category: BadgeCategory;
  earned: (stats: UserStats, streak: number, extras: BadgeExtras) => boolean;
}

const best = (streak: number, x: BadgeExtras) => Math.max(streak, x.bestStreak);

export const BADGES: BadgeDefinition[] = [
  { id: "premiers-pas", name: "Premiers pas", description: "Terminer ta toute première étape", emoji: "👣", category: "apprentissage", earned: (s) => s.stepsCompleted >= 1 },
  { id: "sans-faute", name: "Sans faute", description: "Réussir un quiz à 100 %", emoji: "🎯", category: "apprentissage", earned: (s) => s.perfectQuizzes >= 1 },
  { id: "codeur", name: "Mains dans le code", description: "Valider un exercice de code", emoji: "💻", category: "apprentissage", earned: (s) => s.codePassed >= 1 },
  { id: "boss-slayer", name: "Tueur·se de boss", description: "Vaincre un boss de fin de parcours", emoji: "🐉", category: "apprentissage", earned: (s) => s.bossesBeaten >= 1 },
  { id: "elephant", name: "Mémoire d'éléphant", description: "Finir un memory sans aucune erreur", emoji: "🐘", category: "apprentissage", earned: (s) => s.memoryPerfect >= 1 },
  { id: "explorateur", name: "Explorateur·rice", description: "Créer 3 parcours différents", emoji: "🧭", category: "apprentissage", earned: (s) => s.coursesCreated >= 3 },
  { id: "diplome", name: "Diplômé·e", description: "Terminer un parcours complet", emoji: "🎓", category: "apprentissage", earned: (s) => s.coursesCompleted >= 1 },
  { id: "curieux", name: "Esprit curieux", description: "Poser 5 questions au tuteur", emoji: "🦉", category: "apprentissage", earned: (s) => s.tutorQuestions >= 5 },
  { id: "marathon", name: "Marathonien·ne", description: "Terminer 25 étapes", emoji: "🏃", category: "apprentissage", earned: (s) => s.stepsCompleted >= 25 },
  { id: "serie-3", name: "En feu", description: "3 jours d'apprentissage d'affilée", emoji: "🔥", category: "regularite", earned: (_s, streak) => streak >= 3 },
  { id: "serie-7", name: "Inarrêtable", description: "7 jours d'apprentissage d'affilée", emoji: "⚡", category: "regularite", earned: (_s, streak) => streak >= 7 },
  { id: "perfectionniste", name: "Perfectionniste", description: "Réussir 5 quiz à 100 %", emoji: "💎", category: "apprentissage", earned: (s) => s.perfectQuizzes >= 5 },
  { id: "relecteur", name: "Premier relecteur", description: "Terminer une première revue de merge request", emoji: "🔍", category: "pratique", earned: (s) => s.reviewsDone >= 1 },
  { id: "oeil-de-lynx", name: "Œil de lynx", description: "Obtenir au moins 85/100 sur une revue de code", emoji: "🦅", category: "pratique", earned: (s) => s.reviewsExcellent >= 1 },
  { id: "gardien", name: "Gardien du code", description: "Réaliser 5 revues de merge request", emoji: "🛡️", category: "pratique", earned: (s) => s.reviewsDone >= 5 },
  { id: "en-situation", name: "Sur le terrain", description: "Terminer une première mise en situation", emoji: "🎭", category: "pratique", earned: (s) => s.scenariosDone >= 1 },
  { id: "stratege", name: "Stratège", description: "Obtenir au moins 80/100 sur une mise en situation", emoji: "♟️", category: "pratique", earned: (s) => s.scenariosExcellent >= 1 },
  { id: "polyvalent", name: "Polyvalence", description: "Réussir une mise en situation dans 3 rôles différents", emoji: "🧩", category: "pratique", earned: (s) => s.scenarioRoles >= 3 },

  { id: "assidu", name: "Élève assidu·e", description: "Terminer 10 étapes", emoji: "📚", category: "apprentissage", earned: (s) => s.stepsCompleted >= 10 },
  { id: "centurion", name: "Centurion", description: "Terminer 100 étapes", emoji: "🏛️", category: "apprentissage", earned: (s) => s.stepsCompleted >= 100 },
  { id: "triple-diplome", name: "Triple diplôme", description: "Terminer 3 parcours complets", emoji: "📜", category: "apprentissage", earned: (s) => s.coursesCompleted >= 3 },
  { id: "bibliotheque", name: "Bibliothèque vivante", description: "Terminer 10 parcours complets", emoji: "🏆", category: "apprentissage", earned: (s) => s.coursesCompleted >= 10 },
  { id: "architecte", name: "Architecte du savoir", description: "Créer 10 parcours", emoji: "🏗️", category: "apprentissage", earned: (s) => s.coursesCreated >= 10 },
  { id: "auteur", name: "Auteur·e publié·e", description: "Voir un de ses parcours publié pour toute la communauté", emoji: "✍️", category: "apprentissage", earned: (s) => s.coursesPublished >= 1 },
  { id: "esprit-equipe", name: "Esprit d'équipe", description: "Suivre un parcours public créé par un·e collègue", emoji: "🤝", category: "apprentissage", earned: (s) => s.coursesAdopted >= 1 },
  { id: "codeur-confirme", name: "Codeur·se confirmé·e", description: "Valider 10 exercices de code", emoji: "⌨️", category: "apprentissage", earned: (s) => s.codePassed >= 10 },
  { id: "chasseur-boss", name: "Chasseur·se de boss", description: "Vaincre 5 boss", emoji: "🗡️", category: "apprentissage", earned: (s) => s.bossesBeaten >= 5 },
  { id: "machine-100", name: "Machine à 100 %", description: "Réussir 20 quiz à 100 %", emoji: "🤖", category: "apprentissage", earned: (s) => s.perfectQuizzes >= 20 },
  { id: "photographique", name: "Mémoire photographique", description: "Finir 3 memory sans aucune erreur", emoji: "📸", category: "apprentissage", earned: (s) => s.memoryPerfect >= 3 },
  { id: "insatiable", name: "Insatiable", description: "Poser 25 questions au tuteur", emoji: "🧠", category: "apprentissage", earned: (s) => s.tutorQuestions >= 25 },

  { id: "serie-14", name: "Deux semaines de feu", description: "Atteindre une série de 14 jours", emoji: "🌋", category: "regularite", earned: (_s, st, x) => best(st, x) >= 14 },
  { id: "serie-30", name: "Pleine lune", description: "Atteindre une série de 30 jours", emoji: "🌕", category: "regularite", earned: (_s, st, x) => best(st, x) >= 30 },
  { id: "serie-100", name: "Centenaire", description: "Atteindre une série de 100 jours", emoji: "💯", category: "regularite", earned: (_s, st, x) => best(st, x) >= 100 },
  { id: "niveau-5", name: "Étoile montante", description: "Atteindre le niveau 5", emoji: "⭐", category: "regularite", earned: (_s, _st, x) => x.level >= 5 },
  { id: "niveau-10", name: "Légende", description: "Atteindre le niveau 10", emoji: "🌟", category: "regularite", earned: (_s, _st, x) => x.level >= 10 },
  { id: "niveau-20", name: "Transcendance", description: "Atteindre le niveau 20", emoji: "🪐", category: "regularite", earned: (_s, _st, x) => x.level >= 20 },

  { id: "revieweur-elite", name: "Revieweur·se d'élite", description: "Réaliser 15 revues de merge request", emoji: "🧐", category: "pratique", earned: (s) => s.reviewsDone >= 15 },
  { id: "veteran", name: "Vétéran du terrain", description: "Terminer 10 mises en situation", emoji: "🎖️", category: "pratique", earned: (s) => s.scenariosDone >= 10 },
  { id: "cameleon", name: "Caméléon", description: "Réussir une mise en situation dans 5 rôles différents", emoji: "🦎", category: "pratique", earned: (s) => s.scenarioRoles >= 5 },

  { id: "gladiateur", name: "Gladiateur·rice", description: "Relever un premier défi de l'arène", emoji: "⚔️", category: "arene", earned: (s) => s.arenaChallenges >= 1 },
  { id: "habitue-arene", name: "Habitué·e de l'arène", description: "Relever 20 défis de l'arène", emoji: "🏟️", category: "arene", earned: (s) => s.arenaChallenges >= 20 },
  { id: "rituel", name: "Rituel quotidien", description: "Relever 7 défis du jour", emoji: "☀️", category: "arene", earned: (s) => s.dailyChallenges >= 7 },
  { id: "pretendant", name: "Prétendant·e au trône", description: "Défier un Trône", emoji: "🪑", category: "arene", earned: (s) => s.throneChallenges >= 1 },
  { id: "podium", name: "Sur le podium", description: "Finir dans le top 3 d'une salle en direct", emoji: "🥉", category: "arene", earned: (s) => s.roomPodiums >= 1 },
  { id: "champion-salle", name: "Champion·ne de salle", description: "Gagner une salle en direct", emoji: "🥇", category: "arene", earned: (s) => s.roomWins >= 1 },
  { id: "table-ronde", name: "Chevalier·ère de la Table", description: "Gagner une partie de la Table du Savoir", emoji: "🏰", category: "arene", earned: (s) => s.tableWins >= 1 },
  { id: "pilier-table", name: "Pilier de la Table", description: "Jouer 10 parties de la Table du Savoir", emoji: "🍽️", category: "arene", earned: (s) => s.tablesPlayed >= 10 },

  { id: "premier-concept", name: "Concept acquis", description: "Maîtriser une première carte grâce à son quiz", emoji: "💡", category: "cartes", earned: (s) => s.cardsMastered >= 1 },
  { id: "erudit", name: "Érudit·e", description: "Maîtriser 10 cartes", emoji: "📖", category: "cartes", earned: (s) => s.cardsMastered >= 10 },
  { id: "encyclopedie", name: "Encyclopédie vivante", description: "Maîtriser 50 cartes", emoji: "🗃️", category: "cartes", earned: (s) => s.cardsMastered >= 50 },
  { id: "duelliste", name: "Premier duel", description: "Gagner un duel de concepts", emoji: "🤺", category: "cartes", earned: (s) => s.battlesWon >= 1 },
  { id: "maitre-duel", name: "Maître·sse duelliste", description: "Gagner 10 duels de concepts", emoji: "🃏", category: "cartes", earned: (s) => s.battlesWon >= 10 },
  { id: "collectionneur", name: "Collectionneur·se", description: "Posséder 50 cartes différentes", emoji: "🗂️", category: "cartes", earned: (_s, _st, x) => x.cardsOwned >= 50 },
  { id: "grand-collectionneur", name: "Grand·e collectionneur·se", description: "Posséder 120 cartes différentes", emoji: "💼", category: "cartes", earned: (_s, _st, x) => x.cardsOwned >= 120 },
  { id: "main-legendaire", name: "Main légendaire", description: "Obtenir une carte légendaire", emoji: "🌈", category: "cartes", earned: (_s, _st, x) => x.legendaryOwned >= 1 },

  { id: "coquet", name: "Coquet·te", description: "Posséder 5 cosmétiques de la boutique", emoji: "👗", category: "collection", earned: (_s, _st, x) => x.cosmeticsOwned >= 5 },
  { id: "dandy", name: "Dandy", description: "Posséder 15 cosmétiques de la boutique", emoji: "🎩", category: "collection", earned: (_s, _st, x) => x.cosmeticsOwned >= 15 },
  { id: "esprit-fetes", name: "Esprit des fêtes", description: "Obtenir un objet de Noël ou du calendrier de l'Avent", emoji: "🎄", category: "collection", earned: (_s, _st, x) => x.festiveOwned >= 1 },
];

export function evaluateBadges(stats: UserStats, streak: number, owned: Set<string>, extras: BadgeExtras = NO_EXTRAS): string[] {
  return BADGES.filter((b) => !owned.has(b.id) && b.earned(stats, streak, extras)).map((b) => b.id);
}

export function badgeViews(owned: Map<string, string>): BadgeView[] {
  return BADGES.map((b) => ({
    id: b.id,
    name: b.name,
    description: b.description,
    emoji: b.emoji,
    category: b.category,
    awardedAt: owned.get(b.id) ?? null,
  }));
}

export interface ActivityRow {
  kind: string;
  xp: number;
  meta: Record<string, unknown>;
  createdAt: string;
}

export function computeStats(rows: ActivityRow[]): UserStats {
  const stats: UserStats = {
    stepsCompleted: 0,
    coursesCreated: 0,
    coursesCompleted: 0,
    perfectQuizzes: 0,
    codePassed: 0,
    bossesBeaten: 0,
    tutorQuestions: 0,
    memoryPerfect: 0,
    reviewsDone: 0,
    reviewsExcellent: 0,
    scenariosDone: 0,
    scenariosExcellent: 0,
    scenarioRoles: 0,
    coursesPublished: 0,
    coursesAdopted: 0,
    arenaChallenges: 0,
    dailyChallenges: 0,
    throneChallenges: 0,
    roomPodiums: 0,
    roomWins: 0,
    tablesPlayed: 0,
    tableWins: 0,
    cardsMastered: 0,
    battlesWon: 0,
  };
  const roles = new Set<string>();
  for (const row of rows) {
    switch (row.kind) {
      case "review_completed":
        stats.reviewsDone++;
        if (Number(row.meta.score) >= 85) stats.reviewsExcellent++;
        break;
      case "scenario_completed":
        stats.scenariosDone++;
        if (Number(row.meta.score) >= 80) stats.scenariosExcellent++;
        if (Number(row.meta.score) >= 50 && typeof row.meta.role === "string") roles.add(row.meta.role);
        stats.scenarioRoles = roles.size;
        break;
      case "step_completed":
      case "step_replayed": {
        if (row.kind === "step_completed") stats.stepsCompleted++;
        const type = row.meta.type;
        if ((type === "quiz" || type === "boss") && row.meta.perfect) stats.perfectQuizzes++;
        if (row.kind === "step_completed" && type === "code" && row.meta.passed) stats.codePassed++;
        if (row.kind === "step_completed" && type === "boss" && row.meta.passed) stats.bossesBeaten++;
        if (type === "game" && row.meta.gameKind === "memory" && row.meta.perfect) stats.memoryPerfect++;
        break;
      }
      case "course_created":
        stats.coursesCreated++;
        if (row.meta.adoptedFrom) stats.coursesAdopted++;
        break;
      case "course_published":
        stats.coursesPublished++;
        break;
      case "arena_challenge":
        stats.arenaChallenges++;
        if (row.meta.kind === "daily") stats.dailyChallenges++;
        if (row.meta.kind === "throne") stats.throneChallenges++;
        break;
      case "arena_room": {
        const rank = Number(row.meta.rank);
        if (rank >= 1 && rank <= 3) stats.roomPodiums++;
        if (rank === 1) stats.roomWins++;
        break;
      }
      case "table_completed":
        stats.tablesPlayed++;
        if (row.meta.won) stats.tableWins++;
        break;
      case "card_mastered":
        stats.cardsMastered++;
        break;
      case "card_battle":
        if (row.meta.outcome === "victory") stats.battlesWon++;
        break;
      case "course_completed":
        stats.coursesCompleted++;
        break;
      case "tutor_question":
        stats.tutorQuestions++;
        break;
    }
  }
  return stats;
}

export function computeHeatmap(rows: ActivityRow[], days = 84, now = clockNow()): { date: string; xp: number }[] {
  const byDay = new Map<string, number>();
  for (const row of rows) {
    const day = row.createdAt.slice(0, 10);
    byDay.set(day, (byDay.get(day) ?? 0) + Math.max(row.xp, row.kind === "step_completed" ? 1 : 0));
  }
  const result: { date: string; xp: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 86_400_000).toISOString().slice(0, 10);
    result.push({ date: d, xp: byDay.get(d) ?? 0 });
  }
  return result;
}

const ANIMALS = ["Renard", "Loutre", "Panda", "Hibou", "Koala", "Dauphin", "Lynx", "Colibri", "Tigre", "Pingouin", "Axolotl", "Faucon"];
const ADJECTIVES = ["Curieux", "Malin", "Intrépide", "Lumineux", "Rapide", "Sage", "Audacieux", "Joyeux", "Futé", "Brillant"];
const AVATARS = ["🦊", "🦦", "🐼", "🦉", "🐨", "🐬", "🐱", "🐦", "🐯", "🐧", "🦎", "🦅"];

export function randomIdentity(): { displayName: string; avatar: string } {
  const i = Math.floor(Math.random() * ANIMALS.length);
  const adj = ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)];
  return { displayName: `${ANIMALS[i]} ${adj}`, avatar: AVATARS[i] };
}
