"use client";

import clsx from "clsx";
import { motion } from "motion/react";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { celebrate } from "@/lib/client/confetti";
import { RewardRays } from "@/components/ui/RewardSpotlight";
import { play } from "@/lib/client/sound";
import type { ConceptCard } from "@arena/domain/cards/catalog";
import { BoosterPack, CardBack, ConceptCardView, RARITY_STYLE } from "@/components/cards/ConceptCard";

export type DrawnCard = ConceptCard & { isNew: boolean; mastered?: boolean };

const TEAR_MS = 380;
const DEAL_STAGGER_MS = 70;
const DEAL_MS = 420;
const REVEAL_MS = 320;
const LEGENDARY_PAUSE_MS = 900;

/**
 * Ouverture d'un booster : déchirure, distribution en éventail, puis révélation automatique carte par carte.
 * Toutes les animations sont des keyframes/transitions CSS limitées à transform/opacity : elles tournent sur le
 * compositeur, restent fluides même si le fil principal est occupé, et passent en simple fondu si l'utilisateur
 * a demandé moins d'animations. Clic sur une carte = la révéler ; « Tout révéler » / Échap = tout d'un coup.
 */
export function BoosterOpening({ cards, label, onClose, onMaster }: { cards: DrawnCard[]; label: string; onClose: () => void; onMaster?: (cardId: string) => void }) {
  const [stage, setStage] = useState<"pack" | "tearing" | "cards">("pack");
  const [revealed, setRevealed] = useState<boolean[]>(() => cards.map(() => false));
  const allRevealed = revealed.every(Boolean);

  const reveal = useCallback(
    (indexes: number[], quiet = false) => {
      const fresh = indexes.filter((i) => !revealed[i]);
      if (!fresh.length) return;
      setRevealed((r) => r.map((v, k) => v || fresh.includes(k)));
      const best = fresh.map((i) => cards[i].rarity);
      if (best.includes("legendaire")) {
        play("levelup");
        celebrate("epic");
      } else if (best.includes("epique")) {
        play("win");
        celebrate("small");
      } else if (!quiet || best.includes("rare")) play(best.includes("rare") ? "correct" : "flip");
    },
    [cards, revealed],
  );

  const open = useCallback(() => {
    if (stage !== "pack") return;
    play("click");
    setStage("tearing");
  }, [stage]);

  const revealAll = useCallback(() => reveal(cards.map((_, i) => i), true), [cards, reveal]);

  useEffect(() => {
    if (stage !== "tearing") return;
    const t = setTimeout(() => setStage("cards"), TEAR_MS);
    return () => clearTimeout(t);
  }, [stage]);

  // Révélation automatique séquentielle ; une carte déjà retournée à la main est simplement sautée.
  useEffect(() => {
    if (stage !== "cards") return;
    const next = revealed.findIndex((v) => !v);
    if (next < 0) return;
    const firstReveal = revealed.every((v) => !v);
    const prev = next > 0 ? cards[next - 1] : null;
    const delay = firstReveal ? (cards.length - 1) * DEAL_STAGGER_MS + DEAL_MS + 150 : prev?.rarity === "legendaire" ? LEGENDARY_PAUSE_MS : REVEAL_MS;
    const t = setTimeout(() => reveal([next]), delay);
    return () => clearTimeout(t);
  }, [stage, revealed, cards, reveal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (stage === "pack" && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        open();
      } else if (stage === "cards") {
        if (e.key === "Escape" && !allRevealed) {
          e.preventDefault();
          revealAll();
        } else if (e.key === "Escape" || (allRevealed && e.key === "Enter")) onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stage, allRevealed, open, revealAll, onClose]);

  const newCount = cards.filter((c) => c.isNew).length;
  const toMaster = [...new Map(cards.filter((c) => !c.mastered).map((c) => [c.id, c])).values()];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      // Fond opaque sans backdrop-filter : un flou plein écran sous des cartes animées est recalculé à chaque image (saccades sur Edge).
      className="booster-scope fixed inset-0 z-[85] flex flex-col items-center justify-center overflow-y-auto bg-ink-950/95 p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Ouverture du booster"
    >
      {stage !== "cards" ? (
        <button type="button" onClick={open} className={clsx("booster-pack flex flex-col items-center", stage === "tearing" && "is-tearing")} style={{ ["--tear-ms" as string]: `${TEAR_MS}ms` }}>
          <span className="relative">
            <span aria-hidden className="booster-pack-glow" />
            <span className="booster-pack-body block">
              <BoosterPack size={190} label={label} shadow={false} />
            </span>
          </span>
          <span className="mt-6 font-display text-xl font-bold">Cliquez pour ouvrir</span>
          <span className="mt-1 text-xs text-white/50">ou appuyez sur Entrée</span>
        </button>
      ) : (
        <div className="booster-fade flex w-full max-w-6xl flex-col items-center">
          <div className="flex flex-wrap justify-center gap-4">
            {cards.map((card, i) => {
              const glow = card.rarity === "commune" ? undefined : RARITY_STYLE[card.rarity].hex;
              const isOpen = revealed[i];
              const dealStyle: CSSProperties & Record<string, string> = {
                animationDelay: `${i * DEAL_STAGGER_MS}ms`,
                ["--deal-ms"]: `${DEAL_MS}ms`,
                ["--deal-rot"]: `${(i - (cards.length - 1) / 2) * 5}deg`,
              };
              return (
                <div key={`${card.id}-${i}`} className="booster-deal relative" style={dealStyle}>
                  {isOpen && (card.rarity === "legendaire" || card.rarity === "epique") && <RewardRays tone={card.rarity === "legendaire" ? "gold" : "violet"} className="-inset-10" />}
                  <div className={clsx("booster-card relative", isOpen && "is-revealed", isOpen && card.rarity === "legendaire" && "is-legendary")} onClick={() => reveal([i])}>
                    <div className="booster-face booster-back cursor-pointer">
                      {glow && <span aria-hidden className="booster-glow" style={{ ["--glow" as string]: glow }} />}
                      <CardBack glow={glow} />
                    </div>
                    <div className="booster-face booster-front absolute inset-0">
                      {/* La face n'est montée qu'à la révélation : moins de calques à composer pendant la distribution. */}
                      {isOpen && <ConceptCardView card={card} isNew={card.isNew} mastered={Boolean(card.mastered)} tilt={allRevealed} />}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-8 flex min-h-12 flex-wrap items-center justify-center gap-3">
            {!allRevealed ? (
              <button type="button" onClick={revealAll} className="btn-secondary px-6">
                Tout révéler <span className="ml-1 text-xs opacity-60">(Échap)</span>
              </button>
            ) : (
              <>
                {onMaster && toMaster.length > 0 && (
                  <button type="button" onClick={() => onMaster(toMaster[0].id)} className="btn-primary px-6">
                    🎓 Maîtriser maintenant
                  </button>
                )}
                <button type="button" onClick={onClose} className={onMaster && toMaster.length > 0 ? "btn-secondary px-6" : "btn-primary px-8"}>
                  Ranger dans l&apos;album
                </button>
              </>
            )}
          </div>
          {allRevealed && (
            <p className="booster-fade mt-3 max-w-md text-center text-sm text-white/65">
              {newCount > 0 ? `${newCount} nouvelle${newCount > 1 ? "s" : ""} carte${newCount > 1 ? "s" : ""} pour votre collection. ` : "Que des doublons cette fois : recyclez-les en gemmes. "}
              {toMaster.length > 0 && `${toMaster.length} concept${toMaster.length > 1 ? "s" : ""} à maîtriser : réussissez leur quiz pour les posséder vraiment.`}
            </p>
          )}
        </div>
      )}
    </motion.div>
  );
}
