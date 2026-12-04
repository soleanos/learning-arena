"use client";

import { Award, Clock, Play, Smartphone, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CourseMap } from "@/components/course/CourseMap";
import { PublicationPanel } from "@/components/course/PublicationPanel";
import { Mascot } from "@/components/Mascot";
import { useApp } from "@/components/Providers";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { api } from "@/lib/client/api";
import { LEVEL_LABELS, type CourseView } from "@arena/domain/schemas";
import { COLOR_STYLES } from "@arena/domain/theme";

function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m}` : `${h} h`;
}

export default function CoursePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useApp();
  const [course, setCourse] = useState<CourseView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ctaRef = useRef<HTMLDivElement>(null);
  const [ctaVisible, setCtaVisible] = useState(true);

  useEffect(() => {
    const el = ctaRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    // Le bouton flottant prend le relais dès que celui de l'en-tête sort de l'écran.
    const io = new IntersectionObserver(([entry]) => setCtaVisible(entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [course]);

  useEffect(() => {
    api<{ course: CourseView }>(`/api/courses/${id}`)
      .then((d) => setCourse(d.course))
      .catch((e: Error) => setError(e.message));
  }, [id]);

  async function remove() {
    if (!course || !window.confirm(`Supprimer définitivement le parcours « ${course.title} » ?`)) return;
    try {
      await api(`/api/courses/${course.id}`, { method: "DELETE" });
      toast("Parcours supprimé", "success");
      router.push("/courses");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  if (error) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-24 text-center">
        <Mascot size={110} mood="thinking" />
        <h1 className="mt-4 font-display text-2xl font-bold">Parcours introuvable</h1>
        <p className="mt-2 text-white/55">{error}</p>
        <Link href="/courses" className="btn-secondary mt-6">
          Retour à mes parcours
        </Link>
      </div>
    );
  }

  if (!course) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-10">
        <div className="skeleton h-56 rounded-3xl" />
        <div className="skeleton h-20 rounded-3xl" />
        <div className="mx-auto skeleton h-20 w-20 rounded-full" />
      </div>
    );
  }

  const c = COLOR_STYLES[course.color];
  const ratio = course.progress.total ? course.progress.completed / course.progress.total : 0;
  const ctaLabel = course.progress.completed === 0 ? "Commencer l'aventure" : "Continuer";

  return (
    <div className="mx-auto max-w-4xl px-4 pt-6 pb-24 sm:px-6 sm:pt-8">
      <div className="relative overflow-hidden rounded-[2rem] border border-white/10 p-5 sm:p-8">
        <div className={`absolute inset-0 bg-gradient-to-br ${c.gradient} opacity-25`} />
        <div className={`absolute -top-24 -right-24 h-72 w-72 rounded-full bg-gradient-to-br ${c.gradient} opacity-40 blur-3xl`} />
        <div className="relative grid grid-cols-[1fr_auto] items-center gap-4 sm:flex sm:flex-row sm:gap-6">
          <span className="text-6xl drop-shadow-2xl sm:text-7xl">{course.emoji}</span>
          <div className="col-span-2 row-start-2 min-w-0 flex-1">
            <div className="flex flex-wrap gap-2">
              <span className="chip border-white/20 bg-white/10 text-white">{LEVEL_LABELS[course.level]}</span>
              <span className="chip border-white/20 bg-white/10 text-white">
                <Clock size={12} /> ≈ {formatDuration(course.estimatedMinutes)}
              </span>
              {course.brief.isTechnical && <span className="chip border-white/20 bg-white/10 text-white">💻 {course.brief.codeLanguage ?? "code"}</span>}
              {course.brief.isTechnical && course.brief.codeExercises !== "editor" && (
                <span
                  className="chip border-white/20 bg-white/10 text-white"
                  title={course.brief.codeExercises === "none" ? "Aucun exercice dans l'éditeur de code : tout se fait au doigt" : "Un seul exercice dans l'éditeur de code, davantage de quiz et de jeux"}
                >
                  <Smartphone size={12} /> {course.brief.codeExercises === "none" ? "100 % téléphone" : "Format mobile"}
                </span>
              )}
            </div>
            <h1 className="mt-3 font-display text-[1.75rem] leading-tight font-bold text-balance sm:text-4xl">{course.title}</h1>
            <p className="mt-1 text-base text-white/75 sm:text-lg">{course.tagline}</p>
          </div>
          <ProgressRing value={ratio} size={84} stroke={7} color={c.hex} color2={c.hex2}>
            <span className="text-center">
              <span className="block font-display text-xl font-bold">{Math.round(ratio * 100)}%</span>
              <span className="text-[10px] text-white/60">
                {course.progress.completed}/{course.progress.total}
              </span>
            </span>
          </ProgressRing>
        </div>
        {course.description && <p className="relative mt-5 text-white/70">{course.description}</p>}
        {course.skills.length > 0 && (
          <div className="relative mt-4 flex flex-wrap gap-2">
            {course.skills.map((s) => (
              <span key={s} className="rounded-full bg-black/25 px-3 py-1 text-xs text-white/85">
                ✓ {s}
              </span>
            ))}
          </div>
        )}
        <div ref={ctaRef} className="relative mt-6 flex flex-wrap items-center gap-3">
          {course.nextStepId && (
            <Link href={`/learn/${course.nextStepId}`} className="btn-primary flex-1 sm:flex-none">
              <Play size={18} /> {ctaLabel}
            </Link>
          )}
          {course.completedAt && (
            <Link href={`/courses/${course.id}/certificate`} className="btn-success flex-1 sm:flex-none">
              <Award size={18} /> Mon certificat
            </Link>
          )}
          <button onClick={remove} className="btn-ghost ml-auto h-11 w-11 p-0 text-sm text-white/50 hover:text-rose-300" aria-label="Supprimer le parcours" title="Supprimer le parcours">
            <Trash2 size={16} />
          </button>
        </div>
        <div className="relative">
          <PublicationPanel courseId={course.id} />
        </div>
      </div>

      <div className="mt-12">
        <CourseMap course={course} />
      </div>

      {course.completedAt ? (
        <div className="glass mt-16 flex flex-col items-center p-8 text-center">
          <Mascot size={100} mood="joy" float />
          <h2 className="mt-3 font-display text-2xl font-bold">Parcours terminé, bravo ! 🎉</h2>
          <Link href={`/courses/${course.id}/certificate`} className="btn-success mt-5">
            <Award size={18} /> Voir mon certificat
          </Link>
        </div>
      ) : (
        <div className="mt-16 text-center text-sm text-white/40">🏆 Termine toutes les étapes pour décrocher ton certificat</div>
      )}

      <AnimatePresence>
        {course.nextStepId && !ctaVisible && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="no-print fixed inset-x-4 bottom-[calc(var(--tabbar-h,0px)+0.75rem)] z-30 md:hidden"
          >
            <Link href={`/learn/${course.nextStepId}`} className="btn-primary w-full py-3.5">
              <Play size={18} /> {ctaLabel}
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
