"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { Mascot } from "@/components/Mascot";
import { useCompanion } from "@/components/companions/useCompanion";

const MESSAGES = [
  "{name} rassemble les ressources pédagogiques… 📚",
  "Structuration du sujet en étapes progressives",
  "Vérification de la cohérence des quiz",
  "Préparation d'exemples pratiques et d'analogies",
  "Conception de l'évaluation finale",
  "Adaptation de la difficulté à votre niveau",
  "Dernières vérifications de qualité…",
];

const PHASES = ["Analyse de votre profil", "Conception des modules", "Création des défis et jeux", "Préparation de la première leçon"];

export function GenerationOverlay({ topic }: { topic: string }) {
  const [index, setIndex] = useState(0);
  const [progress, setProgress] = useState(4);
  const { name } = useCompanion();

  useEffect(() => {
    const msg = setInterval(() => setIndex((i) => (i + 1) % MESSAGES.length), 2400);
    const prog = setInterval(() => setProgress((p) => p + (96 - p) * 0.045), 400);
    return () => {
      clearInterval(msg);
      clearInterval(prog);
    };
  }, []);

  const phase = Math.min(PHASES.length - 1, Math.floor(progress / 25));

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[90] grid place-items-center bg-ink-950/85 p-6 backdrop-blur-2xl"
      role="status"
      aria-live="polite"
    >
      <div className="w-full max-w-lg text-center">
        <div className="relative mx-auto mb-6 w-fit">
          <div className="absolute inset-0 animate-ping rounded-full bg-violet-500/20" />
          <Mascot size={150} mood="thinking" float />
        </div>
        <h2 className="font-display text-3xl font-bold">
          Votre parcours <span className="text-gradient">{topic}</span> se construit…
        </h2>
        <div className="mt-4 h-7">
          <AnimatePresence mode="wait">
            <motion.p key={index} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="text-white/70">
              {MESSAGES[index].replace("{name}", name)}
            </motion.p>
          </AnimatePresence>
        </div>
        <div className="mt-8 h-3 overflow-hidden rounded-full bg-white/10">
          <div className="h-full rounded-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-cyan-400 transition-all duration-500" style={{ width: `${progress}%` }} />
        </div>
        <ul className="mt-6 space-y-2 text-left text-sm">
          {PHASES.map((p, i) => (
            <li key={p} className={`flex items-center gap-3 rounded-xl px-3 py-2 transition ${i <= phase ? "bg-white/5 text-white" : "text-white/35"}`}>
              <span className={`grid h-6 w-6 place-items-center rounded-full text-xs ${i < phase ? "bg-emerald-500 text-white" : i === phase ? "animate-pulse bg-violet-500 text-white" : "bg-white/10"}`}>
                {i < phase ? "✓" : i + 1}
              </span>
              {p}
            </li>
          ))}
        </ul>
      </div>
    </motion.div>
  );
}
