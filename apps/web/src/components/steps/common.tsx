"use client";

import { motion } from "motion/react";
import { RotateCcw, Sparkles } from "lucide-react";
import type { ReactNode } from "react";
import { Mascot } from "@/components/Mascot";

export interface PlayerProps<T> {
  content: T;
  onComplete: (score: number, maxScore: number) => Promise<void>;
  completing: boolean;
}

export function ResultPanel({
  score,
  maxScore,
  passed,
  title,
  subtitle,
  onValidate,
  onRetry,
  completing,
  children,
}: {
  score: number;
  maxScore: number;
  passed: boolean;
  title: string;
  subtitle?: string;
  onValidate: () => void;
  onRetry?: () => void;
  completing: boolean;
  children?: ReactNode;
}) {
  const ratio = maxScore ? score / maxScore : 0;
  const nbStars = !passed ? 0 : ratio >= 1 ? 3 : ratio >= 0.75 ? 2 : 1;
  return (
    <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="glass-strong mx-auto max-w-2xl p-6 text-center sm:p-10">
      <Mascot size={110} mood={passed ? "joy" : "thinking"} className="mx-auto" />
      <div className="mt-2 flex justify-center gap-2 text-4xl">
        {[1, 2, 3].map((n) => (
          <motion.span
            key={n}
            initial={{ scale: 0, rotate: -30 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ delay: 0.2 + n * 0.15, type: "spring" }}
            className={n <= nbStars ? "" : "opacity-20 grayscale"}
          >
            ⭐
          </motion.span>
        ))}
      </div>
      <h2 className="mt-3 font-display text-3xl font-bold">{title}</h2>
      {subtitle && <p className="mt-2 text-white/65">{subtitle}</p>}
      <p className="mt-4 font-display text-5xl font-bold text-gradient">{Math.round(ratio * 100)}%</p>
      {children && <div className="mt-6 text-left">{children}</div>}
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {onRetry && (
          <button className="btn-secondary" onClick={onRetry}>
            <RotateCcw size={18} /> Rejouer
          </button>
        )}
        {passed && (
          <button className="btn-primary" onClick={onValidate} disabled={completing}>
            <Sparkles size={18} /> {completing ? "Enregistrement…" : "Récupérer mes XP"}
          </button>
        )}
      </div>
    </motion.div>
  );
}
