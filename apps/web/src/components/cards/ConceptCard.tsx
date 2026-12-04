"use client";

import clsx from "clsx";
import { memo, useRef, type MouseEvent } from "react";
import { FAMILY_META, STAT_LABELS, STATS, type ConceptCard, type Rarity, type StatKey } from "@arena/domain/cards/catalog";

export const RARITY_STYLE: Record<Rarity, { label: string; gems: string; border: string; glow: string; text: string; hex: string }> = {
  commune: { label: "Commune", gems: "●", border: "from-slate-300 via-slate-100 to-slate-400", glow: "", text: "text-slate-200", hex: "#cbd5e1" },
  rare: { label: "Rare", gems: "●●", border: "from-sky-300 via-blue-500 to-cyan-300", glow: "shadow-[0_0_24px_-8px_rgb(56_189_248/0.8)]", text: "text-sky-200", hex: "#38bdf8" },
  epique: { label: "Épique", gems: "●●●", border: "from-fuchsia-400 via-violet-500 to-purple-300", glow: "shadow-[0_0_28px_-6px_rgb(192_132_252/0.85)]", text: "text-fuchsia-200", hex: "#c084fc" },
  legendaire: { label: "Légendaire", gems: "★", border: "from-amber-200 via-yellow-500 to-orange-400", glow: "shadow-[0_0_34px_-4px_rgb(251_191_36/0.9)]", text: "text-amber-200", hex: "#fbbf24" },
};

const SIZES = {
  sm: { w: "w-40", text: "text-[10px]", title: "text-[13px]", emoji: "text-5xl", pad: "px-2.5 pt-2" },
  md: { w: "w-52", text: "text-[11px]", title: "text-[15px]", emoji: "text-6xl", pad: "px-3 pt-2.5" },
  lg: { w: "w-72", text: "text-[13px]", title: "text-lg", emoji: "text-8xl", pad: "px-3.5 pt-3" },
};
export type CardSize = keyof typeof SIZES;

function MasteryMark({ mastered, size }: { mastered: boolean; size: CardSize }) {
  if (mastered) {
    return (
      <span title="Concept maîtrisé" className={clsx("absolute z-10 grid place-items-center rounded-full bg-gradient-to-br from-amber-200 to-amber-500 font-bold text-amber-950 shadow-lg ring-2 ring-white/80", size === "sm" ? "-right-1.5 -bottom-1.5 h-7 w-7 text-sm" : "-right-2 -bottom-2 h-9 w-9 text-base")}>
        ✓
      </span>
    );
  }
  return (
    <span title="Réussissez le quiz pour maîtriser cette carte" className={clsx("absolute inset-x-0 bottom-0 z-10 rounded-b-[13px] border-t border-amber-300/60 bg-gradient-to-r from-amber-400 to-yellow-300 py-1 text-center font-bold tracking-wide text-amber-950 shadow-[0_-4px_12px_rgb(0_0_0/0.35)] [text-shadow:none]", size === "sm" ? "text-[10px]" : "text-xs")}>
      🎓 À maîtriser
    </span>
  );
}

