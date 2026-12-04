"use client";

import { motion } from "motion/react";
import { CATEGORY_META, QUESTION_CATEGORIES } from "@arena/domain/arena/meta";

export const WHEEL_SECTORS = [...QUESTION_CATEGORIES, "joker"] as const;
export type WheelSector = (typeof WHEEL_SECTORS)[number];
const SLICE = 360 / WHEEL_SECTORS.length;

/** Rotation (cumulée, toujours dans le sens horaire) qui amène le secteur choisi sous le pointeur. */
export function rotationFor(sector: WheelSector, current: number, turns = 5): number {
  const k = WHEEL_SECTORS.indexOf(sector);
  const target = (360 - (k * SLICE + SLICE / 2)) % 360;
  const base = current - (((current % 360) + 360) % 360);
  return base + 360 * turns + target + (Math.random() - 0.5) * SLICE * 0.6;
}

export function Wheel({ rotation, size = 300, onDone }: { rotation: number; size?: number; onDone?: () => void }) {
  const c = size / 2;
  const r = size / 2 - 10;
  const point = (deg: number, radius: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return [Math.round((c + Math.cos(a) * radius) * 100) / 100, Math.round((c + Math.sin(a) * radius) * 100) / 100] as const;
  };
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <motion.svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        animate={{ rotate: rotation }}
        transition={{ duration: 2.8, ease: [0.12, 0.8, 0.2, 1] }}
        onAnimationComplete={onDone}
        className="drop-shadow-[0_12px_30px_rgb(0_0_0/0.35)]"
        role="img"
        aria-label="Roue des catégories"
      >
        <circle cx={c} cy={c} r={r + 8} fill="#1f2937" />
        <circle cx={c} cy={c} r={r + 5} fill="none" stroke="#fbbf24" strokeWidth={3} strokeDasharray="2 10" />
        {WHEEL_SECTORS.map((s, i) => {
          const [x0, y0] = point(i * SLICE, r);
          const [x1, y1] = point((i + 1) * SLICE, r);
          const [lx, ly] = point(i * SLICE + SLICE / 2, r * 0.66);
          const color = s === "joker" ? "#f59e0b" : CATEGORY_META[s].color;
          return (
            <g key={s}>
              <path d={`M ${c} ${c} L ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1} Z`} fill={color} stroke="#111827" strokeWidth={2} />
              <path d={`M ${c} ${c} L ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1} Z`} fill="url(#wheel-shine)" />
              <text x={lx} y={ly} textAnchor="middle" dominantBaseline="central" fontSize={size / 11} transform={`rotate(${i * SLICE + SLICE / 2} ${lx} ${ly})`}>
                {s === "joker" ? "🃏" : CATEGORY_META[s].emoji}
              </text>
            </g>
          );
        })}
        <defs>
          <radialGradient id="wheel-shine" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0%" stopColor="white" stopOpacity="0.25" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx={c} cy={c} r={size / 10} fill="#111827" stroke="#fbbf24" strokeWidth={3} />
        <text x={c} y={c} textAnchor="middle" dominantBaseline="central" fontSize={size / 12}>
          🎓
        </text>
      </motion.svg>
      <svg className="absolute -top-2 left-1/2 -translate-x-1/2" width="34" height="40" viewBox="0 0 34 40" aria-hidden>
        <path d="M17 38 L3 6 Q17 -2 31 6 Z" fill="#fbbf24" stroke="#92400e" strokeWidth="2" />
      </svg>
    </div>
  );
}
