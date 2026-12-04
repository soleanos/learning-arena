"use client";

import clsx from "clsx";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { play } from "@/lib/client/sound";
import type { PublicQuestion } from "@arena/domain/arena/meta";

const OPTION_STYLES = [
  { shape: "▲", bg: "from-rose-500 to-red-600", ring: "ring-rose-300" },
  { shape: "◆", bg: "from-sky-500 to-blue-600", ring: "ring-sky-300" },
  { shape: "●", bg: "from-amber-400 to-orange-500", ring: "ring-amber-200" },
  { shape: "■", bg: "from-emerald-500 to-green-600", ring: "ring-emerald-200" },
];

/** Compte à rebours synchronisé sur l'horloge serveur (offset = serverNow - Date.now()). */
export function useCountdown(deadline: number | null, offset: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!deadline) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [deadline]);
  return deadline ? Math.max(0, deadline - (now + offset)) : 0;
}

export function TimerBar({ remainingMs, totalMs }: { remainingMs: number; totalMs: number }) {
  const ratio = Math.max(0, Math.min(1, remainingMs / totalMs));
  const seconds = Math.ceil(remainingMs / 1000);
  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    if (seconds <= 5 && seconds > 0 && lastTick.current !== seconds) {
      lastTick.current = seconds;
      play("tick");
    }
  }, [seconds]);
  return (
    <div className="flex items-center gap-3">
      <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/10">
        <div className={clsx("h-full rounded-full transition-[width] duration-100 ease-linear", ratio > 0.5 ? "bg-emerald-400" : ratio > 0.25 ? "bg-amber-400" : "bg-rose-500")} style={{ width: `${ratio * 100}%` }} />
      </div>
      <span className={clsx("w-10 text-right font-display text-xl font-bold tabular-nums", seconds <= 5 && "text-rose-300")}>{seconds}</span>
    </div>
  );
}

export function QuestionCard({
  question,
  selected,
  disabled,
  removed = [],
  reveal = null,
  onSelect,
}: {
  question: PublicQuestion;
  selected: number | null;
  disabled: boolean;
  removed?: number[];
  reveal?: { answer: number; distribution?: number[] } | null;
  onSelect: (choice: number) => void;
}) {
  const totalVotes = reveal?.distribution?.reduce((s, n) => s + n, 0) ?? 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (!disabled && !reveal && n >= 1 && n <= 4 && !removed.includes(n - 1)) onSelect(n - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [disabled, reveal, removed, onSelect]);

  return (
    <div>
      <motion.div key={question.id} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="rounded-3xl border border-white/10 bg-gradient-to-br from-white/[0.09] to-white/[0.02] p-6 text-center sm:p-8">
        <p className="font-display text-xl leading-snug font-bold sm:text-2xl">{question.question}</p>
      </motion.div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {question.options.map((option, i) => {
          const style = OPTION_STYLES[i];
          const isRemoved = removed.includes(i);
          const isSelected = selected === i;
          const isAnswer = reveal?.answer === i;
          const dimmed = (reveal && !isAnswer) || isRemoved || (selected !== null && !isSelected && !reveal);
          const votes = reveal?.distribution?.[i] ?? 0;
          return (
            <motion.button
              key={i}
              type="button"
              disabled={disabled || isRemoved || !!reveal}
              onClick={() => onSelect(i)}
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: isRemoved ? 0.15 : dimmed ? 0.45 : 1, scale: isAnswer ? 1.02 : 1 }}
              transition={{ delay: reveal ? 0 : i * 0.05 }}
              whileHover={!disabled && !reveal && !isRemoved ? { y: -3 } : undefined}
              whileTap={!disabled && !reveal ? { scale: 0.97 } : undefined}
              className={clsx(
                "on-accent relative flex min-h-20 items-center gap-3 overflow-hidden rounded-2xl bg-gradient-to-br p-4 text-left font-semibold text-white shadow-lg transition-shadow disabled:cursor-default",
                style.bg,
                isSelected && `ring-4 ${style.ring}`,
                isAnswer && "ring-4 ring-white",
              )}
            >
              {reveal?.distribution && totalVotes > 0 && <span className="absolute inset-y-0 left-0 bg-black/15" style={{ width: `${(votes / totalVotes) * 100}%` }} />}
              <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-black/20 text-lg">{style.shape}</span>
              <span className={clsx("relative flex-1", isRemoved && "line-through")}>{option}</span>
              {reveal && (
                <span className="relative flex items-center gap-2 text-sm">
                  {reveal.distribution && <span className="rounded-lg bg-black/20 px-2 py-0.5 tabular-nums">{votes}</span>}
                  {isAnswer && <span className="text-xl">✓</span>}
                  {!isAnswer && isSelected && <span className="text-xl">✗</span>}
                </span>
              )}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