/** Carte concept à collectionner. `mastered` : `undefined` = pas d'indicateur, sinon sceau doré ou bandeau « À maîtriser ». */
export const ConceptCardView = memo(function ConceptCardView({
  card,
  size = "md",
  owned = true,
  mastered,
  quantity,
  isNew = false,
  tilt = true,
  highlightStat = null,
  onStatClick,
  onClick,
}: {
  card: ConceptCard;
  size?: CardSize;
  owned?: boolean;
  mastered?: boolean;
  quantity?: number;
  isNew?: boolean;
  tilt?: boolean;
  highlightStat?: StatKey | null;
  onStatClick?: (stat: StatKey) => void;
  onClick?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const family = FAMILY_META[card.family];
  const rarity = RARITY_STYLE[card.rarity];
  const s = SIZES[size];
  const compact = size === "sm";
  const canTilt = tilt && owned;

  const move = (e: MouseEvent<HTMLDivElement>) => {
    if (!canTilt || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    ref.current.style.transform = `perspective(900px) rotateY(${(x - 0.5) * 14}deg) rotateX(${(0.5 - y) * 14}deg) scale(1.03)`;
    ref.current.style.setProperty("--holo-x", `${x * 100}%`);
    ref.current.style.setProperty("--holo-y", `${y * 100}%`);
  };
  const leave = () => {
    if (ref.current) ref.current.style.transform = "";
  };

  return (
    <div
      ref={ref}
      onMouseMove={canTilt ? move : undefined}
      onMouseLeave={canTilt ? leave : undefined}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onClick()) : undefined}
      aria-label={onClick ? (owned ? `${card.name} (${rarity.label})` : "Carte à découvrir") : undefined}
      className={clsx(
        "card-tilt dark-scope relative aspect-[5/7] shrink-0 rounded-2xl bg-gradient-to-br p-[3px] transition-transform duration-200 ease-out select-none",
        s.w,
        owned ? rarity.border : "from-white/10 to-white/5",
        owned && rarity.glow,
        onClick && "cursor-pointer focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:outline-none",
      )}
    >
      <div
        className="on-accent relative flex h-full flex-col overflow-hidden rounded-[13px] text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.55)]"
        style={{ background: owned ? `linear-gradient(165deg, ${family.color} 0%, ${family.color2} 50%, #0b1020 100%)` : "linear-gradient(165deg, #1f2937, #0b1020)" }}
      >
        <div className={clsx("flex items-start justify-between gap-1.5", s.pad)}>
          <span className={clsx("font-display leading-tight font-bold", s.title, compact ? "line-clamp-2" : "truncate")}>{owned ? card.name : "???"}</span>
          <span className={clsx("mt-0.5 shrink-0 font-bold tracking-tighter", rarity.text, s.text)} title={rarity.label}>
            {rarity.gems}
          </span>
        </div>

        <div className={clsx("relative mx-2 mt-1.5 grid place-items-center overflow-hidden rounded-xl", compact ? "aspect-[5/4]" : "aspect-[4/3]")} style={{ background: owned ? `radial-gradient(circle at 50% 45%, ${family.color}66, rgb(0 0 0 / 0.35) 70%)` : "rgb(0 0 0 / 0.3)" }}>
          <span className={clsx(s.emoji, "drop-shadow-[0_6px_10px_rgb(0_0_0/0.45)]", !owned && "opacity-25 blur-[3px] grayscale")}>{card.emoji}</span>
          <span className={clsx("absolute bottom-1.5 left-1.5 max-w-[calc(100%-12px)] truncate rounded-md bg-black/40 px-1.5 py-0.5 font-semibold", s.text)}>
            {family.icon} {family.label}
          </span>
        </div>

        {!owned ? (
          <p className={clsx("m-auto px-3 text-center text-white/45", s.text)}>Carte à découvrir</p>
        ) : compact ? (
          <p className={clsx("mx-2.5 mt-auto font-semibold tracking-wide uppercase", rarity.text, s.text, mastered === false ? "mb-7" : "mb-2.5")}>{rarity.label}</p>
        ) : (
          <>
            <p className={clsx("mx-2 mt-2 rounded-lg bg-black/45 px-2 py-1.5 leading-snug font-medium text-white", s.text, size === "lg" ? "line-clamp-6" : "line-clamp-4")}>{card.definition}</p>
            <div className={clsx("mt-auto grid grid-cols-2 gap-1", size === "lg" ? "p-3" : "p-2", mastered === false && "mb-6")}>
              {STATS.map((k) => {
                const v = card.stats[k];
                const active = highlightStat === k;
                const Tag = onStatClick ? "button" : "div";
                return (
                  <Tag
                    key={k}
                    {...(onStatClick ? { type: "button" as const, onClick: (e: MouseEvent) => (e.stopPropagation(), onStatClick(k)) } : {})}
                    className={clsx("rounded-lg bg-black/40 px-1.5 py-1 text-left", s.text, onStatClick && "transition-colors hover:bg-white/20", active && "bg-white/25 ring-1 ring-white")}
                  >
                    <span className="flex items-baseline justify-between gap-1">
                      <span className="truncate text-white/85">{STAT_LABELS[k]}</span>
                      <span className="font-bold tabular-nums">{v}</span>
                    </span>
                    <span className="mt-0.5 block h-1 overflow-hidden rounded-full bg-black/35">
                      <span className="block h-full rounded-full bg-white/85" style={{ width: `${v}%` }} />
                    </span>
                  </Tag>
                );
              })}
            </div>
          </>
        )}

        {owned && !compact && card.rarity !== "commune" && <div className="card-holo pointer-events-none absolute inset-0" />}
        {owned && card.rarity === "legendaire" && <div className="card-shine pointer-events-none absolute inset-0" />}
        {owned && mastered === false && <MasteryMark mastered={false} size={size} />}
      </div>
      {owned && mastered === true && <MasteryMark mastered size={size} />}
      {quantity !== undefined && quantity > 1 && <span className="on-accent absolute -top-2 -right-2 grid h-7 min-w-7 place-items-center rounded-full bg-violet-500 px-1.5 text-xs font-bold text-white shadow-lg">×{quantity}</span>}
      {isNew && <span className="on-accent absolute -top-2 -left-2 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold tracking-wider text-white uppercase shadow-lg">Nouveau</span>}
    </div>
  );
});

