"use client";

import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { v1 } from "@/lib/client/api";
import { play } from "@/lib/client/sound";
import { FAMILY_META, MASTERY_REWARDS, RARITY_META, type ConceptCard } from "@arena/domain/cards/catalog";
import type { PracticeReward } from "@arena/domain/schemas";
import { useApp } from "@/components/Providers";
import { RewardBurst } from "@/components/ui/RewardBurst";
import { ConceptCardView } from "@/components/cards/ConceptCard";

interface QuizQuestionView {
  kind: "definition" | "concept" | "tip";
  prompt: string;
  options: string[];
}

interface StartResponse {
  id: string;
  questions: QuizQuestionView[];
  reward: { xp: number; coins: number };
}

interface AnswerResponse {
  correct: boolean;
  correctChoice: number;
  done: boolean;
  passed: boolean;
  retryInSeconds: number | null;
  reward: PracticeReward | null;
}

const KIND_LABEL: Record<QuizQuestionView["kind"], string> = { definition: "Définition", concept: "Reconnaissance", tip: "Bon réflexe" };
const LETTERS = ["A", "B", "C", "D", "E", "F"];

/**
 * Maîtrise d'une carte : l'apprenant·e relit le concept, puis répond à 3 questions générées et corrigées côté serveur.
 * 3 bonnes réponses = carte maîtrisée (définitivement) ; une erreur = quiz échoué et courte pause avant de réessayer.
 */
