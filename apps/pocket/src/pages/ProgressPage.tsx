import clsx from "clsx";
import { Award, CheckCircle2, Flame, Sparkles, Trophy } from "lucide-react";
import { useMemo } from "react";
import { Mascot } from "@/components/Mascot";
import { EvolutionTrack } from "@/components/companions/EvolutionTrack";
import { useCompanion } from "@/components/companions/useCompanion";
import { usePocket } from "@pocket/lib/providers-bridge";
import { settingsHref } from "@pocket/lib/router";
import { getOfflineBadgeViews } from "@pocket/lib/storage";

export function ProgressPage() {
  const { user, state } = usePocket();
  const companion = useCompanion();
  const badges = useMemo(() => getOfflineBadgeViews(state), [state]);
  const earnedCount = badges.filter((b) => b.awardedAt).length;
  const stepsDone = Object.keys(state.steps).length;
  const coursesDone = Object.keys(state.coursesCompleted).length;
  const progress = user ? Math.round((user.levelProgress.current / user.levelProgress.needed) * 100) : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 pt-5 pb-24 sm:px-6 sm:pt-8">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold sm:text-4xl">Progression</h1>
          <p className="mt-1 text-sm text-white/55">Ton parcours et tes badges enregistrés localement sur cet appareil.</p>
        </div>
        <a href={settingsHref()} className="btn-secondary text-xs sm:text-sm">
          Personnaliser
        </a>
      </div>

      {/* Profil & XP */}
      {user && (
        <section className="glass-strong p-5 sm:p-7">
          <div className="flex items-center gap-4">
            <span className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl border border-white/10 bg-white/5 text-4xl">
              {user.avatar}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-xl font-bold sm:text-2xl">{user.displayName}</p>
              <p className="text-sm text-white/65">
                Niveau {user.level} · {user.levelTitle} · <span className="font-semibold text-white">{user.xp.toLocaleString("fr-FR")} XP</span>
              </p>
              <div className="mt-2.5">
                <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-gradient-to-r from-violet-400 to-fuchsia-400 transition-all duration-700" style={{ width: `${progress}%` }} />
                </div>
                <p className="mt-1 text-[11px] text-white/50">
                  {user.levelProgress.current} / {user.levelProgress.needed} XP vers le niveau {user.level + 1}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
              <p className="flex items-center gap-1.5 text-xs text-white/55">
                <CheckCircle2 size={14} className="text-emerald-400" /> Étapes
              </p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">{stepsDone}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
              <p className="flex items-center gap-1.5 text-xs text-white/55">
                <Trophy size={14} className="text-amber-300" /> Parcours finis
              </p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">{coursesDone}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
              <p className="flex items-center gap-1.5 text-xs text-white/55">
                <Flame size={14} className="text-orange-400" /> Série
              </p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">
                {user.streak} j <span className="text-xs font-normal text-white/45">(max {user.bestStreak})</span>
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
              <p className="flex items-center gap-1.5 text-xs text-white/55">
                <Award size={14} className="text-fuchsia-300" /> Badges
              </p>
              <p className="mt-1 font-display text-2xl font-bold tabular-nums">
                {earnedCount}/{badges.length}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Compagnon */}
      <section className="glass p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <Mascot size={82} mood="happy" float className="shrink-0" />
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-violet-300 uppercase">
                <Sparkles size={13} /> Compagnon · stade {companion.stage + 1}/4
              </p>
              <h2 className="font-display text-xl font-bold">
                {companion.name} — {companion.stageInfo.name}
              </h2>
              <p className="mt-0.5 text-sm text-white/60">{companion.stageInfo.blurb}</p>
            </div>
          </div>
        </div>
        <div className="pocket-evo-scope mt-5">
          <EvolutionTrack companion={companion.id} level={companion.level} size={56} />
        </div>
      </section>

      {/* Badges */}
      <section className="glass p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">Badges</h2>
          <span className="text-xs font-semibold text-white/55">
            {earnedCount} / {badges.length} débloqués
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {badges.map((b) => {
            const unlocked = Boolean(b.awardedAt);
            return (
              <div
                key={b.id}
                className={clsx(
                  "flex items-center gap-3.5 rounded-2xl border p-3.5 transition",
                  unlocked ? "border-fuchsia-400/35 bg-fuchsia-500/10" : "border-white/10 bg-white/[0.02] opacity-55",
                )}
              >
                <span className={clsx("grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white/10 text-2xl", !unlocked && "grayscale")}>
                  {b.emoji}
                </span>
                <div className="min-w-0">
                  <p className="font-semibold text-white">{b.name}</p>
                  <p className="text-xs text-white/60">{b.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
