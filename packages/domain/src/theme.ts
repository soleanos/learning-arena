import type { CourseColor, GameKind, StepType } from "./schemas";

export const COLOR_STYLES: Record<CourseColor, { gradient: string; text: string; soft: string; border: string; hex: string; hex2: string }> = {
  violet: { gradient: "from-violet-500 to-fuchsia-500", text: "text-violet-300", soft: "bg-violet-500/15", border: "border-violet-400/40", hex: "#8b5cf6", hex2: "#d946ef" },
  sky: { gradient: "from-sky-500 to-indigo-500", text: "text-sky-300", soft: "bg-sky-500/15", border: "border-sky-400/40", hex: "#0ea5e9", hex2: "#6366f1" },
  emerald: { gradient: "from-emerald-500 to-teal-500", text: "text-emerald-300", soft: "bg-emerald-500/15", border: "border-emerald-400/40", hex: "#10b981", hex2: "#14b8a6" },
  amber: { gradient: "from-amber-400 to-orange-500", text: "text-amber-300", soft: "bg-amber-500/15", border: "border-amber-400/40", hex: "#f59e0b", hex2: "#f97316" },
  rose: { gradient: "from-rose-500 to-pink-500", text: "text-rose-300", soft: "bg-rose-500/15", border: "border-rose-400/40", hex: "#f43f5e", hex2: "#ec4899" },
  fuchsia: { gradient: "from-fuchsia-500 to-purple-600", text: "text-fuchsia-300", soft: "bg-fuchsia-500/15", border: "border-fuchsia-400/40", hex: "#d946ef", hex2: "#9333ea" },
  cyan: { gradient: "from-cyan-400 to-blue-500", text: "text-cyan-300", soft: "bg-cyan-500/15", border: "border-cyan-400/40", hex: "#22d3ee", hex2: "#3b82f6" },
  orange: { gradient: "from-orange-500 to-red-500", text: "text-orange-300", soft: "bg-orange-500/15", border: "border-orange-400/40", hex: "#f97316", hex2: "#ef4444" },
};

export const STEP_META: Record<StepType, { label: string; emoji: string; chip: string }> = {
  lesson: { label: "Leçon", emoji: "📖", chip: "bg-sky-500/15 text-sky-200 border-sky-400/30" },
  quiz: { label: "Quiz", emoji: "🎯", chip: "bg-amber-500/15 text-amber-200 border-amber-400/30" },
  code: { label: "Code", emoji: "💻", chip: "bg-emerald-500/15 text-emerald-200 border-emerald-400/30" },
  game: { label: "Jeu", emoji: "🎮", chip: "bg-fuchsia-500/15 text-fuchsia-200 border-fuchsia-400/30" },
  flashcards: { label: "Flashcards", emoji: "🃏", chip: "bg-violet-500/15 text-violet-200 border-violet-400/30" },
  boss: { label: "Boss final", emoji: "🐉", chip: "bg-rose-500/15 text-rose-200 border-rose-400/30" },
};

export const GAME_META: Record<GameKind, { label: string; emoji: string }> = {
  memory: { label: "Memory", emoji: "🧠" },
  order: { label: "Remets dans l'ordre", emoji: "🔀" },
  truefalse: { label: "Vrai ou faux", emoji: "⚡" },
  fillblank: { label: "Texte à trous", emoji: "✍️" },
  categorize: { label: "Le grand tri", emoji: "🗂️" },
  anagram: { label: "Mot mystère", emoji: "🔤" },
  spotbug: { label: "Trouvez l'erreur", emoji: "🔍" },
};

export function stepEmoji(type: StepType, gameKind: GameKind | null): string {
  return type === "game" && gameKind ? GAME_META[gameKind].emoji : STEP_META[type].emoji;
}

export function stepLabel(type: StepType, gameKind: GameKind | null): string {
  return type === "game" && gameKind ? GAME_META[gameKind].label : STEP_META[type].label;
}
