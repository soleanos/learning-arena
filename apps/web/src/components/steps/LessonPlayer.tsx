"use client";

import clsx from "clsx";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { play } from "@/lib/client/sound";
import type { LessonContent, QuickCheck } from "@arena/domain/schemas";
import { Markdown } from "@/components/Markdown";
import { Mascot } from "@/components/Mascot";
import type { PlayerProps } from "@/components/steps/common";

const KIND_LABELS: Record<string, string> = {
  hook: "🎬 Accroche",
  concept: "💡 Concept",
  analogy: "🍳 Analogie",
  example: "🔍 Exemple",
  funfact: "🤯 Le saviez-tu ?",
  pitfall: "⚠️ Piège à éviter",
  recap: "🏁 Récap",
};

type Slide =
  | { kind: "intro" }
  | { kind: "section"; index: number }
  | { kind: "check"; check: QuickCheck; index: number }
  | { kind: "outro" };

export function LessonPlayer({ content, onComplete, completing }: PlayerProps<LessonContent>) {
  const slides = useMemo<Slide[]>(() => {
    const list: Slide[] = [{ kind: "intro" }];
    const checks = content.quickChecks;
    const insertAfter = checks.map((_, i) => Math.min(content.sections.length - 1, Math.floor(((i + 1) * content.sections.length) / (checks.length + 1)) ));
    content.sections.forEach((_, i) => {
      list.push({ kind: "section", index: i });
      insertAfter.forEach((pos, ci) => {
        if (pos === i) list.push({ kind: "check", check: checks[ci], index: ci });
      });
    });
    list.push({ kind: "outro" });
    return list;
  }, [content]);

  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const slide = slides[index];
  const blocked = slide.kind === "check" && answers[slide.index] === undefined;

  const go = useCallback(
    (delta: number) => {
      const next = index + delta;
      if (next < 0 || next >= slides.length || (delta > 0 && blocked)) return;
      play("flip");
      setDirection(delta);
      setIndex(next);
    },
    [index, slides.length, blocked],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "TEXTAREA" || (e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  function answer(checkIndex: number, option: number, correct: number) {
    if (answers[checkIndex] !== undefined) return;
    setAnswers((a) => ({ ...a, [checkIndex]: option }));
    play(option === correct ? "correct" : "wrong");
  }

  const correctChecks = content.quickChecks.filter((c, i) => answers[i] === c.correctIndex).length;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex gap-1.5" aria-label={`Slide ${index + 1} sur ${slides.length}`}>
        {slides.map((s, i) => (
          <button
            key={i}
            onClick={() => i < index && go(i - index)}
            className={clsx(
              "h-1.5 flex-1 rounded-full transition-all",
              i < index ? "bg-violet-400" : i === index ? "bg-gradient-to-r from-violet-400 to-fuchsia-400" : "bg-white/10",
              s.kind === "check" && i > index && "bg-amber-400/30",
            )}
            aria-label={`Aller à la slide ${i + 1}`}
          />
        ))}
      </div>

      <div className="relative min-h-[26rem]">
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={index}
            custom={direction}
            initial={{ opacity: 0, x: direction * 60 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -60 }}
            transition={{ duration: 0.25 }}
            className="glass-strong p-6 sm:p-10"
          >
            {slide.kind === "intro" && (
              <div className="flex flex-col items-center py-6 text-center">
                <Mascot size={120} float />
                <p className="mt-6 max-w-xl font-display text-2xl leading-snug font-bold sm:text-3xl">{content.intro}</p>
                <p className="mt-4 text-sm text-white/50">
                  {content.sections.length} slides · {content.quickChecks.length} questions éclair · utilise ← → pour naviguer
                </p>
              </div>
            )}

            {slide.kind === "section" && (
              <div>
                <div className="mb-4 flex items-center gap-3">
                  <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/10 text-3xl">{content.sections[slide.index].emoji}</span>
                  <div>
                    <p className="text-xs font-bold tracking-wider text-violet-300 uppercase">{KIND_LABELS[content.sections[slide.index].kind] ?? "✨"}</p>
                    <h2 className="font-display text-2xl font-bold">{content.sections[slide.index].title}</h2>
                  </div>
                </div>
                <Markdown className="text-[1.05rem]">{content.sections[slide.index].markdown}</Markdown>
              </div>
            )}

            {slide.kind === "check" && (
              <div>
                <p className="text-xs font-bold tracking-wider text-amber-300 uppercase">⚡ Question éclair</p>
                <h2 className="mt-2 font-display text-2xl font-bold">{slide.check.question}</h2>
                <div className="mt-6 grid gap-3">
                  {slide.check.options.map((opt, oi) => {
                    const chosen = answers[slide.index];
                    const revealed = chosen !== undefined;
                    const isCorrect = oi === slide.check.correctIndex;
                    return (
                      <button
                        key={oi}
                        onClick={() => answer(slide.index, oi, slide.check.correctIndex)}
                        disabled={revealed}
                        className={clsx(
                          "flex items-center gap-3 rounded-2xl border-2 px-4 py-3.5 text-left font-medium transition",
                          !revealed && "border-white/10 bg-white/5 hover:-translate-y-0.5 hover:border-violet-400/50",
                          revealed && isCorrect && "border-emerald-400 bg-emerald-500/15",
                          revealed && !isCorrect && chosen === oi && "animate-wiggle border-rose-400 bg-rose-500/15",
                          revealed && !isCorrect && chosen !== oi && "border-white/5 opacity-50",
                        )}
                      >
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/10 text-sm font-bold">{String.fromCharCode(65 + oi)}</span>
                        {opt}
                        {revealed && isCorrect && <Check className="ml-auto text-emerald-300" size={20} />}
                      </button>
                    );
                  })}
                </div>
                {answers[slide.index] !== undefined && (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={clsx("mt-5 rounded-2xl p-4", answers[slide.index] === slide.check.correctIndex ? "bg-emerald-500/10 text-emerald-100" : "bg-amber-500/10 text-amber-100")}>
                    <strong>{answers[slide.index] === slide.check.correctIndex ? "Bien vu ! 🎉 " : "Pas tout à fait 😉 "}</strong>
                    {slide.check.explanation}
                  </motion.div>
                )}
              </div>
            )}

            {slide.kind === "outro" && (
              <div>
                <div className="flex items-center gap-4">
                  <Mascot size={80} mood="joy" />
                  <div>
                    <p className="text-xs font-bold tracking-wider text-emerald-300 uppercase">Leçon terminée</p>
                    <h2 className="font-display text-2xl font-bold">Ce qu&apos;il faut retenir 🧠</h2>
                  </div>
                </div>
                <ul className="mt-6 space-y-3">
                  {content.keyTakeaways.map((k, i) => (
                    <motion.li key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.1 }} className="flex gap-3 rounded-2xl bg-white/5 p-4">
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-500 text-xs font-bold">✓</span>
                      <span>{k}</span>
                    </motion.li>
                  ))}
                </ul>
                {content.mnemonic && (
                  <div className="mt-5 rounded-2xl border border-fuchsia-400/30 bg-gradient-to-r from-violet-500/15 to-fuchsia-500/15 p-4">
                    <p className="text-xs font-bold tracking-wider text-fuchsia-200 uppercase">🪄 Astuce mémo</p>
                    <p className="mt-1 font-medium">{content.mnemonic}</p>
                  </div>
                )}
                {content.quickChecks.length > 0 && (
                  <p className="mt-5 text-sm text-white/55">
                    Questions éclair : {correctChecks}/{content.quickChecks.length} bonne(s) réponse(s) du premier coup.
                  </p>
                )}
                <button
                  className="btn-primary mt-6 w-full py-4 text-lg"
                  disabled={completing}
                  onClick={() => onComplete(content.quickChecks.length ? correctChecks : 1, content.quickChecks.length || 1)}
                >
                  <Sparkles size={20} /> {completing ? "Enregistrement…" : "Terminer la leçon"}
                </button>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-5 flex items-center justify-between">
        <button className="btn-secondary" onClick={() => go(-1)} disabled={index === 0}>
          <ArrowLeft size={18} /> Précédent
        </button>
        <span className="text-sm text-white/40">
          {index + 1} / {slides.length}
        </span>
        {slide.kind !== "outro" ? (
          <button className="btn-primary" onClick={() => go(1)} disabled={blocked}>
            {blocked ? "Réponds d'abord !" : "Suivant"} <ArrowRight size={18} />
          </button>
        ) : (
          <span className="w-28" />
        )}
      </div>
    </div>
  );
}
