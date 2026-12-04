import type { CompanionStage } from "@arena/domain/companions";

export type Mood = "happy" | "joy" | "thinking";

export interface ArtProps {
  stage: CompanionStage;
  mood: Mood;
  /** Préfixe unique des dégradés : plusieurs compagnons cohabitent sur une même page. */
  uid: string;
  /** Faux si l'utilisateur préfère réduire les animations (les animations SMIL ignorent le CSS). */
  animate: boolean;
}

export const url = (uid: string, name: string) => `url(#${uid}-${name})`;

/** Yeux noirs brillants partagés par les compagnons organiques. */
export function Eyes({ left, right, y, scale = 1, mood, ink = "#21142e" }: { left: number; right: number; y: number; scale?: number; mood: Mood; ink?: string }) {
  if (mood === "joy") {
    const w = 5.4 * scale;
    return (
      <g stroke={ink} strokeWidth={3 * scale} fill="none" strokeLinecap="round">
        <path d={`M${left - w} ${y + 1.5} q${w} ${-8 * scale} ${w * 2} 0`} />
        <path d={`M${right - w} ${y + 1.5} q${w} ${-8 * scale} ${w * 2} 0`} />
      </g>
    );
  }
  const dy = mood === "thinking" ? -2.2 * scale : 0;
  const rx = 5.2 * scale;
  const ry = 6.4 * scale;
  return (
    <g className="animate-blink" style={{ transformOrigin: `60px ${y}px` }}>
      {[left, right].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={ink} />
          <circle cx={x + 1.9 * scale} cy={y - 2.3 * scale + dy} r={2 * scale} fill="white" />
          <circle cx={x - 1.7 * scale} cy={y + 2.2 * scale + dy / 2} r={0.95 * scale} fill="white" opacity="0.85" />
        </g>
      ))}
      {mood === "thinking" && <path d={`M${right - 6 * scale} ${y - 10 * scale} l${10 * scale} ${-3 * scale}`} stroke={ink} strokeWidth={2 * scale} strokeLinecap="round" />}
    </g>
  );
}

export function Blush({ left, right, y, scale = 1, color = "#fb7185" }: { left: number; right: number; y: number; scale?: number; color?: string }) {
  return (
    <g fill={color} opacity="0.45">
      <ellipse cx={left} cy={y} rx={5 * scale} ry={3 * scale} />
      <ellipse cx={right} cy={y} rx={5 * scale} ry={3 * scale} />
    </g>
  );
}

export function Smile({ x = 60, y, scale = 1, mood, ink = "#21142e" }: { x?: number; y: number; scale?: number; mood: Mood; ink?: string }) {
  if (mood === "thinking") return <path d={`M${x - 3 * scale} ${y + 1} q${3 * scale} ${-1.5 * scale} ${6 * scale} 0`} stroke={ink} strokeWidth={1.8 * scale} fill="none" strokeLinecap="round" />;
  if (mood === "joy") return <path d={`M${x - 5 * scale} ${y - 1} q${5 * scale} ${7 * scale} ${10 * scale} 0 z`} fill={ink} />;
  return <path d={`M${x - 4 * scale} ${y} q${4 * scale} ${4 * scale} ${8 * scale} 0`} stroke={ink} strokeWidth={1.9 * scale} fill="none" strokeLinecap="round" />;
}

export function GroundShadow({ y = 112, rx = 24, opacity = 0.22 }: { y?: number; rx?: number; opacity?: number }) {
  return <ellipse cx="60" cy={y} rx={rx} ry={rx / 6.5} fill="#0b0618" opacity={opacity} />;
}

/** Étoile à quatre branches, scintillante. */
export function Sparkle({ x, y, r, fill, animate, delay = 0 }: { x: number; y: number; r: number; fill: string; animate: boolean; delay?: number }) {
  return (
    <path d={`M${x} ${y - r} Q${x + r * 0.18} ${y - r * 0.18} ${x + r} ${y} Q${x + r * 0.18} ${y + r * 0.18} ${x} ${y + r} Q${x - r * 0.18} ${y + r * 0.18} ${x - r} ${y} Q${x - r * 0.18} ${y - r * 0.18} ${x} ${y - r} Z`} fill={fill}>
      {animate && <animate attributeName="opacity" values="1;0.25;1" dur="2.4s" begin={`${delay}s`} repeatCount="indefinite" />}
    </path>
  );
}

/**
 * Points d'ancrage des accessoires, exprimés dans le repère de Lumi (où ils ont été dessinés) :
 * visage centré en (60,56), bord du chapeau en (60,36), cou en (60,82).
 */
export interface Anchor {
  x: number;
  y: number;
  s: number;
}
export interface Anchors {
  face: Anchor;
  head: Anchor;
  neck: Anchor;
}

export const anchorTransform = (a: Anchor, refY: number) => `translate(${a.x} ${a.y}) scale(${a.s}) translate(-60 ${-refY})`;
