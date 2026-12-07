import clsx from "clsx";
import { ArrowRight, BookOpen, CheckCircle2, Clock, Play, Search, Sparkles, WifiOff } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { LEVEL_LABELS, type Level } from "@arena/domain/schemas";
import { COLOR_STYLES } from "@arena/domain/theme";
import { Mascot } from "@/components/Mascot";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { InstallBanner } from "@pocket/components/InstallBanner";
import { fetchCourse } from "@pocket/lib/catalog";
import { usePocket } from "@pocket/lib/providers-bridge";
import { courseHref, learnHref } from "@pocket/lib/router";
import { buildCourseRuntimeView } from "@pocket/lib/storage";
import type { PocketCourseMeta, PocketRuntimeCourse } from "@pocket/lib/types";

function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m}` : `${h} h`;
}

function completedCountForCourse(slug: string, stepIds: string[]): number {
  const prefix = `${slug}:`;
  let count = 0;
  for (const id of stepIds) {
    if (id.startsWith(prefix)) count++;
  }
  return count;
}

const LEVEL_FILTERS: { id: "all" | Level; label: string }[] = [
  { id: "all", label: "Tous" },
  { id: "debutant", label: "Débutant" },
  { id: "intermediaire", label: "Intermédiaire" },
  { id: "avance", label: "Avancé" },
];

export function CatalogPage() {
  const { catalog, catalogError, state, pwa } = usePocket();
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<"all" | Level>("all");
  const [resumeCourse, setResumeCourse] = useState<PocketRuntimeCourse | null>(null);

  const completedStepIds = useMemo(() => Object.keys(state.steps), [state.steps]);

  // Repère le parcours en cours le plus récemment travaillé pour le bloc « Reprendre ».
  const recentActiveSlug = useMemo(() => {
    if (!catalog?.courses.length) return null;
    let best: { slug: string; ts: string } | null = null;
    for (const c of catalog.courses) {
      const done = completedCountForCourse(c.slug, completedStepIds);
      if (done === 0 || done >= c.readySteps || state.coursesCompleted[c.slug]) continue;
      const prefix = `${c.slug}:`;
      for (const [stepId, prog] of Object.entries(state.steps)) {
        if (!stepId.startsWith(prefix)) continue;
        if (!best || prog.completedAt > best.ts) {
          best = { slug: c.slug, ts: prog.completedAt };
        }
      }
    }
    return best?.slug ?? null;
  }, [catalog, completedStepIds, state.steps, state.coursesCompleted]);

  useEffect(() => {
    if (!recentActiveSlug) {
      setResumeCourse(null);
      return;
    }
    let cancelled = false;
    fetchCourse(recentActiveSlug)
      .then((detail) => {
        if (!cancelled) setResumeCourse(buildCourseRuntimeView(detail, state));
      })
      .catch(() => {
        if (!cancelled) setResumeCourse(null);
      });
    return () => {
      cancelled = true;
    };
  }, [recentActiveSlug, state]);

  const filtered = useMemo(() => {
    if (!catalog) return [];
    const q = query.trim().toLocaleLowerCase("fr-FR");
    return catalog.courses.filter((c) => {
      if (level !== "all" && c.level !== level) return false;
      if (!q) return true;
      return (
        c.title.toLocaleLowerCase("fr-FR").includes(q) ||
        c.tagline.toLocaleLowerCase("fr-FR").includes(q) ||
        c.topic.toLocaleLowerCase("fr-FR").includes(q) ||
        c.skills.some((s) => s.toLocaleLowerCase("fr-FR").includes(q))
      );
    });
  }, [catalog, query, level]);

  const resumeStep = useMemo(() => {
    if (!resumeCourse?.nextStepId) return null;
    for (const m of resumeCourse.modules) {
      const found = m.steps.find((s) => s.id === resumeCourse.nextStepId);
      if (found) return { moduleTitle: m.title, step: found };
    }
    return null;
  }, [resumeCourse]);

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 pt-5 pb-24 sm:px-6 sm:pt-8">
      {/* Héro : reprise directe si parcours commencé, sinon accueil */}
      {resumeCourse && resumeStep ? (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-strong relative overflow-hidden p-5 sm:p-7"
        >
          <div className={`pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-gradient-to-br ${COLOR_STYLES[resumeCourse.color].gradient} opacity-25 blur-3xl`} />
          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4 min-w-0 flex-1">
              <ProgressRing
                value={resumeCourse.progress.total ? resumeCourse.progress.completed / resumeCourse.progress.total : 0}
                size={74}
                stroke={6}
                color={COLOR_STYLES[resumeCourse.color].hex}
                color2={COLOR_STYLES[resumeCourse.color].hex2}
              >
                <span className="text-2xl">{resumeCourse.emoji}</span>
              </ProgressRing>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold tracking-wider text-emerald-300 uppercase">Reprendre où tu en étais</p>
                <h1 className="mt-0.5 truncate font-display text-xl font-bold sm:text-2xl">{resumeCourse.title}</h1>
                <p className="mt-1 truncate text-sm text-white/65">
                  Prochaine étape : <strong className="text-white">{resumeStep.step.title}</strong>
                </p>
                <p className="mt-1 text-xs text-white/45">
                  {resumeCourse.progress.completed}/{resumeCourse.progress.total} étapes terminées
                </p>
              </div>
            </div>
            <div className="flex gap-2.5 sm:shrink-0">
              <a href={learnHref(resumeCourse.slug, resumeStep.step.id)} className="btn-primary flex-1 sm:flex-none">
                <Play size={17} /> Continuer
              </a>
              <a href={courseHref(resumeCourse.slug)} className="btn-secondary">
                Carte
              </a>
            </div>
          </div>
        </motion.section>
      ) : (
        <section className="glass-strong relative overflow-hidden p-5 sm:p-8">
          <div className="relative flex flex-col items-center gap-4 text-center sm:flex-row sm:items-center sm:text-left">
            <Mascot size={92} float className="shrink-0" />
            <div className="min-w-0 flex-1">
              <span className="chip border-emerald-400/30 bg-emerald-500/10 text-emerald-200">
                {!pwa.online ? (
                  <>
                    <WifiOff size={12} /> Mode hors-ligne actif
                  </>
                ) : pwa.offlineReady ? (
                  <>
                    <CheckCircle2 size={12} /> Prêt hors-ligne · Parcours en mémoire
                  </>
                ) : (
                  <>
                    <Sparkles size={12} /> Parcours publiés · 100 % autonomes
                  </>
                )}
              </span>
              <h1 className="mt-2.5 font-display text-2xl leading-tight font-bold sm:text-3xl">
                Apprends partout, <span className="text-gradient">sans réseau</span>.
              </h1>
              <p className="mt-1.5 max-w-xl text-sm text-white/65 sm:text-base">
                Leçons illustrées, quiz, flashcards et mini-jeux prêts dans ta poche. Ta progression reste sauvegardée sur cet appareil.
              </p>
            </div>
          </div>
        </section>
      )}

      <InstallBanner />

      {/* Barre de recherche & filtres */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search size={17} className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-white/40" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher un parcours, un sujet, une compétence…"
              aria-label="Rechercher un parcours"
              className="input pl-11"
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1 sm:pb-0" role="group" aria-label="Filtrer par niveau">
            {LEVEL_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setLevel(f.id)}
                className={clsx(
                  "shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition",
                  level === f.id ? "on-accent bg-violet-500 text-white shadow" : "border border-white/10 bg-white/5 text-white/65 hover:text-white",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {catalogError && (
          <div className="glass p-6 text-center text-rose-200">
            <p className="font-semibold">⚠️ {catalogError}</p>
          </div>
        )}

        {!catalog && !catalogError && (
          <div className="grid gap-4 md:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="skeleton h-44 rounded-3xl" />
            ))}
          </div>
        )}

        {catalog && filtered.length === 0 && (
          <div className="glass flex flex-col items-center p-10 text-center">
            <Mascot size={92} mood="thinking" />
            <h2 className="mt-3 font-display text-xl font-bold">Aucun parcours trouvé</h2>
            <p className="mt-1 text-sm text-white/55">Essaie un autre mot-clé ou réinitialise le filtre de niveau.</p>
            {(query || level !== "all") && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setLevel("all");
                }}
                className="btn-secondary mt-4 text-sm"
              >
                Tout afficher
              </button>
            )}
          </div>
        )}

        {catalog && filtered.length > 0 && (
          <div className="grid gap-4 md:grid-cols-2">
            {filtered.map((course, idx) => (
              <CatalogCourseCard
                key={course.slug}
                course={course}
                completed={completedCountForCourse(course.slug, completedStepIds)}
                courseDone={Boolean(state.coursesCompleted[course.slug])}
                index={idx}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function CatalogCourseCard({
  course,
  completed,
  courseDone,
  index,
}: {
  course: PocketCourseMeta;
  completed: number;
  courseDone: boolean;
  index: number;
}) {
  const c = COLOR_STYLES[course.color];
  const ratio = course.readySteps > 0 ? Math.min(1, completed / course.readySteps) : 0;
  const b = course.stepBreakdown;
  const quizTotal = b.quiz + b.boss;

  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index * 0.04, 0.25) }}>
      <a
        href={courseHref(course.slug)}
        className="glass group relative flex h-full flex-col overflow-hidden p-5 transition hover:-translate-y-0.5 hover:border-white/20"
      >
        <div className={`pointer-events-none absolute -top-16 -right-16 h-40 w-40 rounded-full bg-gradient-to-br ${c.gradient} opacity-20 blur-2xl transition group-hover:opacity-35`} />
        <div className="relative flex items-start gap-3.5">
          <span className={`on-accent grid h-13 w-13 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${c.gradient} text-2xl shadow-lg`}>
            {course.emoji}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="line-clamp-2 font-display text-lg leading-snug font-bold">{course.title}</h2>
            <p className="mt-1 line-clamp-2 text-sm text-white/60">{course.tagline}</p>
          </div>
          <ProgressRing value={ratio} size={50} stroke={5} color={c.hex} color2={c.hex2}>
            <span className="text-[11px] font-bold tabular-nums">{Math.round(ratio * 100)}%</span>
          </ProgressRing>
        </div>

        <div className="relative mt-4 flex flex-wrap items-center gap-1.5 text-xs text-white/65">
          <span className={`chip ${c.border} ${c.soft} ${c.text}`}>{LEVEL_LABELS[course.level]}</span>
          <span className="chip border-white/10 bg-white/5">
            <Clock size={11} /> ≈ {formatDuration(course.estimatedMinutes)}
          </span>
          {b.lesson > 0 && (
            <span className="chip border-white/10 bg-white/5">
              <BookOpen size={11} /> {b.lesson} leçon{b.lesson > 1 ? "s" : ""}
            </span>
          )}
          {quizTotal > 0 && <span className="chip border-white/10 bg-white/5">🎯 {quizTotal} quiz</span>}
          {b.game + b.flashcards > 0 && <span className="chip border-white/10 bg-white/5">🎮 {b.game + b.flashcards} jeux</span>}
        </div>

        <div className="relative mt-4 flex items-center justify-between border-t border-white/5 pt-3 text-xs text-white/55">
          <span>
            {courseDone ? (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                <CheckCircle2 size={14} /> Terminé
              </span>
            ) : completed > 0 ? (
              `${completed}/${course.readySteps} étape${course.readySteps > 1 ? "s" : ""}`
            ) : (
              `${course.readySteps} étape${course.readySteps > 1 ? "s" : ""} prête${course.readySteps > 1 ? "s" : ""}`
            )}
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-white/80 group-hover:text-white">
            {completed > 0 && !courseDone ? "Continuer" : "Ouvrir"} <ArrowRight size={14} className="transition group-hover:translate-x-0.5" />
          </span>
        </div>
      </a>
    </motion.div>
  );
}
