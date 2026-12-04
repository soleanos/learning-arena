"use client";

import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { play } from "@/lib/client/sound";

interface Statement {
  text: string;
  answer: boolean;
  explanation: string;
}

export function TrueFalseGame({ statements, secondsPerStatement, onFinish }: { statements: Statement[]; secondsPerStatement: number; onFinish: (score: number, max: number, perfect: boolean) => void }) {
  const [index, setIndex] = useState(0);
  const [remaining, setRemaining] = useState(secondsPerStatement * 10);
  const [result, setResult] = useState<null | { given: boolean | null; correct: boolean }>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const current = statements[index];

  const answer = useCallback(
    (given: boolean | null) => {
      if (result) return;
      const correct = given === current.answer;
      setResult({ given, correct });
      play(correct ? "correct" : "wrong");
      if (correct) {
        setScore((s) => s + 1);
        setStreak((s) => s + 1);
      } else {
        setStreak(0);
      }
    },
    [result, current],
  );

  useEffect(() => {
    if (result) return;
    if (remaining <= 0) {
      answer(null);
      return;
    }
    const t = setTimeout(() => {
      setRemaining((r) => r - 1);
      if (remaining <= 30 && remaining % 10 === 0) play("tick");
    }, 100);
    return () => clearTimeout(t);
  }, [remaining, result, answer]);

  const next = useCallback(() => {
    if (index + 1 >= statements.length) {
      onFinish(score, statements.length, score === statements.length);
      return;
    }
    setIndex((i) => i + 1);
    setResult(null);
    setRemaining(secondsPerStatement * 10);
  }, [index, statements.length, score, secondsPerStatement, onFinish]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!result && (e.key === "ArrowLeft" || e.key.toLowerCase() === "v")) answer(true);
      else if (!result && (e.key === "ArrowRight" || e.key.toLowerCase() === "f")) answer(false);
      else if (result && e.key === "Enter") next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [result, answer, next]);

  const ratio = remaining / (secondsPerStatement * 10);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between text-sm">
        <span className="text-white/60">
          {index + 1}/{statements.length}
        </span>
        <span className="chip border-white/10 bg-white/5">🏆 {score} pts</span>
        {streak >= 2 && <span className="chip border-orange-400/40 bg-orange-500/15 text-orange-200">🔥 x{streak}</span>}
      </div>
      <div className="mb-6 h-2.5 overflow-hidden rounded-full bg-white/10">
        <div
          className={clsx("h-full rounded-full transition-[width] duration-100 ease-linear", ratio > 0.5 ? "bg-emerald-400" : ratio > 0.25 ? "bg-amber-400" : "bg-rose-500")}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={index} initial={{ opacity: 0, rotateX: -30, y: 20 }} animate={{ opacity: 1, rotateX: 0, y: 0 }} exit={{ opacity: 0, y: -20 }} className="rounded-3xl border border-white/10 bg-gradient-to-br from-white/10 to-white/[0.02] p-8 text-center">
          <p className="font-display text-2xl leading-snug font-bold">{current.text}</p>
        </motion.div>
      </AnimatePresence>

      {!result ? (
        <div className="mt-6 grid grid-cols-2 gap-4">
          <button onClick={() => answer(true)} className="btn rounded-3xl border-2 border-emerald-400/40 bg-emerald-500/15 py-6 text-xl text-emerald-100 hover:-translate-y-1 hover:bg-emerald-500/25">
            👍 Vrai
          </button>
          <button onClick={() => answer(false)} className="btn rounded-3xl border-2 border-rose-400/40 bg-rose-500/15 py-6 text-xl text-rose-100 hover:-translate-y-1 hover:bg-rose-500/25">
            👎 Faux
          </button>
        </div>
      ) : (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6">
          <div className={clsx("rounded-2xl p-4", result.correct ? "bg-emerald-500/10" : "bg-rose-500/10")}>
            <p className="font-display text-lg font-bold">
              {result.given === null ? "⏰ Temps écoulé !" : result.correct ? "Bonne réponse ! ⚡" : "Raté !"} C&apos;était {current.answer ? "VRAI" : "FAUX"}.
            </p>
            <p className="mt-1 text-sm text-white/75">{current.explanation}</p>
          </div>
          <button className="btn-primary mt-4 w-full" onClick={next}>
            {index + 1 >= statements.length ? "Voir le résultat" : "Suivante (Entrée)"}
          </button>
        </motion.div>
      )}
      <p className="mt-4 text-center text-xs text-white/40">Raccourcis : ← ou V pour Vrai · → ou F pour Faux</p>
    </div>
  );
}
