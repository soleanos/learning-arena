"use client";

import { motion } from "motion/react";
import { ArrowRight, Award, Map as MapIcon, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { celebrate } from "@/lib/client/confetti";
import { play } from "@/lib/client/sound";
import type { RewardView } from "@arena/domain/schemas";
import { companionStage } from "@arena/domain/companions";
import { levelFromXp } from "@arena/domain/gamification";
import { Mascot } from "@/components/Mascot";
import { useCompanion } from "@/components/companions/useCompanion";
import { RewardRays } from "@/components/ui/RewardSpotlight";

function useCountUp(target: number, duration = 1200) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    let frame: number;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setValue(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
}

export function RewardModal({ reward, courseId, onReplay }: { reward: RewardView; courseId: string; onReplay: () => void }) {
  const xp = useCountUp(reward.xpGained);
  const progress = Math.round((reward.user.levelProgress.current / reward.user.levelProgress.needed) * 100);
  const companion = useCompanion();
  const previousStage = companionStage(levelFromXp(Math.max(0, reward.user.xp - reward.xpGained)).level);
  const newStage = companionStage(reward.user.level);
  const evolved = reward.levelUp && newStage > previousStage;

  useEffect(() => {
    if (!reward.passed) return;
    if (reward.courseCompleted || reward.levelUp) {
      play("levelup");
      celebrate(reward.courseCompleted ? "epic" : "big");
    } else {
      play("win");
      celebrate();
    }
  }, [reward]);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-[85] grid place-items-center bg-ink-950/80 p-4 backdrop-blur-xl" role="dialog" aria-modal="true">
      <motion.div initial={{ scale: 0.85, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", damping: 18 }} className="glass-strong w-full max-w-md overflow-hidden p-8 text-center">
        <div className="relative mx-auto w-fit">
          {reward.passed && <RewardRays tone={reward.courseCompleted ? "gold" : reward.levelUp ? "violet" : "cyan"} className="-inset-12" />}
          {evolved ? (
            <div className="relative flex items-end justify-center gap-2">
              <motion.div initial={{ opacity: 1 }} animate={{ opacity: 0.45, scale: 0.9 }} transition={{ delay: 0.5, duration: 0.6 }}>
                <Mascot size={72} stage={previousStage} mood="happy" accessory={null} />
              </motion.div>
              <ArrowRight size={20} className="mb-6 text-violet-200" aria-hidden />
              <motion.div initial={{ opacity: 0, scale: 0.6, filter: "blur(6px)" }} animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }} transition={{ delay: 0.8, duration: 0.7, ease: [0.16, 1, 0.3, 1] }}>
                <Mascot size={124} stage={newStage} mood="joy" float />
              </motion.div>
            </div>
          ) : (
            <Mascot size={120} mood="joy" level={reward.user.level} className="relative mx-auto" float />
          )}
        </div>
        <h2 className="mt-2 font-display text-3xl font-bold">
          {evolved ? `${companion.name} évolue !` : reward.courseCompleted ? "Parcours terminé ! 🎓" : reward.levelUp ? `Niveau ${reward.user.level} ! 🚀` : reward.firstCompletion ? "Étape validée ! 🎉" : "Bien rejoué ! 💪"}
        </h2>
        {evolved && (
          <p className="mt-1 text-violet-200">
            Niveau {reward.user.level} : {companion.name} devient « {companion.info.stages[newStage].name} ». {companion.info.stages[newStage].blurb}
          </p>
        )}
        {reward.levelUp && !evolved && <p className="mt-1 text-violet-200">Vous devenez « {reward.user.levelTitle} »</p>}

        <div className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-gradient-to-br from-amber-400/20 to-orange-500/20 p-4">
            <p className="font-display text-4xl font-bold text-amber-200">+{xp}</p>
            <p className="text-xs font-semibold text-amber-100/70">XP gagnés</p>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-orange-500/20 to-rose-500/20 p-4">
            <p className="font-display text-4xl font-bold text-orange-200">🔥 {reward.user.streak}</p>
            <p className="text-xs font-semibold text-orange-100/70">jour(s) de série</p>
          </div>
        </div>
        {!reward.firstCompletion && <p className="mt-3 text-xs text-white/45">Les XP ne sont attribués qu&apos;à la première réussite ; votre meilleur score est conservé.</p>}

        <div className="mt-5 text-left">
          <div className="flex justify-between text-xs text-white/60">
            <span>
              Niveau {reward.user.level} · {reward.user.levelTitle}
            </span>
            <span>
              {reward.user.levelProgress.current}/{reward.user.levelProgress.needed} XP
            </span>
          </div>
          <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-white/10">
            <motion.div initial={{ width: 0 }} animate={{ width: `${progress}%` }} transition={{ duration: 1.2, delay: 0.3 }} className="h-full rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400" />
          </div>
        </div>

        {reward.newBadges.length > 0 && (
          <div className="mt-6">
            <p className="text-xs font-bold tracking-wider text-fuchsia-200 uppercase">Nouveau badge !</p>
            <div className="mt-2 flex flex-wrap justify-center gap-3">
              {reward.newBadges.map((b, i) => (
                <motion.div key={b.id} initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 0.6 + i * 0.2, type: "spring" }} className="fx-pop flex items-center gap-2 rounded-2xl border border-fuchsia-400/30 bg-fuchsia-500/10 px-3 py-2">
                  <span className="text-2xl">{b.emoji}</span>
                  <span className="text-left">
                    <span className="block text-sm font-bold">{b.name}</span>
                    <span className="block text-[11px] text-white/55">{b.description}</span>
                  </span>
                </motion.div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-8 flex flex-col gap-2.5">
          {reward.courseCompleted ? (
            <Link href={`/courses/${courseId}/certificate`} className="btn-success py-4">
              <Award size={18} /> Voir mon certificat
            </Link>
          ) : (
            reward.nextStepId && (
              <Link href={`/learn/${reward.nextStepId}`} className="btn-primary py-4">
                Étape suivante <ArrowRight size={18} />
              </Link>
            )
          )}
          <div className="grid grid-cols-2 gap-2.5">
            <Link href={`/courses/${courseId}`} className="btn-secondary text-sm">
              <MapIcon size={16} /> Le parcours
            </Link>
            <button className="btn-secondary text-sm" onClick={onReplay}>
              <RotateCcw size={16} /> Rejouer
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
