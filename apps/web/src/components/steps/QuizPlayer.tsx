"use client";

import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, ChevronDown, Lightbulb, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { celebrate } from "@/lib/client/confetti";
import { play } from "@/lib/client/sound";
import { PASS_THRESHOLD } from "@arena/domain/gamification";
import type { QuizContent, QuizQuestion } from "@arena/domain/schemas";
import { Markdown } from "@/components/Markdown";
import { Mascot } from "@/components/Mascot";
import { ResultPanel, type PlayerProps } from "@/components/steps/common";

interface Answer {
  selected: number[];
  correct: boolean;
  hintUsed: boolean;
}

const KIND_HINT: Record<QuizQuestion["kind"], string> = {
  single: "Une seule bonne réponse",
  multiple: "Plusieurs bonnes réponses",
  truefalse: "Vrai ou faux ?",
};

function isCorrect(q: QuizQuestion, selected: number[]): boolean {
  const expected = q.options.flatMap((o, i) => (o.correct ? [i] : []));
  return expected.length === selected.length && expected.every((i) => selected.includes(i));
}

export function QuizPlayer({ content, onComplete, completing, boss = false }: PlayerProps<QuizContent> & { boss?: boolean }) {
  const [phase, setPhase] = useState<"intro" | "question" | "results">("intro");
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<number[]>([]);
  const [validated, setValidated] = useState(false);
  const [hintShown, setHintShown] = useState(false);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [combo, setCombo] = useState(0);
  const [hit, setHit] = useState(0);

  const total = content.questions.length;
  const q = content.questions[index];
  const points = answers.reduce((sum, a) => sum + (a.correct ? (a.hintUsed ? 1 : 2) : 0), 0);
  const correctCount = answers.filter((a) => a.correct).length;
  const passed = points / (total * 2) >= PASS_THRESHOLD[boss ? "boss" : "quiz"];

  const toggle = useCallback(
    (i: number) => {
      if (validated || !q) return;
      play("click");
      setSelected((s) => (q.kind === "multiple" ? (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]) : [i]));
    },
    [validated, q],
  );

  const validate = useCallback(() => {
    if (!q || selected.length === 0 || validated) return;
    const ok = isCorrect(q, selected);
    setValidated(true);
    setAnswers((a) => [...a, { selected, correct: ok, hintUsed: hintShown }]);
    if (ok) {
      play("correct");
      setCombo((c) => c + 1);
      setHit((h) => h + 1);
    } else {
      play("wrong");
      setCombo(0);
    }
  }, [q, selected, validated, hintShown]);

  const next = useCallback(() => {
    if (index + 1 >= total) {
      setPhase("results");
      const finalPoints = answers.reduce((sum, a) => sum + (a.correct ? (a.hintUsed ? 1 : 2) : 0), 0);
      if (finalPoints / (total * 2) >= PASS_THRESHOLD[boss ? "boss" : "quiz"]) {
        play("win");
        celebrate(boss ? "big" : "small");
      }
      return;
    }
    setIndex((i) => i + 1);
    setSelected([]);
    setValidated(false);
    setHintShown(false);
  }, [index, total, answers, boss]);

  useEffect(() => {
    if (phase !== "question") return;
    const onKey = (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= (q?.options.length ?? 0)) toggle(n - 1);
      if (e.key === "Enter") (validated ? next : validate)();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, q, toggle, validate, next, validated]);

  function restart() {
    setPhase("question");
    setIndex(0);
    setSelected([]);
    setValidated(false);
    setHintShown(false);
    setAnswers([]);
    setCombo(0);
    setHit(0);
  }

  if (phase === "intro") {
    return (
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className={clsx("glass-strong mx-auto max-w-2xl overflow-hidden p-8 text-center sm:p-12", boss && "border-rose-500/40")}>
        {boss ? (
          <motion.div animate={{ scale: [1, 1.08, 1], rotate: [0, -3, 3, 0] }} transition={{ repeat: Infinity, duration: 2.5 }} className="text-8xl">
            🐉
          </motion.div>
        ) : (
          <Mascot size={110} className="mx-auto" float />
        )}
        <p className={clsx("mt-4 text-xs font-bold tracking-widest uppercase", boss ? "text-rose-300" : "text-amber-300")}>{boss ? "Combat de boss" : "Quiz"}</p>
        <p className="mt-3 font-display text-2xl leading-snug font-bold">{content.intro}</p>
        <div className="mt-6 flex justify-center gap-3 text-sm text-white/60">
          <span className="chip border-white/10 bg-white/5">❓ {total} questions</span>
          <span className="chip border-white/10 bg-white/5">🎯 {Math.round(PASS_THRESHOLD[boss ? "boss" : "quiz"] * 100)} % pour valider</span>
          <span className="chip border-white/10 bg-white/5">⌨️ touches 1-{Math.max(...content.questions.map((x) => x.options.length))} + Entrée</span>
        </div>
        <button className={clsx("mt-8 px-10 py-4 text-lg", boss ? "btn bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow-[0_8px_30px_-6px_rgb(244_63_94/0.7)] hover:-translate-y-0.5" : "btn-primary")} onClick={() => setPhase("question")}>
          {boss ? "⚔️ Affronter le boss" : "🚀 C'est parti !"}
        </button>
      </motion.div>
    );
  }

  if (phase === "results") {
    return (
      <ResultPanel
        score={points}
        maxScore={total * 2}
        passed={passed}
        title={passed ? (boss ? "Boss vaincu ! 🏆" : points === total * 2 ? "Sans faute, légendaire ! 💎" : "Quiz réussi ! 🎉") : boss ? "Le boss a résisté… 🐉" : "Presque ! Encore un essai ?"}
        subtitle={`${correctCount}/${total} bonnes réponses${answers.some((a) => a.hintUsed) ? " (les indices comptent pour moitié)" : ""}${passed ? "" : ` — il faut ${Math.round(PASS_THRESHOLD[boss ? "boss" : "quiz"] * 100)} % pour valider.`}`}
        onValidate={() => onComplete(points, total * 2)}
        onRetry={restart}
        completing={completing}
      >
        <details className="group rounded-2xl border border-white/10 bg-white/[0.03]">
          <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-semibold">
            📋 Revoir mes réponses <ChevronDown size={18} className="transition group-open:rotate-180" />
          </summary>
          <div className="space-y-3 px-4 pb-4">
            {content.questions.map((question, qi) => {
              const a = answers[qi];
              return (
                <div key={question.id} className="rounded-xl bg-white/5 p-3 text-sm">
                  <p className="font-semibold">
                    {a?.correct ? "✅" : "❌"} {question.question}
                  </p>
                  <p className="mt-1 text-white/60">
                    Bonne réponse : {question.options.filter((o) => o.correct).map((o) => o.text).join(" · ")}
                  </p>
                  <p className="mt-1 text-white/50">{question.explanation}</p>
                </div>
              );
            })}
          </div>
        </details>
      </ResultPanel>
    );
  }

  const answeredCorrect = validated && isCorrect(q, selected);

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex items-center gap-4">
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/10">
          <motion.div className={clsx("h-full rounded-full bg-gradient-to-r", boss ? "from-rose-500 to-orange-400" : "from-amber-400 to-orange-500")} animate={{ width: `${((index + (validated ? 1 : 0)) / total) * 100}%` }} />
        </div>
        <span className="text-sm font-semibold text-white/60">
          {index + 1}/{total}
        </span>
        <AnimatePresence>
          {combo >= 2 && (
            <motion.span key={combo} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="chip border-orange-400/40 bg-orange-500/15 text-orange-200">
              🔥 Combo x{combo}
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {boss && (
        <div className="glass mb-5 flex items-center gap-4 p-4">
          <motion.span key={hit} animate={hit ? { x: [0, -10, 10, -6, 6, 0], filter: ["brightness(1)", "brightness(2)", "brightness(1)"] } : {}} transition={{ duration: 0.5 }} className="text-5xl">
            🐉
          </motion.span>
          <div className="flex-1">
            <div className="flex justify-between text-xs font-bold text-rose-200">
              <span>PV du boss</span>
              <span>
                {total - correctCount}/{total}
              </span>
            </div>
            <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-white/10">
              <motion.div className="h-full rounded-full bg-gradient-to-r from-rose-600 to-red-400" animate={{ width: `${((total - correctCount) / total) * 100}%` }} />
            </div>
          </div>
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div key={q.id} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} className="glass-strong p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="chip border-white/10 bg-white/5 text-white/70">{KIND_HINT[q.kind]}</span>
            <span className="chip border-white/10 bg-white/5 text-amber-200" title="Difficulté">
              {"★".repeat(q.difficulty)}
              <span className="text-white/20">{"★".repeat(3 - q.difficulty)}</span>
            </span>
          </div>
          <div className="mt-4 font-display text-xl leading-snug font-bold sm:text-2xl">
            <Markdown className="[&_p]:text-white">{q.question}</Markdown>
          </div>
          {q.code && <Markdown className="mt-4">{"```" + (q.codeLanguage ?? "") + "\n" + q.code + "\n```"}</Markdown>}

          <div className={clsx("mt-6 grid gap-3", q.kind === "truefalse" && "sm:grid-cols-2")}>
            {q.options.map((opt, i) => {
              const isSel = selected.includes(i);
              return (
                <motion.button
                  key={i}
                  whileTap={!validated ? { scale: 0.98 } : undefined}
                  onClick={() => toggle(i)}
                  disabled={validated}
                  className={clsx(
                    "group flex flex-col rounded-2xl border-2 px-4 py-3.5 text-left transition",
                    !validated && !isSel && "border-white/10 bg-white/5 hover:-translate-y-0.5 hover:border-white/25",
                    !validated && isSel && "border-violet-400 bg-violet-500/15 shadow-[0_0_0_4px_rgb(139_92_246/0.15)]",
                    validated && opt.correct && "border-emerald-400 bg-emerald-500/12",
                    validated && !opt.correct && isSel && "animate-wiggle border-rose-400 bg-rose-500/12",
                    validated && !opt.correct && !isSel && "border-white/5 bg-white/[0.02] opacity-60",
                  )}
                >
                  <span className="flex items-center gap-3">
                    <span
                      className={clsx(
                        "grid h-8 w-8 shrink-0 place-items-center text-sm font-bold",
                        q.kind === "multiple" ? "rounded-lg" : "rounded-full",
                        isSel && !validated ? "bg-violet-500 text-white" : "bg-white/10",
                        validated && opt.correct && "bg-emerald-500 text-white",
                        validated && !opt.correct && isSel && "bg-rose-500 text-white",
                      )}
                    >
                      {validated && opt.correct ? <Check size={16} /> : validated && isSel ? <X size={16} /> : q.kind === "truefalse" ? (i === 0 ? "👍" : "👎") : i + 1}
                    </span>
                    <span className="font-medium">{opt.text}</span>
                  </span>
                  {validated && (opt.correct || isSel) && (
                    <motion.span initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="mt-2 pl-11 text-sm text-white/65">
                      {opt.rationale}
                    </motion.span>
                  )}
                </motion.button>
              );
            })}
          </div>

          {!validated && hintShown && q.hint && (
            <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 text-sm text-amber-100">
              💡 {q.hint}
            </motion.p>
          )}

          {validated && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={clsx("mt-5 rounded-2xl p-4", answeredCorrect ? "bg-emerald-500/10" : "bg-rose-500/10")}>
              <p className={clsx("font-display text-lg font-bold", answeredCorrect ? "text-emerald-200" : "text-rose-200")}>
                {answeredCorrect ? ["Excellent ! 🎉", "Bien joué ! 💪", "Parfait ! ✨", "Tu gères ! 🚀"][index % 4] : "Raté, mais tu vas retenir celle-là ! 🧠"}
              </p>
              <Markdown className="mt-1 text-sm">{q.explanation}</Markdown>
            </motion.div>
          )}

          <div className="mt-6 flex items-center justify-between gap-3">
            {!validated && q.hint ? (
              <button className="btn-ghost text-sm" onClick={() => setHintShown(true)} disabled={hintShown}>
                <Lightbulb size={16} /> {hintShown ? "Indice utilisé (½ point)" : "Un indice ?"}
              </button>
            ) : (
              <span />
            )}
            {!validated ? (
              <button className="btn-primary" onClick={validate} disabled={selected.length === 0}>
                Valider
              </button>
            ) : (
              <button className="btn-primary" onClick={next}>
                {index + 1 >= total ? "Voir mon score" : "Question suivante"} <ArrowRight size={18} />
              </button>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
