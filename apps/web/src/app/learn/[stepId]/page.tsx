"use client";

import { AnimatePresence, motion } from "motion/react";
import clsx from "clsx";
import { Monitor, MoreHorizontal, RefreshCw, Smartphone, X, Zap } from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Mascot } from "@/components/Mascot";
import { useApp } from "@/components/Providers";
import { useCompanion } from "@/components/companions/useCompanion";
import { RewardModal } from "@/components/RewardModal";
import { FlashcardsPlayer } from "@/components/steps/FlashcardsPlayer";
import { GamePlayer } from "@/components/steps/games/GamePlayer";
import { LessonPlayer } from "@/components/steps/LessonPlayer";
import { QuizPlayer } from "@/components/steps/QuizPlayer";
import { TutorPanel } from "@/components/TutorPanel";
import { api } from "@/lib/client/api";
import { useHandheld } from "@/lib/client/device";
import { appPath } from "@/lib/paths";
import type { CodeContent, FlashcardsContent, GameContent, LessonContent, QuizContent, RewardView, StepView } from "@arena/domain/schemas";
import { COLOR_STYLES, STEP_META, stepEmoji, stepLabel } from "@arena/domain/theme";

const CodeLab = dynamic(() => import("@/components/steps/code/CodeLab").then((m) => m.CodeLab), {
  loading: () => <div className="skeleton h-96" aria-label="Chargement de l'éditeur de code" />,
});

const LOADING_LINES = [
  "{name} taille ses crayons ✏️",
  "Préparation d'analogies irrésistibles 🍩",
  "Vérification de chaque fait, deux fois 🔍",
  "Ajout d'une pincée d'humour 🧂",
  "Mise en forme façon magazine 📰",
  "Presque prêt, promis ! ⏳",
];

function StepLoading({ type }: { type: string }) {
  const [i, setI] = useState(0);
  const { name } = useCompanion();
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % LOADING_LINES.length), 2200);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center py-16 text-center">
      <Mascot size={130} mood="thinking" float />
      <h2 className="mt-6 font-display text-2xl font-bold">{name} prépare ton étape « {type} » sur-mesure…</h2>
      <AnimatePresence mode="wait">
        <motion.p key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="mt-3 text-white/60">
          {LOADING_LINES[i].replace("{name}", name)}
        </motion.p>
      </AnimatePresence>
      <div className="mt-10 w-full space-y-3">
        <div className="skeleton h-8 w-2/3" />
        <div className="skeleton h-4 w-full" />
        <div className="skeleton h-4 w-5/6" />
        <div className="skeleton h-40 w-full rounded-3xl" />
      </div>
    </div>
  );
}

/** Sur téléphone, un exercice de code se propose sans s'imposer : on peut le reprendre sur ordinateur, la progression suit. */
function CodeOnPhoneNotice({ courseId, quizHref, onContinue }: { courseId: string; quizHref: string | null; onContinue: () => void }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} className="glass-strong mx-auto max-w-lg p-6 text-center sm:p-8">
      <span className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-white/[0.06]">
        <Monitor size={30} className="text-white/80" aria-hidden />
      </span>
      <h2 className="mt-4 font-display text-xl font-bold">Cet exercice se fait mieux sur ordinateur</h2>
      <p className="mt-2 text-sm text-white/65">
        Il se déroule dans un éditeur de code, plus confortable avec un clavier et un grand écran. Ta progression est enregistrée : reprends ce parcours sur ordinateur quand tu veux.
      </p>
      <div className="mt-6 flex flex-col gap-2.5">
        {quizHref && (
          <Link href={quizHref} className="btn-primary w-full">
            <Zap size={17} /> Un quiz en attendant
          </Link>
        )}
        <Link href={`/courses/${courseId}`} className={quizHref ? "btn-secondary w-full" : "btn-primary w-full"}>
          Revenir au parcours
        </Link>
        <button type="button" className="btn-ghost w-full text-sm" onClick={onContinue}>
          <Smartphone size={16} /> Essayer quand même ici
        </button>
      </div>
    </motion.div>
  );
}

