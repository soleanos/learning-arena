"use client";

import clsx from "clsx";
import { Lock } from "lucide-react";
import { COMPANION_STAGE_LEVELS, COMPANIONS, companionStage, type CompanionId, type CompanionStage } from "@arena/domain/companions";
import { Mascot } from "@/components/Mascot";

/** Les quatre stades d'un compagnon : atteints en couleur, à venir en silhouette. */
export function EvolutionTrack({ companion, level, size = 72, compact = false }: { companion: CompanionId; level: number; size?: number; compact?: boolean }) {
  const current = companionStage(level);
  const info = COMPANIONS[companion];
  return (
    <ol className={clsx("grid grid-cols-4", compact ? "gap-1" : "gap-2 sm:gap-3")} aria-label={`Évolutions de ${info.name}`}>
      {([0, 1, 2, 3] as CompanionStage[]).map((stage) => {
        const reached = stage <= current;
        const isCurrent = stage === current;
        return (
          <li
            key={stage}
            aria-current={isCurrent ? "step" : undefined}
            className={clsx(
              "flex min-w-0 flex-col items-center rounded-2xl border text-center",
              compact ? "px-1 py-2" : "px-2 py-3",
              isCurrent ? "border-violet-400/50 bg-violet-500/12" : "border-white/8 bg-white/[0.03]",
            )}
          >
            <Mascot companion={companion} stage={stage} size={size} accessory={null} silhouette={!reached} mood={isCurrent ? "happy" : "joy"} />
            <p className={clsx("mt-1 w-full truncate font-semibold", compact ? "text-[11px]" : "text-xs sm:text-sm", reached ? "text-white/90" : "text-white/50")}>{info.stages[stage].name}</p>
            <p className={clsx("flex items-center gap-1 tabular-nums", compact ? "text-[10px]" : "text-[11px]", isCurrent ? "text-violet-200" : "text-white/45")}>
              {!reached && <Lock size={10} aria-hidden />}
              {isCurrent ? "Actuel" : `Niv. ${COMPANION_STAGE_LEVELS[stage]}`}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
