"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { Mascot } from "@/components/Mascot";

/** Écran d'attente pendant une génération IA (quelques secondes à une minute selon le modèle). */
export function BusyOverlay({ title, messages, phases }: { title: string; messages: string[]; phases: string[] }) {
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(5);

  useEffect(() => {
    const msg = setInterval(() => setIndex((i) => (i + 1) % messages.length), 2600);
    const prog = setInterval(() => setProgress((p) => p + (95 - p) * 0.05), 400);
    return () => {
      clearInterval(msg);
      clearInterval(prog);
    };
  }, [messages.length]);

  const phase = Math.min(phases.length - 1, Math.floor((progress / 100) * phases.length));

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[90] grid place-items-center bg-ink-950/85 p-6 backdrop-blur-2xl" role="status" aria-live="polite">
      <div className="w-full max-w-md text-center">
        <Mascot size={130} mood="thinking" float className="mx-auto" />
        <p className="mt-4 font-display text-2xl font-bold">{title}</p>
        <div className="mt-2 h-6">
          <AnimatePresence mode="wait">
            <motion.p key={index} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="text-sm text-white/60">
              {messages[index]}
            </motion.p>
          </AnimatePresence>
        </div>
        <div className="mt-6 h-2 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-gradient-to-r from-violet-400 via-fuchsia-400 to-cyan-400 transition-[width] duration-500" style={{ width: `${progress}%` }} />
        </div>
        <ol className="mt-6 space-y-2 text-left text-sm">
          {phases.map((p, i) => (
            <li key={p} className={i < phase ? "text-emerald-300" : i === phase ? "font-semibold text-white" : "text-white/35"}>
              {i < phase ? "✓" : i === phase ? "◉" : "○"} {p}
            </li>
          ))}
        </ol>
      </div>
    </motion.div>
  );
}
