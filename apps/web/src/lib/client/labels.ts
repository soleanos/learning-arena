import type { ReviewCategory, ReviewSeverity, ScenarioRole } from "@arena/domain/practice-schemas";
import type { Level } from "@arena/domain/schemas";

export const LEVEL_META: Record<Level, { label: string; emoji: string; hint: string }> = {
  debutant: { label: "Débutant", emoji: "🌱", hint: "Problèmes visibles, contexte guidé" },
  intermediaire: { label: "Intermédiaire", emoji: "🚀", hint: "Pièges classiques du quotidien" },
  avance: { label: "Avancé", emoji: "🧠", hint: "Subtilités, concurrence, sécurité" },
};

export const CATEGORY_META: Record<ReviewCategory, { label: string; emoji: string; tone: string }> = {
  bug: { label: "Bug", emoji: "🐞", tone: "border-rose-400/40 bg-rose-500/10 text-rose-200" },
  security: { label: "Sécurité", emoji: "🔐", tone: "border-red-400/40 bg-red-500/10 text-red-200" },
  performance: { label: "Performance", emoji: "⚡", tone: "border-amber-400/40 bg-amber-500/10 text-amber-200" },
  "error-handling": { label: "Gestion d'erreurs", emoji: "🧯", tone: "border-orange-400/40 bg-orange-500/10 text-orange-200" },
  concurrency: { label: "Concurrence", emoji: "🔀", tone: "border-fuchsia-400/40 bg-fuchsia-500/10 text-fuchsia-200" },
  tests: { label: "Tests", emoji: "🧪", tone: "border-emerald-400/40 bg-emerald-500/10 text-emerald-200" },
  design: { label: "Conception", emoji: "🏛️", tone: "border-violet-400/40 bg-violet-500/10 text-violet-200" },
  readability: { label: "Lisibilité", emoji: "📖", tone: "border-sky-400/40 bg-sky-500/10 text-sky-200" },
  data: { label: "Données", emoji: "🗄️", tone: "border-cyan-400/40 bg-cyan-500/10 text-cyan-200" },
  api: { label: "Contrat d'API", emoji: "🔌", tone: "border-indigo-400/40 bg-indigo-500/10 text-indigo-200" },
};

export const SEVERITY_META: Record<ReviewSeverity, { label: string; tone: string; dot: string }> = {
  blocker: { label: "Bloquant", tone: "border-rose-400/50 bg-rose-500/15 text-rose-200", dot: "bg-rose-400" },
  major: { label: "Majeur", tone: "border-amber-400/50 bg-amber-500/15 text-amber-200", dot: "bg-amber-400" },
  minor: { label: "Mineur", tone: "border-sky-400/50 bg-sky-500/15 text-sky-200", dot: "bg-sky-400" },
};

export const LANGUAGE_META: Record<string, { label: string; emoji: string }> = {
  javascript: { label: "JavaScript", emoji: "🟨" },
  typescript: { label: "TypeScript", emoji: "🔷" },
  python: { label: "Python", emoji: "🐍" },
  java: { label: "Java", emoji: "☕" },
  csharp: { label: "C#", emoji: "🟪" },
  go: { label: "Go", emoji: "🐹" },
  sql: { label: "SQL", emoji: "🗄️" },
  kotlin: { label: "Kotlin", emoji: "🟣" },
  php: { label: "PHP", emoji: "🐘" },
};

export const ROLE_META: Record<ScenarioRole, { label: string; emoji: string; tagline: string; skills: string[]; gradient: string }> = {
  ba: {
    label: "Business Analyst",
    emoji: "🧭",
    tagline: "Clarifier le besoin, arbitrer le périmètre, sécuriser la recette.",
    skills: ["Recueil du besoin", "Priorisation", "Critères d'acceptation", "Communication"],
    gradient: "from-sky-500/25 via-cyan-500/10 to-transparent",
  },
  "lead-dev": {
    label: "Lead développeur·se",
    emoji: "🧑‍✈️",
    tagline: "Décider sous contrainte, protéger l'équipe, tenir la qualité.",
    skills: ["Arbitrage technique", "Gestion d'incident", "Leadership", "Dette technique"],
    gradient: "from-violet-500/25 via-fuchsia-500/10 to-transparent",
  },
  dev: {
    label: "Développeur·se",
    emoji: "👩‍💻",
    tagline: "Diagnostiquer, corriger proprement, communiquer au bon moment.",
    skills: ["Diagnostic", "Qualité du code", "Tests", "Collaboration"],
    gradient: "from-emerald-500/25 via-teal-500/10 to-transparent",
  },
};

export const QUALITY_META: Record<"excellent" | "bon" | "moyen" | "risque", { label: string; emoji: string; tone: string }> = {
  excellent: { label: "Excellent", emoji: "🌟", tone: "border-emerald-400/50 bg-emerald-500/15 text-emerald-200" },
  bon: { label: "Bon choix", emoji: "👍", tone: "border-sky-400/50 bg-sky-500/15 text-sky-200" },
  moyen: { label: "Mitigé", emoji: "🤔", tone: "border-amber-400/50 bg-amber-500/15 text-amber-200" },
  risque: { label: "Risqué", emoji: "⚠️", tone: "border-rose-400/50 bg-rose-500/15 text-rose-200" },
};

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m ? `${m} min ${s.toString().padStart(2, "0")} s` : `${s} s`;
}
