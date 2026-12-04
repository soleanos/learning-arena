"use client";

import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { play } from "@/lib/client/sound";

interface Category {
  id: string;
  label: string;
  emoji: string;
}
interface Item {
  text: string;
  categoryId: string;
  explanation: string;
}
interface Placement {
  item: Item;
  chosen: string;
  correct: boolean;
}

const BIN_STYLES = [
  { ring: "border-sky-400/50", glow: "shadow-[0_0_40px_-8px] shadow-sky-400/60", bg: "from-sky-500/20 to-sky-500/5", text: "text-sky-200" },
  { ring: "border-fuchsia-400/50", glow: "shadow-[0_0_40px_-8px] shadow-fuchsia-400/60", bg: "from-fuchsia-500/20 to-fuchsia-500/5", text: "text-fuchsia-200" },
  { ring: "border-amber-400/50", glow: "shadow-[0_0_40px_-8px] shadow-amber-400/60", bg: "from-amber-500/20 to-amber-500/5", text: "text-amber-200" },
];

function shuffle<T>(list: T[]): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function CategorizeGame({ prompt, categories, items, onFinish }: { prompt: string; categories: Category[]; items: Item[]; onFinish: (score: number, max: number, perfect: boolean) => void }) {
  const deck = useMemo(() => shuffle(items), [items]);
  const [index, setIndex] = useState(0);
  const [placed, setPlaced] = useState<Placement[]>([]);
  const [feedback, setFeedback] = useState<Placement | null>(null);
  const [streak, setStreak] = useState(0);
  const [hover, setHover] = useState<string | null>(null);
  const bins = useRef<Record<string, HTMLDivElement | null>>({});
  const current = deck[index];
  const score = placed.filter((p) => p.correct).length;

  const choose = useCallback(
    (categoryId: string) => {
      if (feedback || !current) return;
      const correct = current.categoryId === categoryId;
      play(correct ? "correct" : "wrong");
      setStreak((s) => (correct ? s + 1 : 0));
      const placement = { item: current, chosen: categoryId, correct };
      setPlaced((p) => [...p, placement]);
      setFeedback(placement);
    },
    [feedback, current],
  );

  const next = useCallback(() => {
    if (!feedback) return;
    setFeedback(null);
    if (index + 1 >= deck.length) {
      const final = placed.filter((p) => p.correct).length;
      onFinish(final, deck.length, final === deck.length);
      return;
    }
    setIndex((i) => i + 1);
  }, [feedback, index, deck.length, placed, onFinish]);

  // Une bonne réponse enchaîne automatiquement ; une erreur laisse le temps de lire l'explication.
  useEffect(() => {
    if (!feedback?.correct) return;
    const t = setTimeout(next, 1100);
    return () => clearTimeout(t);
  }, [feedback, next]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (!feedback && n >= 1 && n <= categories.length) choose(categories[n - 1].id);
      else if (feedback && e.key === "Enter") next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [feedback, categories, choose, next]);

  const binAt = (x: number, y: number) => {
    for (const c of categories) {
      const r = bins.current[c.id]?.getBoundingClientRect();
      if (r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return c.id;
    }
    return null;
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="font-medium text-white/80">{prompt}</p>
        <div className="flex items-center gap-2">
          {streak >= 2 && <span className="chip border-orange-400/40 bg-orange-500/15 text-orange-200">🔥 Série ×{streak}</span>}
          <span className="chip border-white/10 bg-white/5">
            {score}/{deck.length}
          </span>
        </div>
      </div>

      <div className="mb-5 flex gap-1.5">
        {deck.map((_, i) => {
          const p = placed[i];
          return <div key={i} className={clsx("h-1.5 flex-1 rounded-full transition-colors", p ? (p.correct ? "bg-emerald-400" : "bg-rose-400") : i === index ? "bg-white/50" : "bg-white/10")} />;
        })}
      </div>

      <div className="relative flex min-h-44 items-center justify-center">
        <AnimatePresence mode="popLayout">
          {current && !feedback && (
            <motion.div
              key={index}
              drag
              dragSnapToOrigin
              dragElastic={0.6}
              whileDrag={{ scale: 1.06, rotate: -2, cursor: "grabbing" }}
              onDrag={(_, info) => setHover(binAt(info.point.x - window.scrollX, info.point.y - window.scrollY))}
              onDragEnd={(_, info) => {
                const target = binAt(info.point.x - window.scrollX, info.point.y - window.scrollY);
                setHover(null);
                if (target) choose(target);
              }}
              initial={{ opacity: 0, y: -30, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.6, transition: { duration: 0.2 } }}
              className="relative z-10 max-w-md cursor-grab touch-none rounded-3xl border border-white/15 bg-gradient-to-br from-white/15 to-white/[0.04] px-8 py-7 text-center shadow-2xl shadow-black/30 select-none"
            >
              <p className="font-display text-xl leading-snug font-bold">{current.text}</p>
              <p className="mt-3 text-xs text-white/45">Glissez la carte vers la bonne catégorie, ou utilisez les boutons ci-dessous.</p>
            </motion.div>
          )}
          {feedback && (
            <motion.div
              key={`fb-${index}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0, x: feedback.correct ? 0 : [0, -10, 10, -6, 6, 0] }}
              exit={{ opacity: 0 }}
              className={clsx("w-full max-w-xl rounded-3xl border p-5", feedback.correct ? "border-emerald-400/40 bg-emerald-500/10" : "border-rose-400/40 bg-rose-500/10")}
            >
              <p className="font-display text-lg font-bold">
                {feedback.correct ? "✅ Bien classé !" : `❌ Ce n'était pas « ${categories.find((c) => c.id === feedback.chosen)?.label} »`}
              </p>
              <p className="mt-1 text-sm text-white/80">
                <span className="font-semibold">« {feedback.item.text} »</span> → {categories.find((c) => c.id === feedback.item.categoryId)?.emoji} {categories.find((c) => c.id === feedback.item.categoryId)?.label}
              </p>
              {feedback.item.explanation && <p className="mt-2 text-sm text-white/65">{feedback.item.explanation}</p>}
              {!feedback.correct && (
                <button className="btn-primary mt-4 w-full" onClick={next}>
                  Continuer (Entrée)
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className={clsx("mt-6 grid gap-3", categories.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2")}>
        {categories.map((c, i) => {
          const style = BIN_STYLES[i % BIN_STYLES.length];
          const inBin = placed.filter((p) => p.item.categoryId === c.id && p.correct);
          return (
            <div key={c.id} ref={(el) => void (bins.current[c.id] = el)}>
              <motion.button
                type="button"
                onClick={() => choose(c.id)}
                disabled={!!feedback}
                animate={{ scale: hover === c.id ? 1.04 : 1 }}
                className={clsx(
                  "flex min-h-32 w-full flex-col rounded-3xl border-2 border-dashed bg-gradient-to-b p-4 text-left transition-shadow disabled:cursor-default",
                  style.ring,
                  style.bg,
                  hover === c.id && style.glow,
                )}
              >
                <span className="flex items-center justify-between">
                  <span className={clsx("font-display text-lg font-bold", style.text)}>
                    {c.emoji} {c.label}
                  </span>
                  <kbd className="rounded-md border border-white/15 px-1.5 text-xs text-white/50">{i + 1}</kbd>
                </span>
                <span className="mt-3 flex flex-wrap gap-1.5">
                  <AnimatePresence>
                    {inBin.map((p) => (
                      <motion.span key={p.item.text} initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="rounded-lg bg-white/10 px-2 py-0.5 text-xs text-white/80">
                        {p.item.text}
                      </motion.span>
                    ))}
                  </AnimatePresence>
                </span>
              </motion.button>
            </div>
          );
        })}
      </div>
      <p className="mt-4 text-center text-xs text-white/40">Raccourcis clavier : {categories.map((c, i) => `${i + 1} = ${c.label}`).join(" · ")}</p>
    </div>
  );
}
