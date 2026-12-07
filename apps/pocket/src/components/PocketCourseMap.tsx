import clsx from "clsx";
import { Check, Lock, Smartphone, Star, Unlock } from "lucide-react";
import { motion } from "motion/react";
import type { CSSProperties } from "react";
import { COLOR_STYLES, stepEmoji, stepLabel } from "@arena/domain/theme";
import { Mascot } from "@/components/Mascot";
import { usePocket } from "@pocket/lib/providers-bridge";
import { learnHref, navigate } from "@pocket/lib/router";
import type { PocketRuntimeCourse, PocketRuntimeStep } from "@pocket/lib/types";

const OFFSETS = [0, 62, 94, 62, 0, -62, -94, -62];

function stars(step: PocketRuntimeStep): number {
  if (step.status !== "completed" || !step.maxScore) return 0;
  const ratio = (step.score ?? 0) / step.maxScore;
  return ratio >= 1 ? 3 : ratio >= 0.75 ? 2 : 1;
}

export function PocketCourseMap({ course }: { course: PocketRuntimeCourse }) {
  const { state, toggleFreeBrowse } = usePocket();
  const freeBrowse = state.preferences.freeBrowse;
  const c = COLOR_STYLES[course.color];
  let globalIndex = 0;

  return (
    <div className="space-y-10 overflow-x-clip sm:space-y-12">
      <div className="glass flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-2.5 text-sm">
          {freeBrowse ? <Unlock size={17} className="text-emerald-300" /> : <Lock size={17} className="text-white/55" />}
          <div>
            <p className="font-semibold leading-tight">{freeBrowse ? "Accès libre activé" : "Parcours progressif"}</p>
            <p className="text-xs text-white/55">
              {freeBrowse ? "Toutes les étapes sont ouvertes pour réviser librement." : "Valide chaque étape pour débloquer la suivante."}
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={freeBrowse}
          onClick={() => toggleFreeBrowse(!freeBrowse)}
          className={clsx(
            "relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors",
            freeBrowse ? "border-emerald-400/60 bg-emerald-500" : "border-white/15 bg-white/10",
          )}
          aria-label="Activer ou désactiver l'accès libre à toutes les étapes"
        >
          <span
            className={clsx(
              "inline-block h-5 w-5 transform rounded-full bg-[#fff] shadow transition-transform",
              freeBrowse ? "translate-x-6" : "translate-x-1",
            )}
          />
        </button>
      </div>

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
                const available = step.status === "available" && step.id === course.nextStepId;
                const nbStars = stars(step);
                return (
                  <div key={step.id} className="translate-x-[calc(var(--x)*0.42px)] sm:translate-x-[calc(var(--x)*1px)]" style={{ "--x": offset } as CSSProperties}>
                    <div className={clsx("relative flex flex-col items-center", available && "mt-5")}>
                      {available && (
                        <motion.span
                          animate={{ y: [0, -6, 0] }}
                          transition={{ repeat: Infinity, duration: 1.6 }}
                          className="pointer-events-none absolute -top-11 z-10 rounded-xl border border-white/20 bg-[#fff] px-3 py-1 text-xs font-bold whitespace-nowrap text-[#10241e] shadow-xl"
                        >
                          {step.position === 0 ? "C'est parti !" : "À toi de jouer !"}
                          <span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-[#fff]" />
                        </motion.span>
                      )}
                      {available && (
                        <span aria-hidden className={clsx("pointer-events-none absolute top-0 z-10", offset > 0 ? "right-full mr-1 sm:mr-2" : "left-full ml-1 sm:ml-2")}>
                          <Mascot size={60} mood={isBoss ? "thinking" : "happy"} className={clsx("h-11 w-11 sm:h-15 sm:w-15", offset <= 0 && "-scale-x-100")} />
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => !locked && navigate(learnHref(course.slug, step.id))}
                        disabled={locked}
                        aria-label={`${stepLabel(step.type, step.gameKind)} : ${step.title}${locked ? " (verrouillé)" : ""}`}
                        className={clsx(
                          "on-accent relative grid place-items-center rounded-full border-b-[6px] transition-all duration-200",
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
                          <span className="on-accent absolute -right-1 -bottom-1 grid h-7 w-7 place-items-center rounded-full border-2 border-ink-950 bg-emerald-500">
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
                        {step.type === "code" && (
                          <>
                            <span aria-hidden>·</span>
                            <Smartphone size={11} aria-hidden /> lecture
                          </>
                        )}
                      </p>
                    </div>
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
