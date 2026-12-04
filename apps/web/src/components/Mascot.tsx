"use client";

import clsx from "clsx";
import { useReducedMotion } from "motion/react";
import { useId } from "react";
import { COMPANIONS, companionFromItem, companionStage, DEFAULT_COMPANION, type CompanionId, type CompanionStage } from "@arena/domain/companions";
import { useOptionalApp } from "@/components/Providers";
import { Accessories, HATS } from "@/components/companions/accessories";
import { FOLIO_ANCHORS, FolioArt } from "@/components/companions/folio";
import { LUMI_ANCHORS, LumiArt } from "@/components/companions/lumi";
import type { Mood } from "@/components/companions/parts";
import { PIP_ANCHORS, PipArt } from "@/components/companions/pip";
import { TILIO_ANCHORS, TilioArt } from "@/components/companions/tilio";

export type MascotAccessory =
  | "cap" | "glasses" | "headset" | "crown" | "bowtie" | "scarf" | "vr" | "tophat" | "wizard" | "halo" | "santa" | "antlers" | "party" | "flowers"
  | "beret" | "chef" | "viking" | "cowboy" | "pirate" | "ninja" | "monocle" | "mustache" | "medal";

interface MascotProps {
  size?: number;
  mood?: Mood;
  className?: string;
  float?: boolean;
  /** `undefined` : accessoire équipé par le joueur ; `null` : aucun ; sinon l'accessoire donné (aperçus de la boutique). */
  accessory?: MascotAccessory | string | null;
  /** Compagnon à dessiner ; par défaut celui du joueur. */
  companion?: CompanionId;
  /** Stade forcé (aperçus d'évolution) ; sinon déduit de `level` ou du niveau du joueur. */
  stage?: CompanionStage;
  level?: number;
  /** Silhouette verrouillée (stade pas encore atteint). */
  silhouette?: boolean;
}

const ANCHORS = { pip: PIP_ANCHORS, folio: FOLIO_ANCHORS, tilio: TILIO_ANCHORS, lumi: LUMI_ANCHORS };

/** Le compagnon du joueur (Pip, Folio, Tilio ou Lumi), à son stade d'évolution, avec son accessoire. */
export function Mascot({ size = 120, mood = "happy", className, float = false, accessory, companion, stage, level, silhouette = false }: MascotProps) {
  const app = useOptionalApp();
  const uid = `c${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const animate = !useReducedMotion() && !silhouette;
  const id = companion ?? companionFromItem(app?.economy?.profile.companion) ?? DEFAULT_COMPANION;
  const st = stage ?? companionStage(level ?? app?.user?.level ?? 1);
  const equipped = app?.economy?.profile.mascot ?? null;
  const acc = silhouette ? null : ((accessory === undefined ? equipped : accessory)?.replace(/^mascot-/, "") ?? null);
  const hat = acc !== null && HATS.has(acc);
  const info = COMPANIONS[id];
  const art = { stage: st, mood, uid, animate };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      overflow="visible"
      className={clsx(float && "animate-float", className)}
      role="img"
      aria-label={silhouette ? `${info.name}, stade « ${info.stages[st].name} » à débloquer` : `${info.name}, ${info.species} (${info.stages[st].name})`}
    >
      <defs>
        <radialGradient id={`${uid}-glow`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" style={{ stopColor: "var(--lumi-glow)", stopOpacity: 0.45 }} />
          <stop offset="100%" style={{ stopColor: "var(--lumi-glow)", stopOpacity: 0 }} />
        </radialGradient>
        {silhouette && (
          <filter id={`${uid}-shade`}>
            <feColorMatrix type="matrix" values="0 0 0 0 0.55  0 0 0 0 0.52  0 0 0 0 0.7  0 0 0 0.55 0" />
          </filter>
        )}
      </defs>
      {!silhouette && <circle cx="60" cy="66" r="56" fill={`url(#${uid}-glow)`} />}
      <g filter={silhouette ? `url(#${uid}-shade)` : undefined}>
        {id === "pip" && <PipArt {...art} />}
        {id === "folio" && <FolioArt {...art} />}
        {id === "tilio" && <TilioArt {...art} />}
        {id === "lumi" && <LumiArt {...art} hat={hat} />}
        <Accessories acc={acc} anchors={ANCHORS[id][st]} uid={uid} animate={animate} />
      </g>
    </svg>
  );
}
