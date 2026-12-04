"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { COMPANION_STAGE_LEVELS } from "@arena/domain/companions";
import { xpForLevel } from "@arena/domain/gamification";
import { Mascot } from "@/components/Mascot";
import { EvolutionTrack } from "@/components/companions/EvolutionTrack";
import { useCompanion } from "@/components/companions/useCompanion";

/** Profil : le compagnon du joueur, son stade et la route jusqu'à sa prochaine évolution. */
export function CompanionPanel({ xp, level, shop }: { xp: number; level: number; shop: boolean }) {
  const { id, info, stage, stageInfo, nextLevel } = useCompanion();
  const from = xpForLevel(COMPANION_STAGE_LEVELS[stage]);
  const to = nextLevel ? xpForLevel(nextLevel) : from;
  const ratio = nextLevel ? Math.min(1, Math.max(0, (xp - from) / (to - from))) : 1;

  return (
    <section id="compagnon" className="glass relative scroll-mt-24 overflow-hidden p-6 sm:p-8" aria-labelledby="companion-title">
      <div className="grid items-center gap-6 md:grid-cols-[auto_minmax(0,1fr)] md:gap-8">
        <div className="relative mx-auto grid h-44 w-44 place-items-center rounded-full bg-gradient-to-b from-violet-500/15 to-transparent sm:h-52 sm:w-52">
          <Mascot size={180} float className="h-40 w-40 sm:h-48 sm:w-48" />
        </div>
        <div className="min-w-0">
          <h2 id="companion-title" className="font-display text-2xl font-bold sm:text-3xl">
            {info.name} <span className="text-lg font-semibold text-white/55 sm:text-xl">· {stageInfo.name}</span>
          </h2>
          <p className="mt-1 text-white/70">{stageInfo.blurb}</p>

          <div className="mt-5">
            {nextLevel ? (
              <>
                <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm">
                  <span className="font-semibold">
                    Prochaine évolution : {info.stages[(stage + 1) as 1 | 2 | 3].name}
                  </span>
                  <span className="text-white/55 tabular-nums">
                    Niveau {level} / {nextLevel}
                  </span>
                </div>
                <div className="mt-2 h-3 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)} aria-label={`Progression vers l'évolution de ${info.name}`}>
                  <motion.div initial={{ width: 0 }} animate={{ width: `${ratio * 100}%` }} transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }} className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400" />
                </div>
                <p className="mt-1.5 text-xs text-white/50 tabular-nums">Encore {Math.max(0, to - xp)} XP. Chaque étape de parcours rapproche {info.name} de sa prochaine forme.</p>
              </>
            ) : (
              <p className="flex items-center gap-2 text-sm font-semibold text-amber-200">
                <Sparkles size={16} aria-hidden /> Forme ultime atteinte. {info.name} rayonne de tout ce que vous avez appris.
              </p>
            )}
          </div>

          {shop && (
            <Link href="/shop?category=companion" className="btn-secondary mt-5 inline-flex py-2.5 text-sm">
              Changer de compagnon <ArrowRight size={15} aria-hidden />
            </Link>
          )}
        </div>
      </div>
      <div className="mt-6">
        <EvolutionTrack key={id} companion={id} level={level} size={64} />
      </div>
    </section>
  );
}