/** Dos de carte ; `glow` (couleur) teinte la bordure pour annoncer la rareté avant la révélation. */
export function CardBack({ className, glow }: { className?: string; glow?: string }) {
  return (
    <div
      className={clsx("dark-scope relative aspect-[5/7] w-52 overflow-hidden rounded-2xl border-[3px] shadow-xl", !glow && "border-amber-300/70", className)}
      style={{ background: "radial-gradient(circle at 50% 40%, #4c1d95, #1e1b4b 60%, #0b1020)", ...(glow ? { borderColor: glow } : {}) }}
    >
      <div className="absolute inset-3 rounded-xl border border-amber-200/30" />
      <div className="absolute inset-0 bg-[repeating-linear-gradient(45deg,rgb(255_255_255/0.04)_0_10px,transparent_10px_20px)]" />
      <div className="absolute inset-0 grid place-items-center">
        <div className="grid h-24 w-24 place-items-center rounded-full border-2 border-amber-300/60 bg-black/20 text-5xl">🎓</div>
      </div>
      <p className="absolute inset-x-0 bottom-5 text-center font-display text-xs font-bold tracking-[0.35em] text-amber-200/80">CONCEPTS</p>
    </div>
  );
}

export function BoosterPack({ size = 180, label = "5 cartes", shadow = true }: { size?: number; label?: string; shadow?: boolean }) {
  return (
    <svg width={size} height={size * 1.35} viewBox="0 0 200 270" aria-hidden className={shadow ? "drop-shadow-[0_20px_40px_rgb(124_58_237/0.45)]" : undefined}>
      <defs>
        <linearGradient id="pack-foil" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#a78bfa" />
          <stop offset="35%" stopColor="#f472b6" />
          <stop offset="65%" stopColor="#22d3ee" />
          <stop offset="100%" stopColor="#7c3aed" />
        </linearGradient>
        <linearGradient id="pack-shine" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="white" stopOpacity="0" />
          <stop offset="50%" stopColor="white" stopOpacity="0.45" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d="M20 22 L30 10 L40 22 L50 10 L60 22 L70 10 L80 22 L90 10 L100 22 L110 10 L120 22 L130 10 L140 22 L150 10 L160 22 L170 10 L180 22 L180 248 L170 260 L160 248 L150 260 L140 248 L130 260 L120 248 L110 260 L100 248 L90 260 L80 248 L70 260 L60 248 L50 260 L40 248 L30 260 L20 248 Z" fill="url(#pack-foil)" />
      <rect x="20" y="22" width="160" height="226" fill="url(#pack-shine)" opacity="0.5" transform="skewX(-12)" />
      <rect x="34" y="56" width="132" height="132" rx="20" fill="#0b1020" opacity="0.55" />
      <text x="100" y="128" textAnchor="middle" dominantBaseline="central" fontSize="64">
        🃏
      </text>
      <text x="100" y="212" textAnchor="middle" fill="white" fontSize="20" fontWeight="800" fontFamily="system-ui" letterSpacing="3">
        CONCEPTS
      </text>
      <text x="100" y="234" textAnchor="middle" fill="white" fillOpacity="0.8" fontSize="12" fontFamily="system-ui">
        {label}
      </text>
    </svg>
  );
}
