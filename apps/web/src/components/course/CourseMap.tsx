"use client";

import clsx from "clsx";
import { Check, Lock, Monitor, Star } from "lucide-react";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import type { CSSProperties } from "react";
import type { CourseView, StepSummary } from "@arena/domain/schemas";
import { COLOR_STYLES, stepEmoji, stepLabel } from "@arena/domain/theme";
import { useHandheld } from "@/lib/client/device";
import { Mascot } from "@/components/Mascot";

const OFFSETS = [0, 70, 105, 70, 0, -70, -105, -70];

function stars(step: StepSummary): number {
  if (step.status !== "completed" || !step.maxScore) return 0;
  const ratio = (step.score ?? 0) / step.maxScore;
  return ratio >= 1 ? 3 : ratio >= 0.75 ? 2 : 1;
}

export function CourseMap({ course }: { course: CourseView }) {
  const router = useRouter();
  const handheld = useHandheld();
  const c = COLOR_STYLES[course.color];
  let globalIndex = 0;

  return (
    <div className="space-y-12 sm:space-y-14">
      {course.modules.map((module) => {
        const done = module.steps.filter((s) => s.status === "completed").length;
        return (
          <section key={module.id}>
            <div className={`relative overflow-hidden rounded-3xl border ${c.border} bg-gradient-to-r ${c.gradient} p-[1px]`}>
              <div className="flex items-center gap-3 rounded-[calc(1.5rem-1px)] bg-ink-900/90 px-4 py-4 sm:gap-4 sm:px-5">
                <span className="text-3xl sm:text-4xl">{module.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className={`text-xs font-bold tracking-wider uppercase ${c.text}`}>Module {module.position + 1}</p>
                  <h2 className="font-display text-lg leading-snug font-bold sm:text-xl">{module.title}</h2>
                  {module.description && <p className="mt-0.5 line-clamp-2 text-sm text-white/55">{module.description}</p>}
                </div>
                <span className="shrink-0 text-sm font-semibold text-white/60 tabular-nums">
                  {done}/{module.steps.length}
                </span>
              </div>
            </div>

            <div className="mt-8 flex flex-col items-center gap-7">
              {module.steps.map((step) => {
                const offset = OFFSETS[globalIndex++ % OFFSETS.length];
                const isBoss = step.type === "boss";
                const locked = step.status === "locked";
                const available = step.status === "available";
                const nbStars = stars(step);
                return (
                  <div key={step.id} className="translate-x-[calc(var(--x)*0.5px)] sm:translate-x-[calc(var(--x)*1px)]" style={{ "--x": offset } as CSSProperties}>
                  <motion.div
                    initial={{ opacity: 0, scale: 0.8 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true, margin: "-40px" }}
                    className="relative flex flex-col items-center"
                  >
                    {available && (
                      <motion.span
                        animate={{ y: [0, -6, 0] }}
                        transition={{ repeat: Infinity, duration: 1.6 }}
                        className="absolute -top-11 z-10 rounded-xl border border-white/20 bg-white px-3 py-1 text-xs font-bold whitespace-nowrap text-ink-900 shadow-xl"
                      >
                        {step.position === 0 ? "C'est parti !" : "À toi de jouer !"}
                        <span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-white" />
                      </motion.span>
                    )}
                    {available && (
                      <motion.span
                        layoutId="companion-on-map"
                        aria-hidden
                        className={clsx("pointer-events-none absolute top-0 z-10", offset > 0 ? "right-full mr-1 sm:mr-2" : "left-full ml-1 sm:ml-2")}
                      >
                        <Mascot size={64} mood={step.type === "boss" ? "thinking" : "happy"} className={clsx("h-12 w-12 sm:h-16 sm:w-16", offset <= 0 && "-scale-x-100")} />
                      </motion.span>
                    )}
                    <button
                      onClick={() => !locked && router.push(`/learn/${step.id}`)}
                      disabled={locked}
                      aria-label={`${stepLabel(step.type, step.gameKind)} : ${step.title}${locked ? " (verrouillé)" : ""}`}
                      className={clsx(
                        "relative grid place-items-center rounded-full border-b-[6px] transition-all duration-200",
                        isBoss ? "h-24 w-24 text-5xl" : "h-[4.5rem] w-[4.5rem] text-3xl",
                        locked && "cursor-not-allowed border-white/5 bg-white/[0.06] grayscale",
                        !locked && `cursor-pointer bg-gradient-to-br ${c.gradient} border-black/30 hover:-translate-y-1 hover:brightness-110 active:translate-y-0 active:border-b-2`,
                        available && "animate-pulse-ring",
                        isBoss && !locked && "from-rose-500 to-orange-500 shadow-[0_0_40px_rgb(244_63_94/0.5)]",
                      )}
                    >
                      <span className={clsx(locked && "opacity-40")}>{stepEmoji(step.type, step.gameKind)}</span>
                      {locked && (
                        <span className="absolute -right-1 -bottom-1 grid h-7 w-7 place-items-center rounded-full border border-white/10 bg-ink-800">
                          <Lock size={13} className="text-white/50" />
                        </span>
                      )}
                      {step.status === "completed" && (
                        <span className="absolute -right-1 -bottom-1 grid h-7 w-7 place-items-center rounded-full border-2 border-ink-950 bg-emerald-500">
                          <Check size={15} strokeWidth={3} />
                        </span>
                      )}
                    </button>
                    {nbStars > 0 && (
                      <div className="mt-1.5 flex gap-0.5">
                        {[1, 2, 3].map((n) => (
                          <Star key={n} size={13} className={n <= nbStars ? "fill-amber-300 text-amber-300" : "text-white/20"} />
                        ))}
                      </div>
                    )}
                    <p className={clsx("mt-2 max-w-[11rem] text-center text-sm leading-tight font-semibold", locked ? "text-white/35" : "text-white/90")}>{step.title}</p>
                    <p className="flex items-center gap-1 text-[11px] text-white/45">
                      {stepLabel(step.type, step.gameKind)}
                      {handheld && step.type === "code" && step.status !== "completed" && (
                        <>
                          <span aria-hidden>·</span>
                          <Monitor size={11} aria-hidden /> idéal sur ordinateur
                        </>
                      )}
                    </p>
                  </motion.div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
