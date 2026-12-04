"use client";

import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";

export function Gauges({ gauges, deltas }: { gauges: { id: string; label: string; emoji: string; value: number }[]; deltas?: Record<string, number> }) {
  return (
    <ul className="space-y-3.5">
      {gauges.map((g) => {
        const delta = deltas?.[g.id] ?? 0;
        const value = Math.max(0, Math.min(100, g.value));
        return (
          <li key={g.id}>
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium">
                {g.emoji} {g.label}
              </span>
              <span className="flex items-center gap-2">
                <AnimatePresence>
                  {delta !== 0 && (
                    <motion.span
                      key={`${g.id}-${delta}-${value}`}
                      initial={{ opacity: 0, y: 8, scale: 0.8 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0 }}
                      className={clsx("rounded-md px-1.5 text-xs font-bold", delta > 0 ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300")}
                    >
                      {delta > 0 ? "+" : ""}
                      {delta}
                    </motion.span>
                  )}
                </AnimatePresence>
                <span className="font-semibold tabular-nums">{Math.round(value)}</span>
              </span>
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/10">
              <motion.div
                className={clsx("h-full rounded-full", value >= 65 ? "bg-gradient-to-r from-emerald-400 to-teal-400" : value >= 35 ? "bg-gradient-to-r from-amber-400 to-orange-400" : "bg-gradient-to-r from-rose-500 to-red-500")}
                initial={false}
                animate={{ width: `${value}%` }}
                transition={{ type: "spring", damping: 20, stiffness: 90 }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** Radar SVG des compétences (scores sur 10). */
export function Radar({ items, size = 260 }: { items: { id: string; label: string; score: number }[]; size?: number }) {
  const n = items.length;
  const c = size / 2;
  const r = size / 2 - 44;
  const point = (i: number, ratio: number) => {
    const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
    return [Math.round((c + Math.cos(angle) * r * ratio) * 100) / 100, Math.round((c + Math.sin(angle) * r * ratio) * 100) / 100] as const;
  };
  const polygon = items.map((it, i) => point(i, Math.max(0.04, it.score / 10)).join(",")).join(" ");
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="mx-auto overflow-visible" role="img" aria-label="Radar des compétences">
      <defs>
        <linearGradient id="radar-fill" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--color-violet-500)" stopOpacity="0.55" />
          <stop offset="100%" stopColor="var(--color-fuchsia-500)" stopOpacity="0.35" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75, 1].map((ratio) => (
        <polygon key={ratio} points={items.map((_, i) => point(i, ratio).join(",")).join(" ")} fill="none" stroke="currentColor" className="text-white/10" />
      ))}
      {items.map((_, i) => {
        const [x, y] = point(i, 1);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke="currentColor" className="text-white/10" />;
      })}
      <motion.polygon points={polygon} fill="url(#radar-fill)" stroke="var(--color-violet-400)" strokeWidth={2} initial={{ opacity: 0, scale: 0.3 }} animate={{ opacity: 1, scale: 1 }} style={{ transformOrigin: `${c}px ${c}px` }} transition={{ duration: 0.8 }} />
      {items.map((it, i) => {
        const [x, y] = point(i, Math.max(0.04, it.score / 10));
        const [lx, ly] = point(i, 1.22);
        return (
          <g key={it.id}>
            <circle cx={x} cy={y} r={4} fill="var(--color-fuchsia-400)" />
            <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" className="fill-white/75 text-[11px] font-semibold">
              {it.label}
            </text>
            <text x={lx} y={ly + 13} textAnchor="middle" dominantBaseline="middle" className="fill-white/45 text-[10px]">
              {it.score}/10
            </text>
          </g>
        );
      })}
    </svg>
  );
}
