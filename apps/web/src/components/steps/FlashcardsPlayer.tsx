"use client";

import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { play } from "@/lib/client/sound";
import type { FlashcardsContent } from "@arena/domain/schemas";
import { Markdown } from "@/components/Markdown";
import { ResultPanel, type PlayerProps } from "@/components/steps/common";

export function FlashcardsPlayer({ content, onComplete, completing }: PlayerProps<FlashcardsContent>) {
  const [queue, setQueue] = useState<number[]>(() => content.cards.map((_, i) => i));
  const [flipped, setFlipped] = useState(false);
  const [knownFirstTry, setKnownFirstTry] = useState<Set<number>>(new Set());
  const [reviewed, setReviewed] = useState<Set<number>>(new Set());
  const [done, setDone] = useState(false);

  const current = queue[0];
  const card = current !== undefined ? content.cards[current] : null;

  const rate = useCallback(
    (known: boolean) => {
      if (current === undefined) return;
      play(known ? "correct" : "flip");
      if (known && !reviewed.has(current)) setKnownFirstTry((s) => new Set(s).add(current));
      setReviewed((s) => new Set(s).add(current));
      const rest = queue.slice(1);
      const next = known ? rest : [...rest, current];
      setFlipped(false);
      if (next.length === 0) setDone(true);
      setQueue(next);
    },
    [current, queue, reviewed],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (done) return;
      if (e.key === " ") {
        e.preventDefault();
        setFlipped((f) => !f);
        play("flip");
      }
      if (flipped && e.key === "ArrowRight") rate(true);
      if (flipped && e.key === "ArrowLeft") rate(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flipped, rate, done]);

  if (done || !card) {
    return (
      <ResultPanel
        score={knownFirstTry.size}
        maxScore={content.cards.length}
        passed
        title="Paquet terminé ! 🃏"
        subtitle={`${knownFirstTry.size}/${content.cards.length} cartes connues du premier coup. Les autres reviendront dans tes révisions !`}
        onValidate={() => onComplete(knownFirstTry.size, content.cards.length)}
        onRetry={() => {
          setQueue(content.cards.map((_, i) => i));
          setKnownFirstTry(new Set());
          setReviewed(new Set());
          setDone(false);
        }}
        completing={completing}
      />
    );
  }

  return (
    <div className="mx-auto max-w-xl">
      <p className="mb-2 text-center text-white/60">{content.intro}</p>
      <div className="mb-6 flex items-center justify-center gap-2 text-sm text-white/50">
        <span>
          {reviewed.size}/{content.cards.length} vues
        </span>
        ·<span>{queue.length} restante(s)</span>·<span>✅ {knownFirstTry.size}</span>
      </div>

      <div className="relative h-80">
        {queue.slice(1, 3).map((_, i) => (
          <div key={i} className="absolute inset-0 rounded-3xl border border-white/10 bg-white/5" style={{ transform: `translateY(${(i + 1) * 10}px) scale(${1 - (i + 1) * 0.04})`, zIndex: -i - 1 }} />
        ))}
        <AnimatePresence mode="popLayout">
          <motion.button
            key={`${current}-${reviewed.size}`}
            initial={{ opacity: 0, y: 30, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 120, rotate: 8 }}
            onClick={() => {
              setFlipped((f) => !f);
              play("flip");
            }}
            className="perspective absolute inset-0"
            aria-label="Retourner la carte"
          >
            <div className={clsx("preserve-3d relative h-full w-full transition-transform duration-300", flipped && "card-flipped")}>
              <div className="backface-hidden absolute inset-0 flex flex-col items-center justify-center rounded-3xl border border-violet-400/30 bg-gradient-to-br from-violet-600/40 to-fuchsia-600/30 p-8 text-center shadow-2xl">
                {card.emoji && <span className="text-5xl">{card.emoji}</span>}
                <p className="mt-4 font-display text-2xl font-bold">{card.front}</p>
                <p className="mt-6 text-xs text-white/50">Clique ou appuie sur Espace pour retourner</p>
              </div>
              <div className="backface-hidden card-flipped absolute inset-0 flex flex-col items-center justify-center overflow-y-auto rounded-3xl border border-emerald-400/30 bg-gradient-to-br from-emerald-600/30 to-cyan-600/25 p-8 text-center shadow-2xl">
                <Markdown className="text-lg">{card.back}</Markdown>
              </div>
            </div>
          </motion.button>
        </AnimatePresence>
      </div>

      <div className={clsx("mt-8 grid grid-cols-2 gap-4 transition", !flipped && "pointer-events-none opacity-30")}>
        <button className="btn rounded-2xl border-2 border-amber-400/40 bg-amber-500/10 py-4 text-amber-100 hover:bg-amber-500/20" onClick={() => rate(false)}>
          🤔 À revoir
        </button>
        <button className="btn rounded-2xl border-2 border-emerald-400/40 bg-emerald-500/10 py-4 text-emerald-100 hover:bg-emerald-500/20" onClick={() => rate(true)}>
          😎 Je savais
        </button>
      </div>
    </div>
  );
}
