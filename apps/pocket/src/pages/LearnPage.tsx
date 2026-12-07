import { AnimatePresence, motion } from "motion/react";
import { Lock, Volume2, VolumeX, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  CodeContent,
  FlashcardsContent,
  GameContent,
  LessonContent,
  QuizContent,
  RewardView,
} from "@arena/domain/schemas";
import { COLOR_STYLES, STEP_META, stepEmoji, stepLabel } from "@arena/domain/theme";
import { Mascot } from "@/components/Mascot";
import { FlashcardsPlayer } from "@/components/steps/FlashcardsPlayer";
import { GamePlayer } from "@/components/steps/games/GamePlayer";
import { LessonPlayer } from "@/components/steps/LessonPlayer";
import { QuizPlayer } from "@/components/steps/QuizPlayer";
import { CodeStudyPlayer } from "@pocket/components/CodeStudyPlayer";
import { PocketRewardModal } from "@pocket/components/PocketRewardModal";
import { fetchCourse } from "@pocket/lib/catalog";
import { usePocket } from "@pocket/lib/providers-bridge";
import { courseHref } from "@pocket/lib/router";
import { buildCourseRuntimeView } from "@pocket/lib/storage";
import type { PocketCourseDetail } from "@pocket/lib/types";

export function LearnPage({ slug, stepId }: { slug: string; stepId: string }) {
  const { state, completeStep, muted, toggleMuted, toast } = usePocket();
  const [course, setCourse] = useState<PocketCourseDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [reward, setReward] = useState<RewardView | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    setReward(null);
    setRound(0);
    setError(null);
    fetchCourse(slug)
      .then(setCourse)
      .catch((e: Error) => setError(e.message));
  }, [slug, stepId]);

  const runtime = useMemo(() => (course ? buildCourseRuntimeView(course, state) : null), [course, state]);

  const located = useMemo(() => {
    if (!runtime) return null;
    for (const m of runtime.modules) {
      const s = m.steps.find((x) => x.id === stepId);
      if (s) return { module: m, step: s };
    }
    return null;
  }, [runtime, stepId]);

  const handleComplete = useCallback(
    async (score: number, maxScore: number) => {
      if (!course || !located) return;
      setCompleting(true);
      try {
        const res = completeStep(course, located.step, score, maxScore);
        if (!res.passed) {
          toast("Pas encore validé : retente ta chance, tu y es presque !", "info");
        } else {
          setReward(res);
        }
      } finally {
        setCompleting(false);
      }
    },
    [course, located, completeStep, toast],
  );

  if (error) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-20 text-center">
        <Mascot size={104} mood="thinking" />
        <h1 className="mt-4 font-display text-2xl font-bold">Étape introuvable</h1>
        <p className="mt-2 text-sm text-white/60">{error}</p>
        <a href={courseHref(slug)} className="btn-secondary mt-6">
          Retour au parcours
        </a>
      </div>
    );
  }

  if (!runtime) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-12">
        <div className="skeleton h-10 w-2/3" />
        <div className="skeleton h-72 rounded-3xl" />
      </div>
    );
  }

  if (!located) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-20 text-center">
        <Mascot size={104} mood="thinking" />
        <h1 className="mt-4 font-display text-2xl font-bold">Cette étape n&apos;existe plus</h1>
        <p className="mt-2 text-sm text-white/60">Le parcours a peut-être été mis à jour depuis ton dernier passage.</p>
        <a href={courseHref(runtime.slug)} className="btn-primary mt-6">
          Revenir à la carte
        </a>
      </div>
    );
  }

  const { module, step } = located;
  const colors = COLOR_STYLES[runtime.color];
  const progress = runtime.progress.total
    ? ((step.position + (step.status === "completed" ? 1 : 0)) / runtime.progress.total) * 100
    : 0;

  if (step.status === "locked") {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-20 text-center">
        <span className="grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-white/5">
          <Lock size={28} className="text-white/60" />
        </span>
        <h1 className="mt-4 font-display text-2xl font-bold">Étape verrouillée</h1>
        <p className="mt-2 text-sm text-white/60">
          Termine d&apos;abord les étapes précédentes — ou active « Accès libre » sur la carte du parcours.
        </p>
        <a href={courseHref(runtime.slug)} className="btn-primary mt-6">
          Retour au parcours
        </a>
      </div>
    );
  }

  return (
    <div className="min-h-dvh pb-20">
      <header className="no-print sticky top-0 z-40 border-b border-white/5 bg-ink-950/75 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-2.5 px-3 sm:h-16 sm:gap-4 sm:px-4">
          <a href={courseHref(runtime.slug)} className="btn-ghost h-11 w-11 shrink-0 rounded-xl p-0" aria-label="Quitter l'étape">
            <X size={22} />
          </a>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs text-white/55">
              <span className="hidden truncate sm:inline">
                {runtime.emoji} {runtime.title}
              </span>
              <span className="hidden sm:inline">·</span>
              <span className="truncate">
                {module.emoji} {module.title}
              </span>
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/10">
              <motion.div
                className={`h-full rounded-full bg-gradient-to-r ${colors.gradient}`}
                initial={{ width: 0 }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.6 }}
              />
            </div>
          </div>
          <span className="shrink-0 text-xs font-semibold text-white/65 tabular-nums sm:text-sm">
            {step.position + 1}/{runtime.progress.total}
          </span>
          <button
            type="button"
            onClick={toggleMuted}
            className="btn-ghost h-11 w-11 shrink-0 rounded-xl p-0"
            aria-label={muted ? "Activer les sons" : "Couper les sons"}
          >
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-4 pt-5 sm:pt-8">
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mb-5 text-center sm:mb-7">
          <span className={`chip ${STEP_META[step.type].chip}`}>
            {stepEmoji(step.type, step.gameKind)} {stepLabel(step.type, step.gameKind)}
            {step.status === "completed" && " · ✓ terminé"}
          </span>
          <h1 className="mt-3 font-display text-2xl leading-tight font-bold text-balance sm:text-4xl">{step.title}</h1>
        </motion.div>

        <div key={`${stepId}-${round}`}>
          {step.type === "lesson" && (
            <div className="pocket-lesson-scope">
              <LessonPlayer content={step.content as LessonContent} onComplete={handleComplete} completing={completing} />
            </div>
          )}
          {(step.type === "quiz" || step.type === "boss") && (
            <QuizPlayer content={step.content as QuizContent} onComplete={handleComplete} completing={completing} boss={step.type === "boss"} />
          )}
          {step.type === "flashcards" && (
            <FlashcardsPlayer content={step.content as FlashcardsContent} onComplete={handleComplete} completing={completing} />
          )}
          {step.type === "game" && (
            <GamePlayer content={step.content as GameContent} onComplete={handleComplete} completing={completing} />
          )}
          {step.type === "code" && (
            <CodeStudyPlayer content={step.content as CodeContent} onComplete={handleComplete} completing={completing} />
          )}
        </div>
      </div>

      <AnimatePresence>
        {reward && (
          <PocketRewardModal
            reward={reward}
            courseSlug={runtime.slug}
            onReplay={() => {
              setReward(null);
              setRound((r) => r + 1);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