export default function LearnPage() {
  const { stepId } = useParams<{ stepId: string }>();
  const { config, setUser, toast } = useApp();
  const { name: companionName } = useCompanion();
  const [view, setView] = useState<StepView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [completing, setCompleting] = useState(false);
  const [reward, setReward] = useState<RewardView | null>(null);
  const [round, setRound] = useState(0);
  const [menu, setMenu] = useState(false);
  const [editorExpanded, setEditorExpanded] = useState(false);
  const [tutorOpen, setTutorOpen] = useState(false);
  const [codeOnPhone, setCodeOnPhone] = useState(false);
  const handheld = useHandheld();
  const prefetched = useRef<string | null>(null);

  useEffect(() => {
    setEditorExpanded(false);
  }, [stepId, round, loading]);

  useEffect(() => setCodeOnPhone(false), [stepId]);

  useEffect(() => {
    if (!editorExpanded) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previousOverflow; };
  }, [editorExpanded]);

  const load = useCallback(
    async (regenerate = false) => {
      setLoading(true);
      setError(null);
      setReward(null);
      try {
        const data = await api<StepView>(regenerate ? `/api/steps/${stepId}/regenerate` : `/api/steps/${stepId}`, { method: regenerate ? "POST" : "GET" });
        if (regenerate && data.step.type === "code" && data.content) {
          localStorage.removeItem(`arena-code-${stepId}`);
          localStorage.removeItem(`arena-code-${stepId}-solution-used`);
        }
        setView(data);
        if (regenerate) setRound((r) => r + 1);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [stepId],
  );

  useEffect(() => {
    setView(null);
    void load();
  }, [load]);

  useEffect(() => {
    if (!view?.content || !view.nextStepId || !config?.features.prefetch || prefetched.current === view.nextStepId) return;
    prefetched.current = view.nextStepId;
    void fetch(appPath(`/api/steps/${view.nextStepId}?prefetch=1`)).catch(() => undefined);
  }, [view, config]);

  const complete = useCallback(
    async (score: number, maxScore: number) => {
      setCompleting(true);
      try {
        const data = await api<RewardView>(`/api/steps/${stepId}/complete`, { method: "POST", json: { score, maxScore } });
        setUser(data.user);
        if (!data.passed) {
          toast("Pas encore validé : retente ta chance, tu y es presque !", "info");
        } else {
          setReward(data);
          setView((v) => (v ? { ...v, step: { ...v.step, status: "completed" } } : v));
        }
      } catch (e) {
        toast((e as Error).message, "error");
      } finally {
        setCompleting(false);
      }
    },
    [stepId, setUser, toast],
  );

  const step = view?.step;
  const colors = view ? COLOR_STYLES[view.course.color] : COLOR_STYLES.violet;
  const progress = view ? ((view.step.position + (view.step.status === "completed" ? 1 : 0)) / view.totalSteps) * 100 : 0;

  return (
    <div
      className={clsx(editorExpanded ? "fixed inset-0 z-50 overflow-y-auto bg-ink-950" : "min-h-dvh pb-28")}
      onKeyDown={(event) => {
        if (editorExpanded && event.key === "Escape" && !event.defaultPrevented && !(event.target instanceof Element && event.target.closest('[role="dialog"]'))) {
          setEditorExpanded(false);
        }
      }}
    >
      <header className={clsx("no-print sticky top-0 z-40 border-b border-white/5 bg-ink-950/70 pt-[env(safe-area-inset-top)] backdrop-blur-xl", editorExpanded && "hidden")}>
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-2 sm:h-16 sm:gap-4 sm:px-4">
          <Link href={view ? `/courses/${view.course.id}` : "/courses"} className="btn-ghost h-11 w-11 shrink-0 rounded-xl p-0" aria-label="Quitter l'étape">
            <X size={22} />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs text-white/50">
              {view && (
                <>
                  <span className="hidden truncate sm:inline">
                    {view.course.emoji} {view.course.title}
                  </span>
                  <span className="hidden sm:inline">·</span>
                  <span className="truncate">
                    {view.module.emoji} {view.module.title}
                  </span>
                </>
              )}
            </div>
            <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/10">
              <motion.div className={`h-full rounded-full bg-gradient-to-r ${colors.gradient}`} initial={{ width: 0 }} animate={{ width: `${progress}%` }} transition={{ duration: 0.8 }} />
            </div>
          </div>
          {view && (
            <span className="shrink-0 text-xs font-semibold text-white/60 tabular-nums sm:text-sm">
              {view.step.position + 1}/{view.totalSteps}
            </span>
          )}
          {config?.features.tutor !== false && (
            <button
              type="button"
              className={clsx("grid h-11 w-11 shrink-0 place-items-center rounded-xl transition sm:hidden", tutorOpen ? "bg-violet-500/20" : "active:bg-white/5")}
              onClick={() => setTutorOpen((o) => !o)}
              aria-label={`Demander de l'aide à ${companionName}`}
              aria-expanded={tutorOpen}
            >
              <Mascot size={30} />
            </button>
          )}
          <div className="relative">
            <button className="btn-ghost h-11 w-11 rounded-xl p-0" onClick={() => setMenu((m) => !m)} aria-label="Options de l'étape" aria-expanded={menu}>
              <MoreHorizontal size={20} />
            </button>
            <AnimatePresence>
              {menu && (
                <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="glass-strong absolute right-0 mt-2 w-64 rounded-2xl p-2">
                  <button
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-white/5"
                    onClick={() => {
                      setMenu(false);
                      if (window.confirm("Régénérer entièrement cette étape avec un nouveau contenu ?")) void load(true);
                    }}
                  >
                    <RefreshCw size={16} /> Régénérer cette étape
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </header>

      <div className={clsx(
        editorExpanded ? "flex min-h-dvh flex-col p-3 pb-20 lg:h-dvh lg:min-h-0 sm:p-4 sm:pb-20" : `mx-auto px-4 pt-5 sm:pt-8 ${step?.type === "code" ? "max-w-[1500px]" : "max-w-5xl"}`,
        editorExpanded && tutorOpen && "xl:mr-[clamp(436px,calc(32vw+1rem),576px)]",
      )}>
        {step && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className={editorExpanded ? "hidden" : "mb-5 text-center sm:mb-8"}>
            <span className={`chip ${STEP_META[step.type].chip}`}>
              {stepEmoji(step.type, step.gameKind)} {stepLabel(step.type, step.gameKind)}
              {step.status === "completed" && " · ✓ terminé"}
            </span>
            <h1 className="mt-3 font-display text-2xl leading-tight font-bold text-balance sm:text-4xl">{step.title}</h1>
          </motion.div>
        )}

        {loading && <StepLoading type={step ? stepLabel(step.type, step.gameKind) : "…"} />}

        {!loading && error && (
          <div className="mx-auto flex max-w-lg flex-col items-center py-16 text-center">
            <Mascot size={110} mood="thinking" />
            <h2 className="mt-4 font-display text-2xl font-bold">Oups !</h2>
            <p className="mt-2 text-white/60">{error}</p>
            <div className="mt-6 flex gap-3">
              <button className="btn-primary" onClick={() => load()}>
                <RefreshCw size={16} /> Réessayer
              </button>
              <Link href="/courses" className="btn-secondary">
                Mes parcours
              </Link>
            </div>
          </div>
        )}

        {!loading && view && !view.content && !error && (
          <div className="mx-auto flex max-w-lg flex-col items-center py-16 text-center">
            <Mascot size={110} mood="thinking" />
            <h2 className="mt-4 font-display text-2xl font-bold">La génération a trébuché 😵</h2>
            <p className="mt-2 text-sm text-white/55">{view.contentError ?? "Le contenu n'a pas pu être généré."}</p>
            <button className="btn-primary mt-6" onClick={() => load(true)}>
              <RefreshCw size={16} /> Relancer la génération
            </button>
          </div>
        )}

        {!loading && view?.content != null && (
          <div key={`${stepId}-${round}`} className={editorExpanded ? "flex min-h-0 flex-1 flex-col" : undefined}>
            {(view.step.type === "lesson") && <LessonPlayer content={view.content as LessonContent} onComplete={complete} completing={completing} />}
            {(view.step.type === "quiz" || view.step.type === "boss") && (
              <QuizPlayer content={view.content as QuizContent} onComplete={complete} completing={completing} boss={view.step.type === "boss"} />
            )}
            {view.step.type === "code" && handheld && !codeOnPhone && !editorExpanded && <CodeOnPhoneNotice courseId={view.course.id} quizHref={config?.features.arena ? "/arena" : config?.features.cards ? "/cards" : null} onContinue={() => setCodeOnPhone(true)} />}
            {view.step.type === "code" && (!handheld || codeOnPhone || editorExpanded) && <CodeLab content={view.content as CodeContent} onComplete={complete} completing={completing} stepId={stepId} expanded={editorExpanded} onToggleExpanded={() => setEditorExpanded((expanded) => !expanded)} />}
            {view.step.type === "game" && <GamePlayer content={view.content as GameContent} onComplete={complete} completing={completing} />}
            {view.step.type === "flashcards" && <FlashcardsPlayer content={view.content as FlashcardsContent} onComplete={complete} completing={completing} />}
          </div>
        )}
      </div>

      <TutorPanel stepId={stepId} docked={editorExpanded} open={tutorOpen} onOpenChange={setTutorOpen} headerTrigger />

      <AnimatePresence>
        {reward && view && (
          <RewardModal
            reward={reward}
            courseId={view.course.id}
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
