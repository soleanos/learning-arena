"use client";

import clsx from "clsx";
import { Check } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { COMPANION_IDS, COMPANIONS, type CompanionId } from "@arena/domain/companions";
import { Mascot } from "@/components/Mascot";
import { useApp } from "@/components/Providers";
import { EvolutionTrack } from "@/components/companions/EvolutionTrack";
import { useChooseCompanion } from "@/components/companions/useCompanion";
import { celebrate } from "@/lib/client/confetti";

/** Premier passage : le joueur doit choisir son compagnon avant de continuer. */
export function CompanionGate() {
  const { economy, user, config, toast } = useApp();
  const [selected, setSelected] = useState<CompanionId>("pip");
  const { choose, busy } = useChooseCompanion();
  const groupRef = useRef<HTMLDivElement>(null);
  const open = !!economy && !!user && !economy.profile.companion;
  const level = user?.level ?? 1;

  useEffect(() => {
    if (open) groupRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
  }, [open]);

  async function confirm() {
    if (await choose(selected)) {
      celebrate("big");
      toast(`${COMPANIONS[selected].name} vous accompagne désormais et évoluera à chaque palier de niveau.`, "success");
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    const i = COMPANION_IDS.indexOf(selected);
    const delta = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    e.preventDefault();
    const next = COMPANION_IDS[(i + delta + COMPANION_IDS.length) % COMPANION_IDS.length];
    setSelected(next);
    groupRef.current?.querySelector<HTMLButtonElement>(`[data-companion="${next}"]`)?.focus();
  }

  const info = COMPANIONS[selected];
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[95] overflow-y-auto bg-ink-950/80 backdrop-blur-xl" role="dialog" aria-modal="true" aria-labelledby="companion-gate-title">
          <div className="flex min-h-full items-center justify-center p-3 sm:p-6">
            <motion.div initial={{ y: 24, scale: 0.97 }} animate={{ y: 0, scale: 1 }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }} className="glass-strong w-full max-w-4xl p-5 sm:p-8">
              <h2 id="companion-gate-title" className="font-display text-2xl font-bold text-balance sm:text-3xl">
                Choisissez votre compagnon
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-white/65 sm:text-base">
                Il vous suit dans vos parcours, répond à vos questions pendant les exercices et grandit avec votre niveau. Vous pourrez en changer gratuitement à tout moment depuis la boutique.
              </p>

              <div ref={groupRef} role="radiogroup" aria-label="Compagnons" onKeyDown={onKeyDown} className="mt-6 grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-4">
                {COMPANION_IDS.map((id) => {
                  const c = COMPANIONS[id];
                  const active = id === selected;
                  return (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      tabIndex={active ? 0 : -1}
                      data-companion={id}
                      onClick={() => setSelected(id)}
                      className={clsx(
                        "relative flex flex-col items-center rounded-3xl border p-3 text-center transition sm:p-4",
                        active ? "border-violet-400/70 bg-violet-500/15 shadow-[0_12px_32px_-16px_rgb(139_92_246/0.8)]" : "border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06]",
                      )}
                    >
                      {active && (
                        <span className="absolute top-2.5 right-2.5 grid h-6 w-6 place-items-center rounded-full bg-violet-500 text-white">
                          <Check size={14} strokeWidth={3} aria-hidden />
                        </span>
                      )}
                      <Mascot companion={id} level={level} size={96} accessory={null} mood={active ? "joy" : "happy"} className="h-20 w-20 sm:h-24 sm:w-24" />
                      <span className="mt-2 font-display text-lg font-bold">{c.name}</span>
                      <span className="text-xs text-white/55 first-letter:uppercase">{c.species}</span>
                      <span className="mt-2 hidden text-xs leading-snug text-white/70 sm:block">{c.tagline}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 rounded-3xl border border-white/10 bg-white/[0.03] p-3 sm:p-4">
                <p className="text-sm font-semibold">
                  {info.name} évolue avec vous : <span className="font-normal text-white/60">un nouveau stade aux niveaux 3, 6 et 10.</span>
                </p>
                <div className="mt-3">
                  <EvolutionTrack companion={selected} level={level} size={56} compact />
                </div>
              </div>

              <div className="mt-6 flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-end">
                {config?.features.shop && <p className="text-xs text-white/50 sm:mr-auto">Les accessoires de la boutique vont à tous les compagnons.</p>}
                <button type="button" onClick={confirm} disabled={busy !== null} className="btn-primary px-6 py-3.5">
                  {busy ? "Un instant…" : `Partir avec ${info.name}`}
                </button>
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
