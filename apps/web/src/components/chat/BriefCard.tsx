"use client";

import { motion } from "motion/react";
import { Rocket } from "lucide-react";
import { useState } from "react";
import { LEVEL_LABELS, LEVELS, type Brief, type CodeExerciseMode } from "@arena/domain/schemas";

const CODE_LANGUAGES = ["python", "javascript", "typescript", "java", "csharp", "go", "rust", "sql", "shell", "yaml", "html", "css", "php", "kotlin", "cpp"];

const CODE_MODES: { id: CodeExerciseMode; label: string; hint: string }[] = [
  { id: "editor", label: "💻 Chaque module", hint: "Un exercice de code par module, idéal sur ordinateur." },
  { id: "single", label: "📱 Un seul", hint: "Un seul exercice dans l'éditeur, en fin de parcours ; le reste se joue au doigt." },
  { id: "none", label: "📲 Aucun", hint: "Parcours 100 % téléphone : le code se pratique en quiz, chasse à l'erreur et textes à trous." },
];

export function BriefCard({ brief, onConfirm, busy }: { brief: Brief; onConfirm: (brief: Brief) => void; busy: boolean }) {
  const [draft, setDraft] = useState<Brief>(brief);
  const update = <K extends keyof Brief>(key: K, value: Brief[K]) => setDraft((d) => ({ ...d, [key]: value }));

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      className="relative overflow-hidden rounded-3xl border border-violet-400/30 bg-gradient-to-br from-violet-500/15 via-fuchsia-500/10 to-cyan-500/10 p-4 text-left sm:p-6"
    >
      <div className="mb-4 flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-2xl shadow-lg">🗺️</span>
        <div>
          <p className="text-xs font-semibold tracking-wider text-violet-200 uppercase">Votre parcours sur mesure</p>
          <p className="text-sm text-white/60">Vérifiez ces éléments et ajustez-les si nécessaire.</p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="sm:col-span-2">
          <span className="mb-1 block text-xs font-semibold text-white/60">Sujet</span>
          <input className="input" value={draft.topic} maxLength={200} onChange={(e) => update("topic", e.target.value)} />
        </label>
        <div>
          <span className="mb-1 block text-xs font-semibold text-white/60">Niveau</span>
          <div className="flex gap-1 rounded-2xl border border-white/10 bg-white/5 p-1" role="radiogroup" aria-label="Niveau">
            {LEVELS.map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={draft.level === l}
                onClick={() => update("level", l)}
                className={`flex-1 rounded-xl px-2 py-2 text-xs font-semibold transition ${draft.level === l ? "bg-violet-500 text-white shadow" : "text-white/60 hover:text-white"}`}
              >
                {LEVEL_LABELS[l]}
              </button>
            ))}
          </div>
        </div>
        <label>
          <span className="mb-1 block text-xs font-semibold text-white/60">Temps par jour</span>
          <input className="input" value={draft.timePerDay} maxLength={60} onChange={(e) => update("timePerDay", e.target.value)} />
        </label>
        <label className="sm:col-span-2">
          <span className="mb-1 block text-xs font-semibold text-white/60">Objectif</span>
          <input className="input" value={draft.goal} maxLength={400} onChange={(e) => update("goal", e.target.value)} placeholder="Quel est votre objectif ?" />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 sm:col-span-2">
          <div className="min-w-0 flex-1 basis-44">
            <p className="text-sm font-semibold">Sujet technique 💻</p>
            <p className="text-xs text-white/50">Inclure des exercices dans un éditeur de code interactif</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {draft.isTechnical && (
              <select
                className="rounded-xl border border-white/10 bg-ink-800 px-2 py-1.5 text-sm"
                value={draft.codeLanguage ?? "javascript"}
                onChange={(e) => update("codeLanguage", e.target.value)}
                aria-label="Langage de programmation"
              >
                {CODE_LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              role="switch"
              aria-checked={draft.isTechnical}
              aria-label="Sujet technique"
              onClick={() => setDraft((d) => ({ ...d, isTechnical: !d.isTechnical, codeLanguage: !d.isTechnical ? d.codeLanguage ?? "javascript" : null }))}
              className={`relative h-7 w-12 rounded-full transition ${draft.isTechnical ? "bg-emerald-500" : "bg-white/15"}`}
            >
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${draft.isTechnical ? "left-6" : "left-1"}`} />
            </button>
          </div>
        </div>
        {draft.isTechnical && (
          <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 sm:col-span-2">
            <p className="text-sm font-semibold">Exercices dans l&apos;éditeur de code</p>
            <p className="text-xs text-white/50">{CODE_MODES.find((m) => m.id === draft.codeExercises)?.hint}</p>
            <div className="mt-2 flex gap-1 rounded-2xl border border-white/10 bg-white/5 p-1" role="radiogroup" aria-label="Exercices dans l'éditeur de code">
              {CODE_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={draft.codeExercises === m.id}
                  onClick={() => update("codeExercises", m.id)}
                  className={`min-h-10 flex-1 rounded-xl px-2 py-2 text-xs font-semibold transition ${draft.codeExercises === m.id ? "bg-violet-500 text-white shadow" : "text-white/60 hover:text-white"}`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <button className="btn-primary mt-5 w-full py-4 text-lg" disabled={busy || draft.topic.trim().length < 2} onClick={() => onConfirm(draft)}>
        <Rocket size={20} /> Générer mon parcours
      </button>
    </motion.div>
  );
}