export function CardQuiz({ card, onClose, onMastered, onNext, nextLabel }: { card: ConceptCard; onClose: () => void; onMastered: (cardId: string) => void; onNext?: () => void; nextLabel?: string }) {
  const { toast } = useApp();
  const [phase, setPhase] = useState<"study" | "quiz" | "result">("study");
  const [quiz, setQuiz] = useState<StartResponse | null>(null);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<AnswerResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [retryAt, setRetryAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const family = FAMILY_META[card.family];
  const waitSeconds = retryAt ? Math.max(0, Math.ceil((retryAt - now) / 1000)) : 0;

  useEffect(() => {
    if (!retryAt) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [retryAt]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (phase === "quiz" && quiz && picked === null && !busy) {
        const n = Number(e.key) - 1;
        const letter = LETTERS.indexOf(e.key.toUpperCase());
        const choice = n >= 0 && n < quiz.questions[index].options.length ? n : letter >= 0 && letter < quiz.questions[index].options.length ? letter : -1;
        if (choice >= 0) void answer(choice);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function start() {
    setBusy(true);
    try {
      const q = await v1<StartResponse>(`/cards/${card.id}/quiz`, { method: "POST" });
      setQuiz(q);
      setIndex(0);
      setPicked(null);
      setFeedback(null);
      setPhase("quiz");
      play("click");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function answer(choice: number) {
    if (!quiz || picked !== null || busy) return;
    setPicked(choice);
    setBusy(true);
    try {
      const r = await v1<AnswerResponse>(`/cards/quizzes/${quiz.id}/answer`, { method: "POST", json: { index, choice } });
      setFeedback(r);
      play(r.correct ? "correct" : "wrong");
      if (r.passed) onMastered(card.id);
      if (r.done && !r.passed && r.retryInSeconds) {
        setRetryAt(Date.now() + r.retryInSeconds * 1000);
        setNow(Date.now());
      }
      if (r.correct && !r.done) {
        setTimeout(() => {
          setIndex((i) => i + 1);
          setPicked(null);
          setFeedback(null);
        }, 650);
      } else {
        setTimeout(() => setPhase("result"), r.passed ? 500 : 1600);
      }
    } catch (e) {
      setPicked(null);
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  const question = quiz?.questions[index];
  const rewards = `${MASTERY_REWARDS[card.rarity].xp} XP · ${MASTERY_REWARDS[card.rarity].coins} 💎`;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      className="fixed inset-0 z-[80] grid place-items-center overflow-y-auto bg-ink-950/80 p-4 backdrop-blur-xl"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Maîtriser la carte ${card.name}`}
    >
      <motion.div initial={{ scale: 0.96, y: 12 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 380, damping: 30 }} onClick={(e) => e.stopPropagation()} className="glass-strong relative w-full max-w-4xl p-5 sm:p-7">
        <button type="button" onClick={onClose} className="btn-ghost absolute top-3 right-3 h-9 w-9 p-0" aria-label="Fermer">
          ✕
        </button>

        <AnimatePresence mode="wait">
          {phase === "study" && (
            <motion.div key="study" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center gap-6 md:flex-row md:items-start">
              <ConceptCardView card={card} size="lg" mastered={false} />
              <div className="flex-1 space-y-4">
                <div>
                  <p className="text-xs font-semibold tracking-widest text-violet-300 uppercase">
                    {family.icon} {family.label} · {RARITY_META[card.rarity].label}
                  </p>
                  <h2 className="mt-1 font-display text-3xl font-bold">{card.name}</h2>
                </div>
                <div className="rounded-2xl bg-white/5 p-4">
                  <p className="text-xs font-semibold tracking-wider text-white/50 uppercase">Le concept</p>
                  <p className="mt-1 leading-relaxed">{card.definition}</p>
                </div>
                <div className="rounded-2xl border border-amber-300/25 bg-amber-300/5 p-4">
                  <p className="text-xs font-semibold tracking-wider text-amber-200/80 uppercase">💡 Le bon réflexe</p>
                  <p className="mt-1 leading-relaxed">{card.tip}</p>
                </div>
                <p className="text-sm text-white/60">
                  Pour <strong>posséder vraiment</strong> cette carte, répondez sans erreur à <strong>3 questions</strong> sur ce concept. Récompense : <strong>{rewards}</strong>, et la carte devient jouable en duel.
                </p>
                <button type="button" onClick={start} disabled={busy || waitSeconds > 0} className="btn-primary w-full sm:w-auto sm:px-8">
                  {waitSeconds > 0 ? `Relisez la carte… (${waitSeconds} s)` : busy ? "Préparation…" : "Je suis prêt·e — lancer le quiz"}
                </button>
              </div>
            </motion.div>
          )}

          {phase === "quiz" && quiz && question && (
            <motion.div key={`q-${index}`} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.18 }} className="mx-auto max-w-2xl">
              <div className="flex items-center justify-between gap-3 pr-10">
                <span className="chip">
                  {card.emoji} {card.name}
                </span>
                <div className="flex gap-1.5" aria-label={`Question ${index + 1} sur ${quiz.questions.length}`}>
                  {quiz.questions.map((_, i) => (
                    <span key={i} className={clsx("h-2 w-8 rounded-full", i < index ? "bg-emerald-400" : i === index ? "bg-violet-400" : "bg-white/15")} />
                  ))}
                </div>
              </div>
              <p className="mt-5 text-xs font-semibold tracking-widest text-white/50 uppercase">
                Question {index + 1}/{quiz.questions.length} · {KIND_LABEL[question.kind]}
              </p>
              <h3 className="mt-1 text-lg leading-snug font-semibold">{question.prompt}</h3>
              <div className="mt-5 grid gap-2.5">
                {question.options.map((option, i) => {
                  const isPicked = picked === i;
                  const isCorrect = feedback && feedback.correctChoice === i;
                  const isWrong = feedback && isPicked && !feedback.correct;
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={picked !== null}
                      onClick={() => answer(i)}
                      className={clsx(
                        "flex items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm leading-snug transition-colors",
                        !feedback && !isPicked && "border-white/10 bg-white/5 hover:border-violet-400/60 hover:bg-violet-500/10",
                        !feedback && isPicked && "border-violet-400 bg-violet-500/15",
                        isCorrect && "border-emerald-400 bg-emerald-500/15",
                        isWrong && "border-rose-400 bg-rose-500/15",
                        feedback && !isCorrect && !isWrong && "border-white/5 opacity-50",
                      )}
                    >
                      <span className={clsx("grid h-6 w-6 shrink-0 place-items-center rounded-md text-xs font-bold", isCorrect ? "bg-emerald-400 text-emerald-950" : isWrong ? "bg-rose-400 text-rose-950" : "bg-white/10")}>{isCorrect ? "✓" : isWrong ? "✕" : LETTERS[i]}</span>
                      <span>{option}</span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-4 text-center text-xs text-white/40">Raccourcis : touches 1–4 ou A–D</p>
            </motion.div>
          )}

          {phase === "result" && feedback && (
            <motion.div key="result" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center gap-5 text-center">
              {feedback.passed ? (
                <>
                  <motion.div initial={{ rotateY: 180, scale: 0.8 }} animate={{ rotateY: 0, scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 18 }}>
                    <ConceptCardView card={card} size="md" mastered />
                  </motion.div>
                  <div>
                    <h2 className="font-display text-3xl font-bold">Carte maîtrisée ! 🎓</h2>
                    <p className="mt-1 text-white/65">« {card.name} » est désormais vraiment à vous : elle compte dans votre maîtrise et peut combattre en duel.</p>
                  </div>
                  {feedback.reward && <RewardBurst reward={feedback.reward} compact />}
                  <div className="flex flex-wrap justify-center gap-3">
                    {onNext && (
                      <button type="button" onClick={onNext} className="btn-primary px-6">
                        {nextLabel ?? "Carte suivante"} →
                      </button>
                    )}
                    <button type="button" onClick={onClose} className={onNext ? "btn-secondary px-6" : "btn-primary px-8"}>
                      Retour à l&apos;album
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="text-6xl">📖</div>
                  <div>
                    <h2 className="font-display text-2xl font-bold">Pas encore tout à fait…</h2>
                    <p className="mt-1 text-white/65">La maîtrise demande un sans-faute. Relisez le concept et retentez votre chance.</p>
                  </div>
                  <div className="w-full max-w-xl space-y-3 text-left">
                    <div className="rounded-2xl bg-white/5 p-4">
                      <p className="text-xs font-semibold tracking-wider text-white/50 uppercase">{card.name}</p>
                      <p className="mt-1 leading-relaxed">{card.definition}</p>
                    </div>
                    <div className="rounded-2xl border border-amber-300/25 bg-amber-300/5 p-4">
                      <p className="text-xs font-semibold tracking-wider text-amber-200/80 uppercase">💡 Le bon réflexe</p>
                      <p className="mt-1 leading-relaxed">{card.tip}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-center gap-3">
                    <button type="button" onClick={() => setPhase("study")} className="btn-primary px-6">
                      {waitSeconds > 0 ? `Réessayer dans ${waitSeconds} s` : "Réessayer"}
                    </button>
                    <button type="button" onClick={onClose} className="btn-secondary px-6">
                      Plus tard
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}
