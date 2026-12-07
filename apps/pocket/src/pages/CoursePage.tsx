import { ArrowLeft, Award, Clock, Play, WifiOff } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { LEVEL_LABELS } from "@arena/domain/schemas";
import { COLOR_STYLES } from "@arena/domain/theme";
import { Mascot } from "@/components/Mascot";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { PocketCourseMap } from "@pocket/components/PocketCourseMap";
import { fetchCourse } from "@pocket/lib/catalog";
import { usePocket } from "@pocket/lib/providers-bridge";
import { catalogHref, certificateHref, learnHref } from "@pocket/lib/router";
import { buildCourseRuntimeView } from "@pocket/lib/storage";
import type { PocketCourseDetail } from "@pocket/lib/types";

function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m}` : `${h} h`;
}

export function CoursePage({ slug }: { slug: string }) {
  const { state } = usePocket();
  const [course, setCourse] = useState<PocketCourseDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ctaRef = useRef<HTMLDivElement>(null);
  const [ctaVisible, setCtaVisible] = useState(true);

  useEffect(() => {
    setCourse(null);
    setError(null);
    fetchCourse(slug)
      .then(setCourse)
      .catch((e: Error) => setError(e.message));
  }, [slug]);

  const runtime = useMemo(() => (course ? buildCourseRuntimeView(course, state) : null), [course, state]);

  useEffect(() => {
    const el = ctaRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => setCtaVisible(entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [runtime]);

  if (error) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-20 text-center">
        <Mascot size={104} mood="thinking" />
        <h1 className="mt-4 font-display text-2xl font-bold">Parcours introuvable</h1>
        <p className="mt-2 text-sm text-white/55">{error}</p>
        <a href={catalogHref()} className="btn-secondary mt-6">
          <ArrowLeft size={16} /> Retour aux parcours
        </a>
      </div>
    );
  }

  if (!runtime) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
        <div className="skeleton h-52 rounded-3xl" />
        <div className="skeleton h-16 rounded-3xl" />
        <div className="mx-auto skeleton h-20 w-20 rounded-full" />
      </div>
    );
  }

  const c = COLOR_STYLES[runtime.color];
  const ratio = runtime.progress.total ? runtime.progress.completed / runtime.progress.total : 0;
  const ctaLabel = runtime.progress.completed === 0 ? "Commencer l'aventure" : "Continuer";

  return (
    <div className="mx-auto max-w-4xl px-4 pt-4 pb-28 sm:px-6 sm:pt-7">
      <div className="mb-4">
        <a href={catalogHref()} className="btn-ghost -ml-2 inline-flex items-center gap-1.5 text-sm">
          <ArrowLeft size={16} /> Tous les parcours
        </a>
      </div>

      <div className="relative overflow-hidden rounded-[2rem] border border-white/10 p-5 sm:p-8">
        <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${c.gradient} opacity-25`} />
        <div className={`pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-gradient-to-br ${c.gradient} opacity-35 blur-3xl`} />
        <div className="relative grid grid-cols-[1fr_auto] items-center gap-4 sm:flex sm:flex-row sm:gap-6">
          <span className="text-5xl drop-shadow-2xl sm:text-7xl">{runtime.emoji}</span>
          <div className="col-span-2 row-start-2 min-w-0 flex-1">
            <div className="flex flex-wrap gap-2">
              <span className="chip border-white/20 bg-white/10 text-white">{LEVEL_LABELS[runtime.level]}</span>
              <span className="chip border-white/20 bg-white/10 text-white">
                <Clock size={12} /> ≈ {formatDuration(runtime.estimatedMinutes)}
              </span>
              <span className="chip border-white/20 bg-white/10 text-white">
                <WifiOff size={12} /> Hors-ligne
              </span>
            </div>
            <h1 className="mt-3 font-display text-[1.6rem] leading-tight font-bold text-balance sm:text-4xl">{runtime.title}</h1>
            {runtime.tagline && <p className="mt-1 text-sm text-white/75 sm:text-lg">{runtime.tagline}</p>}
          </div>
          <ProgressRing value={ratio} size={82} stroke={7} color={c.hex} color2={c.hex2}>
            <span className="text-center">
              <span className="block font-display text-lg font-bold sm:text-xl">{Math.round(ratio * 100)}%</span>
              <span className="text-[10px] text-white/60">
                {runtime.progress.completed}/{runtime.progress.total}
              </span>
            </span>
          </ProgressRing>
        </div>

        {runtime.description && <p className="relative mt-5 text-sm text-white/75 sm:text-base">{runtime.description}</p>}

        {runtime.skills.length > 0 && (
          <div className="relative mt-4 flex flex-wrap gap-2">
            {runtime.skills.map((s) => (
              <span key={s} className="rounded-full bg-black/20 px-3 py-1 text-xs text-white/85">
                ✓ {s}
              </span>
            ))}
          </div>
        )}

        {runtime.readySteps < runtime.totalPlannedSteps && (
          <p className="relative mt-4 text-xs text-white/60">
            Ce parcours inclut les {runtime.readySteps} étapes actuellement publiées et prêtes hors-ligne (sur {runtime.totalPlannedSteps} prévues).
          </p>
        )}

        <div ref={ctaRef} className="relative mt-6 flex flex-wrap items-center gap-3">
          {runtime.nextStepId && (
            <a href={learnHref(runtime.slug, runtime.nextStepId)} className="btn-primary flex-1 sm:flex-none">
              <Play size={18} /> {ctaLabel}
            </a>
          )}
          {runtime.completedAt && (
            <a href={certificateHref(runtime.slug)} className="btn-success flex-1 sm:flex-none">
              <Award size={18} /> Mon certificat
            </a>
          )}
        </div>
      </div>

      <div className="mt-8 sm:mt-10">
        <PocketCourseMap course={runtime} />
      </div>

      {runtime.completedAt ? (
        <div className="glass mt-14 flex flex-col items-center p-8 text-center">
          <Mascot size={96} mood="joy" float />
          <h2 className="mt-3 font-display text-2xl font-bold">Parcours terminé, bravo ! 🎉</h2>
          <a href={certificateHref(runtime.slug)} className="btn-success mt-5">
            <Award size={18} /> Voir mon certificat
          </a>
        </div>
      ) : (
        <div className="mt-12 text-center text-sm text-white/45">🏆 Termine toutes les étapes pour décrocher ton certificat</div>
      )}

      <AnimatePresence>
        {runtime.nextStepId && !ctaVisible && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="no-print fixed inset-x-4 bottom-[calc(var(--tabbar-h,0px)+0.75rem)] z-30 md:hidden"
          >
            <a href={learnHref(runtime.slug, runtime.nextStepId)} className="btn-primary w-full py-3.5 shadow-2xl">
              <Play size={18} /> {ctaLabel}
            </a>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
