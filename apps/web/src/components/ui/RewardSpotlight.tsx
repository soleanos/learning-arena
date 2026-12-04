"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { onSpotlight, type SpotlightReward, type SpotlightTone } from "@/lib/client/spotlight";

const TONES: Record<SpotlightTone, { ray: string; glow: string; text: string }> = {
  gold: { ray: "rgb(251 191 36 / 0.55)", glow: "rgb(251 191 36 / 0.45)", text: "text-amber-200" },
  violet: { ray: "rgb(192 132 252 / 0.5)", glow: "rgb(168 85 247 / 0.45)", text: "text-fuchsia-200" },
  cyan: { ray: "rgb(34 211 238 / 0.5)", glow: "rgb(6 182 212 / 0.45)", text: "text-cyan-200" },
  rose: { ray: "rgb(251 113 133 / 0.5)", glow: "rgb(244 63 94 / 0.45)", text: "text-rose-200" },
  emerald: { ray: "rgb(52 211 153 / 0.5)", glow: "rgb(16 185 129 / 0.45)", text: "text-emerald-200" },
};

/** Positions fixes : pas de hasard au rendu, donc aucun recalcul ni écart d'hydratation. */
export const SPARKLES = [
  { x: 8, y: 22, s: 10, d: 0 },
  { x: 88, y: 18, s: 14, d: 0.35 },
  { x: 18, y: 78, s: 12, d: 0.7 },
  { x: 80, y: 74, s: 9, d: 0.15 },
  { x: 50, y: 4, s: 11, d: 0.9 },
  { x: 4, y: 52, s: 8, d: 1.1 },
  { x: 95, y: 48, s: 10, d: 0.55 },
  { x: 32, y: 10, s: 7, d: 1.3 },
  { x: 68, y: 92, s: 9, d: 0.45 },
  { x: 38, y: 94, s: 7, d: 1.5 },
] as const;

/** Rayons de lumière, halo et éclats derrière un élément (transform/opacity uniquement : composés par le GPU). */
export function RewardRays({ tone = "gold", className = "" }: { tone?: SpotlightTone; className?: string }) {
  const t = TONES[tone];
  return (
    <span aria-hidden className={`fx-stage ${className}`} style={{ ["--fx-ray" as string]: t.ray, ["--fx-glow" as string]: t.glow }}>
      <span className="fx-rays" />
      <span className="fx-halo" />
      {SPARKLES.map((p, i) => (
        <span key={i} className="fx-sparkle" style={{ left: `${p.x}%`, top: `${p.y}%`, width: p.s, height: p.s, animationDelay: `${p.d}s` }} />
      ))}
    </span>
  );
}

const DURATION = 3400;

/** Overlay global : met en scène trophées, badges et objets gagnés, un à la fois. */
export function RewardSpotlightHost() {
  const [queue, setQueue] = useState<(SpotlightReward & { key: number })[]>([]);
  const current = queue[0];
  const next = useCallback(() => setQueue((q) => q.slice(1)), []);

  useEffect(() => onSpotlight((r) => setQueue((q) => (q.length >= 6 ? q : [...q, { ...r, key: Date.now() + Math.random() }]))), []);

  useEffect(() => {
    if (!current) return;
    const timer = setTimeout(next, DURATION);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && next();
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [current, next]);

  const tone = TONES[current?.tone ?? "gold"];

  return (
    <AnimatePresence mode="wait">
      {current && (
        <motion.div
          key={current.key}
          role="status"
          aria-live="assertive"
          className="fixed inset-0 z-[95] grid cursor-pointer place-items-center bg-ink-950/55 p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={next}
        >
          <motion.div
            className="relative flex flex-col items-center text-center"
            initial={{ scale: 0.4, y: 40, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.85, y: -20, opacity: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 18 }}
          >
            <span className="relative grid h-44 w-44 place-items-center">
              <RewardRays tone={current.tone} className="-inset-24" />
              <motion.span
                className="fx-medal relative grid h-28 w-28 place-items-center overflow-hidden rounded-full text-6xl"
                initial={{ rotateY: 180, scale: 0.6 }}
                animate={{ rotateY: 0, scale: 1 }}
                transition={{ type: "spring", stiffness: 180, damping: 14, delay: 0.08 }}
                style={{ ["--fx-glow" as string]: tone.glow }}
              >
                <span className="relative z-10 leading-none">{current.icon}</span>
                <span aria-hidden className="fx-shine" />
              </motion.span>
            </span>
            {current.eyebrow && <p className={`mt-2 text-xs font-bold tracking-[0.25em] uppercase ${tone.text}`}>{current.eyebrow}</p>}
            <p className="mt-1 font-display text-3xl font-bold text-white drop-shadow-lg">{current.title}</p>
            {current.subtitle && <p className="mt-1 max-w-xs text-sm text-white/75">{current.subtitle}</p>}
            {current.chips && current.chips.length > 0 && (
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {current.chips.map((c) => (
                  <span key={c} className="chip border-white/20 bg-white/10 px-3 py-1 text-sm text-white">
                    {c}
                  </span>
                ))}
              </div>
            )}
            <p className="mt-4 text-[11px] text-white/40">Cliquer pour continuer</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
