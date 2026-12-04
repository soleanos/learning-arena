"use client";

import clsx from "clsx";
import hljs from "highlight.js/lib/common";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { play } from "@/lib/client/sound";

interface Round {
  prompt: string;
  language: string;
  lines: string[];
  wrongLines: number[];
  explanation: string;
  fix: string;
}

function highlightLine(line: string, language: string): string | null {
  if (language === "text" || !hljs.getLanguage(language)) return null;
  try {
    return hljs.highlight(line, { language, ignoreIllegals: true }).value;
  } catch {
    return null;
  }
}

export function SpotBugGame({ rounds, onFinish }: { rounds: Round[]; onFinish: (score: number, max: number, perfect: boolean) => void }) {
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [hits, setHits] = useState<number[]>([]);
  const round = rounds[index];
  const need = round.wrongLines.length;
  const max = rounds.reduce((s, r) => s + r.wrongLines.length, 0);
  const isCode = round.language !== "text";
  const html = useMemo(() => round.lines.map((l) => highlightLine(l, round.language)), [round]);

  const toggle = useCallback(
    (line: number) => {
      if (revealed || !round.lines[line].trim()) return;
      play("click");
      setSelected((s) => (s.includes(line) ? s.filter((x) => x !== line) : [...s, line].slice(-need)));
    },
    [revealed, round, need],
  );

  const validate = useCallback(() => {
    if (revealed || selected.length !== need) return;
    const found = selected.filter((l) => round.wrongLines.includes(l)).length;
    setHits((h) => [...h, found]);
    setRevealed(true);
    play(found === need ? "correct" : "wrong");
  }, [revealed, selected, need, round]);

  const next = useCallback(() => {
    if (index + 1 >= rounds.length) {
      const score = hits.reduce((s, h) => s + h, 0);
      onFinish(score, max, score === max);
      return;
    }
    setIndex((i) => i + 1);
    setSelected([]);
    setRevealed(false);
  }, [index, rounds.length, hits, max, onFinish]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter") return;
      if (revealed) next();
      else validate();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [revealed, next, validate]);

  const found = revealed ? hits[hits.length - 1] : 0;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between text-sm">
        <span className="text-white/60">
          Manche {index + 1}/{rounds.length}
        </span>
        <span className="chip border-white/10 bg-white/5">
          🎯 {hits.reduce((s, h) => s + h, 0)}/{max}
        </span>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={index} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }}>
          <p className="font-display text-lg leading-snug font-bold">{round.prompt}</p>
          <p className="mt-1 text-sm text-white/55">
            Sélectionnez {need === 1 ? "la ligne erronée" : `les ${need} lignes erronées`}, puis validez.
          </p>

          <div className={clsx("mt-4 overflow-hidden rounded-2xl border border-white/10", isCode ? "code-surface" : "bg-white/[0.03]")}>
            <div className={clsx("flex items-center gap-1.5 border-b px-4 py-2", isCode ? "border-[#30363d] bg-[#161b22]" : "border-white/10 bg-white/[0.03]")}>
              <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
              <span className={clsx("ml-2 text-xs", isCode ? "code-muted" : "text-white/40")}>{isCode ? round.language : "document"}</span>
            </div>
            <ol className={clsx("py-2", isCode ? "font-mono text-[13px]" : "text-sm")}>
              {round.lines.map((line, i) => {
                const isSelected = selected.includes(i);
                const isWrong = round.wrongLines.includes(i);
                const state = !revealed ? (isSelected ? "selected" : "idle") : isWrong ? (isSelected ? "hit" : "missed") : isSelected ? "false" : "idle";
                const empty = !line.trim();
                return (
                  <motion.li
                    key={i}
                    onClick={() => toggle(i)}
                    animate={state === "false" ? { x: [0, -6, 6, 0] } : {}}
                    className={clsx(
                      "group flex items-start gap-3 border-l-4 px-3 py-[3px] transition-colors",
                      !empty && !revealed && "cursor-pointer hover:bg-white/[0.06]",
                      state === "idle" && "border-transparent",
                      state === "selected" && "border-cyan-400 bg-cyan-500/15",
                      state === "hit" && "border-emerald-400 bg-emerald-500/20",
                      state === "missed" && "border-amber-400 bg-amber-500/15",
                      state === "false" && "border-rose-400 bg-rose-500/15",
                    )}
                  >
                    <span className={clsx("w-6 shrink-0 text-right tabular-nums select-none", isCode ? "code-muted" : "text-white/30")}>{i + 1}</span>
                    {html[i] !== null ? (
                      <code className="hljs flex-1 !bg-transparent !p-0 whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: html[i] || "&nbsp;" }} />
                    ) : (
                      <span className={clsx("flex-1 whitespace-pre-wrap", isCode ? "" : "text-white/85")}>{line || "\u00a0"}</span>
                    )}
                    <span className="w-16 shrink-0 text-right text-xs font-semibold">
                      {state === "hit" && <span className="text-emerald-300">✓ trouvé</span>}
                      {state === "missed" && <span className="text-amber-300">← ici</span>}
                      {state === "false" && <span className="text-rose-300">✗</span>}
                    </span>
                  </motion.li>
                );
              })}
            </ol>
          </div>

          {!revealed ? (
            <button className="btn-primary mt-5 w-full" disabled={selected.length !== need} onClick={validate}>
              🔍 Valider ma sélection ({selected.length}/{need})
            </button>
          ) : (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-5">
              <div className={clsx("rounded-2xl border p-4", found === need ? "border-emerald-400/40 bg-emerald-500/10" : "border-amber-400/40 bg-amber-500/10")}>
                <p className="font-display text-lg font-bold">{found === need ? "🎯 Erreur débusquée !" : found > 0 ? "Presque : il en manquait une." : "L'erreur vous a échappé cette fois."}</p>
                <p className="mt-1 text-sm text-white/80">{round.explanation}</p>
                {round.fix && (
                  <div className="mt-3">
                    <p className="text-xs font-bold tracking-wider text-emerald-300 uppercase">Correction</p>
                    <pre className={clsx("mt-1 overflow-x-auto rounded-xl bg-black/30 p-3 text-[13px] whitespace-pre-wrap", isCode && "font-mono")}>{round.fix}</pre>
                  </div>
                )}
              </div>
              <button className="btn-primary mt-4 w-full" onClick={next}>
                {index + 1 >= rounds.length ? "Voir le résultat" : "Manche suivante (Entrée)"}
              </button>
            </motion.div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
