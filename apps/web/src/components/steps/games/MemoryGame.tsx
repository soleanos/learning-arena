"use client";

import clsx from "clsx";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { celebrate } from "@/lib/client/confetti";
import { play } from "@/lib/client/sound";

interface Card {
  id: number;
  pair: number;
  text: string;
  side: "a" | "b";
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function MemoryGame({ pairs, onFinish }: { pairs: { a: string; b: string }[]; onFinish: (score: number, max: number, perfect: boolean) => void }) {
  const [cards] = useState<Card[]>(
    () => shuffle(pairs.flatMap((p, i) => [{ id: i * 2, pair: i, text: p.a, side: "a" as const }, { id: i * 2 + 1, pair: i, text: p.b, side: "b" as const }])),
  );
  const [flipped, setFlipped] = useState<number[]>([]);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [errors, setErrors] = useState(0);
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [lastMiss, setLastMiss] = useState<number[]>([]);
  const finishedRef = useRef(false);
  const selectedRef = useRef<number[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const done = matched.size === pairs.length;

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    if (done) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [done]);

  useEffect(() => {
    if (!done || finishedRef.current) return;
    finishedRef.current = true;
    play("win");
    celebrate();
    const score = Math.max(0, 100 - errors * 8);
    const timer = setTimeout(() => onFinish(score, 100, errors === 0), 600);
    return () => clearTimeout(timer);
  }, [done, errors, onFinish]);

  function flip(card: Card) {
    if (selectedRef.current.length === 2 || selectedRef.current.includes(card.id) || matched.has(card.pair)) return;
    play("flip");
    const next = [...selectedRef.current, card.id];
    selectedRef.current = next;
    setFlipped(next);
    if (next.length === 2) {
      setMoves((m) => m + 1);
      const [first, second] = next.map((id) => cards.find((c) => c.id === id)!);
      if (first.pair === second.pair) {
        timers.current.push(setTimeout(() => {
          play("correct");
          setMatched((m) => new Set(m).add(first.pair));
          setFlipped([]);
          selectedRef.current = [];
        }, 300));
      } else {
        setErrors((e) => e + 1);
        setLastMiss(next);
        timers.current.push(setTimeout(() => {
          play("wrong");
          setFlipped([]);
          setLastMiss([]);
          selectedRef.current = [];
        }, 900));
      }
    }
  }

  return (
    <div>
      <p className="mb-4 text-center text-sm text-white/65">Associez un terme bleu à sa définition orange : les deux cartes d&apos;une paire ont des textes différents.</p>
      <div className="mb-4 flex flex-wrap justify-center gap-3 text-sm">
        <span className="chip border-white/10 bg-white/5">⏱️ {seconds}s</span>
        <span className="chip border-white/10 bg-white/5">🔄 {moves} coups</span>
        <span className="chip border-white/10 bg-white/5">✅ {matched.size}/{pairs.length} paires</span>
        <span className={clsx("chip", errors ? "border-rose-400/30 bg-rose-500/10 text-rose-200" : "border-emerald-400/30 bg-emerald-500/10 text-emerald-200")}>❌ {errors} erreur(s)</span>
      </div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        {cards.map((card, i) => {
          const visible = flipped.includes(card.id) || matched.has(card.pair);
          return (
            <motion.button
              key={card.id}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.03 }}
              onClick={() => flip(card)}
              className="perspective aspect-[4/3] sm:aspect-square"
              aria-label={visible ? card.text : "Carte cachée"}
              aria-pressed={visible}
              disabled={matched.has(card.pair)}
              type="button"
            >
              <div className={clsx("preserve-3d relative h-full w-full transition-transform duration-300", visible && "card-flipped")}>
                <div className="backface-hidden absolute inset-0 grid place-items-center rounded-2xl border border-white/10 bg-gradient-to-br from-violet-600/60 to-fuchsia-600/60 text-3xl shadow-lg hover:brightness-110">
                  ✨
                </div>
                <div
                  className={clsx(
                    "backface-hidden card-flipped absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 bg-ink-900 p-2 text-center text-xs font-semibold sm:text-sm",
                    matched.has(card.pair) ? "border-emerald-400" : lastMiss.includes(card.id) ? "border-rose-400" : card.side === "a" ? "border-sky-400/70" : "border-amber-400/70",
                  )}
                >
                  <span className={clsx("text-[10px] uppercase tracking-wide", card.side === "a" ? "text-sky-300" : "text-amber-300")}>{matched.has(card.pair) ? "✓ Paire trouvée" : card.side === "a" ? "Terme" : "Définition"}</span>
                  <span>{card.text}</span>
                </div>
              </div>
            </motion.button>
          );
        })}
      </div>
      <p className="mt-4 text-center text-xs text-white/40">🔵 termes · 🟠 définitions — retrouve les paires !</p>
    </div>
  );
}
