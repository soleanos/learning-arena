/** Métadonnées des catégories de l'arène, sans la banque de questions (importable côté navigateur). */
export const QUESTION_CATEGORIES = ["code", "archi", "data", "security", "devops", "agile"] as const;
export type QuestionCategory = (typeof QUESTION_CATEGORIES)[number];

export const CATEGORY_META: Record<QuestionCategory, { label: string; emoji: string; color: string }> = {
  code: { label: "Code & langages", emoji: "💻", color: "#3b82f6" },
  archi: { label: "Architecture", emoji: "🏛️", color: "#8b5cf6" },
  data: { label: "Données & SQL", emoji: "🗄️", color: "#10b981" },
  security: { label: "Sécurité", emoji: "🛡️", color: "#ef4444" },
  devops: { label: "DevOps & Cloud", emoji: "🚀", color: "#f59e0b" },
  agile: { label: "Agilité & produit", emoji: "🧭", color: "#ec4899" },
};

export type ArenaCategory = QuestionCategory | "mix";

export function categoryLabel(category: ArenaCategory): string {
  return category === "mix" ? "Culture générale tech" : CATEGORY_META[category].label;
}

export function categoryEmoji(category: ArenaCategory): string {
  return category === "mix" ? "👑" : CATEGORY_META[category].emoji;
}

/** Question telle qu'envoyée au navigateur (sans réponse ni explication). */
export interface PublicQuestion {
  id: string;
  category: QuestionCategory;
  difficulty: number;
  question: string;
  options: string[];
}
