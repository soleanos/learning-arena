import clsx from "clsx";
import { Check, CheckCircle2, Code2, Copy, Eye, EyeOff, Lightbulb, Smartphone, Sparkles } from "lucide-react";
import { useState } from "react";
import type { CodeContent } from "@arena/domain/schemas";
import { Markdown } from "@/components/Markdown";

const EXT_LANG: Record<string, string> = {
  js: "javascript",
  mjs: "javascript",
  ts: "typescript",
  py: "python",
  java: "java",
  cs: "csharp",
  go: "go",
  rs: "rust",
  sql: "sql",
  sh: "bash",
  yml: "yaml",
  yaml: "yaml",
  json: "json",
  xml: "xml",
  html: "html",
  css: "css",
};

function codeFenceLang(filename: string, fallback: string): string {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  return EXT_LANG[ext] ?? fallback.toLowerCase();
}

export function CodeStudyPlayer({
  content,
  onComplete,
  completing,
}: {
  content: CodeContent;
  onComplete: (score: number, maxScore: number) => void | Promise<void>;
  completing: boolean;
}) {
  const [checkedObjectives, setCheckedObjectives] = useState<Record<number, boolean>>({});
  const [activeFile, setActiveFile] = useState(0);
  const [revealedHints, setRevealedHints] = useState(0);
  const [showSolution, setShowSolution] = useState(false);
  const [activeSolutionFile, setActiveSolutionFile] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const starterFile = content.files[activeFile] ?? content.files[0];
  const solutionFile = content.solution[activeSolutionFile] ?? content.solution[0];

  function toggleObjective(i: number) {
    setCheckedObjectives((prev) => ({ ...prev, [i]: !prev[i] }));
  }

  async function copyCode(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="chip border-emerald-400/30 bg-emerald-500/15 text-emerald-200">
          <Code2 size={13} /> {content.language}
        </span>
        <span className="chip border-white/15 bg-white/5 text-white/75">
          <Smartphone size={13} /> Mode lecture mobile · sans éditeur
        </span>
      </div>

      {/* Mission */}
      <section className="glass-strong p-5 sm:p-7">
        <Markdown>{content.mission}</Markdown>

        {content.objectives.length > 0 && (
          <div className="mt-6 border-t border-white/10 pt-5">
            <p className="mb-3 text-sm font-bold text-white">🎯 Objectifs à vérifier</p>
            <div className="space-y-2">
              {content.objectives.map((obj, i) => {
                const checked = Boolean(checkedObjectives[i]);
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => toggleObjective(i)}
                    className={clsx(
                      "flex w-full items-start gap-3 rounded-2xl border px-3.5 py-3 text-left text-sm transition",
                      checked ? "border-emerald-400/40 bg-emerald-500/10 text-white" : "border-white/10 bg-white/[0.03] text-white/80 hover:border-white/20",
                    )}
                  >
                    <CheckCircle2 size={18} className={clsx("mt-0.5 shrink-0", checked ? "text-emerald-400" : "text-white/30")} />
                    <span className={clsx(checked && "line-through opacity-75")}>{obj}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Fichiers de départ */}
      {starterFile && (
        <section className="glass overflow-hidden">
          <div className="flex items-center gap-1 overflow-x-auto border-b border-white/10 px-3 pt-2.5">
            {content.files.map((f, i) => (
              <button
                key={f.name}
                type="button"
                onClick={() => setActiveFile(i)}
                className={clsx(
                  "shrink-0 rounded-t-xl px-3 py-2 text-xs font-semibold transition",
                  i === activeFile ? "border-b-2 border-violet-400 bg-white/10 text-white" : "text-white/55 hover:text-white",
                )}
              >
                {f.name}
                {f.readOnly ? " 🔒" : ""}
              </button>
            ))}
            <button
              type="button"
              onClick={() => copyCode(`starter-${starterFile.name}`, starterFile.content)}
              className="btn-ghost ml-auto h-8 shrink-0 px-2.5 py-1 text-xs"
              aria-label="Copier le code de départ"
            >
              {copiedKey === `starter-${starterFile.name}` ? <Check size={14} className="text-emerald-300" /> : <Copy size={14} />}
              <span className="hidden sm:inline">Copier</span>
            </button>
          </div>
          <div className="p-3 sm:p-4">
            <Markdown>{"```" + codeFenceLang(starterFile.name, content.language) + "\n" + starterFile.content + "\n```"}</Markdown>
          </div>
        </section>
      )}

      {/* Indices progressifs */}
      {content.hints.length > 0 && (
        <section className="glass p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 font-display text-base font-bold">
              <Lightbulb size={18} className="text-amber-300" /> Indices ({revealedHints}/{content.hints.length})
            </p>
            {revealedHints < content.hints.length && (
              <button
                type="button"
                onClick={() => setRevealedHints((h) => Math.min(content.hints.length, h + 1))}
                className="btn-secondary px-3.5 py-2 text-xs"
              >
                Révéler un indice
              </button>
            )}
          </div>
          {revealedHints > 0 && (
            <ul className="mt-4 space-y-2.5">
              {content.hints.slice(0, revealedHints).map((hint, i) => (
                <li key={i} className="rounded-2xl border border-amber-400/25 bg-amber-500/10 p-3.5 text-sm text-amber-100">
                  <span className="font-bold">Indice {i + 1} :</span> {hint}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Solution commentée */}
      <section className="glass overflow-hidden p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold">Solution proposée</h3>
            <p className="text-xs text-white/55">Étudie l&apos;approche proposée puis valide l&apos;étape pour continuer.</p>
          </div>
          <button type="button" onClick={() => setShowSolution((s) => !s)} className="btn-secondary px-4 py-2 text-sm">
            {showSolution ? <EyeOff size={16} /> : <Eye size={16} />}
            {showSolution ? "Masquer" : "Voir la solution"}
          </button>
        </div>

        {showSolution && solutionFile && (
          <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
            <div className="flex items-center gap-1 overflow-x-auto">
              {content.solution.map((f, i) => (
                <button
                  key={f.name}
                  type="button"
                  onClick={() => setActiveSolutionFile(i)}
                  className={clsx(
                    "shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold transition",
                    i === activeSolutionFile ? "bg-emerald-500/20 text-emerald-200" : "bg-white/5 text-white/55 hover:text-white",
                  )}
                >
                  {f.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => copyCode(`sol-${solutionFile.name}`, solutionFile.content)}
                className="btn-ghost ml-auto h-8 shrink-0 px-2.5 py-1 text-xs"
              >
                {copiedKey === `sol-${solutionFile.name}` ? <Check size={14} className="text-emerald-300" /> : <Copy size={14} />}
                <span className="hidden sm:inline">Copier</span>
              </button>
            </div>

            <Markdown>{"```" + codeFenceLang(solutionFile.name, content.language) + "\n" + solutionFile.content + "\n```"}</Markdown>

            {content.expectedOutput && (
              <div className="rounded-2xl border border-white/10 bg-black/30 p-3.5">
                <p className="mb-1.5 text-xs font-bold tracking-wider text-white/55 uppercase">Sortie attendue</p>
                <pre className="overflow-x-auto font-mono text-xs text-emerald-300">{content.expectedOutput}</pre>
              </div>
            )}
          </div>
        )}
      </section>

      <button type="button" onClick={() => void onComplete(100, 100)} disabled={completing} className="btn-primary w-full py-4 text-base sm:text-lg">
        <Sparkles size={19} /> {completing ? "Enregistrement…" : "J'ai compris le défi · Continuer"}
      </button>
    </div>
  );
}
