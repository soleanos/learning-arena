"use client";

import clsx from "clsx";
import { Gift, Hourglass, Shield, Swords } from "lucide-react";
import Link from "next/link";
import { ThroneArt } from "@/components/arena/Art";
import { Countdown } from "@/components/ui/Countdown";

export interface SpecialThroneView {
  key: string;
  kind: "classic" | "daily" | "season";
  label: string;
  emoji: string;
  holder: { name: string; avatar: string } | null;
  isMine: boolean;
  score: number;
  defenses: number;
  challengeId: string;
  endsAt: string | null;
  ended: boolean;
  myStatus: "none" | "playing" | "finished";
  rewardHint: string;
  seasonName?: string;
}
export interface SpecialThrones {
  daily: SpecialThroneView;
  season: SpecialThroneView | null;
  previousDaily: { name: string; avatar: string; score: number; reward: string } | null;
  rewards: { source: string; title: string; detail: string; at: string }[];
}

function ThroneCard({ t }: { t: SpecialThroneView }) {
  const season = t.kind === "season";
  const playable = !t.ended && !t.isMine && t.myStatus !== "finished";
  const cta = t.ended ? "Règne terminé" : t.isMine ? "Vous régnez 👑" : t.myStatus === "finished" ? "Déjà tenté" : t.myStatus === "playing" ? "Reprendre l'assaut" : t.holder ? "Détrôner" : "Prendre le trône";
  return (
    <div className={clsx("glass relative flex flex-col overflow-hidden p-5", season ? "border-fuchsia-400/35" : "border-amber-400/35", t.isMine && "ring-2 ring-amber-300/60")}>
      <div aria-hidden className={clsx("pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full blur-3xl", season ? "bg-fuchsia-500/20" : "bg-amber-400/20")} />
      <div className="relative flex items-center gap-4">
        <ThroneArt size={72} vacant={!t.holder} />
        <div className="min-w-0 flex-1">
          <p className={clsx("text-[11px] font-semibold uppercase tracking-[0.18em]", season ? "text-fuchsia-200" : "text-amber-200")}>{season ? "Règne jusqu'à la fin de la saison" : "Remis en jeu chaque jour"}</p>
          <p className="font-display text-lg font-bold">
            {t.emoji} {t.label}
          </p>
          {t.holder ? (
            <p className="truncate text-sm">
              {t.holder.avatar} <b>{t.holder.name}</b> · {t.score} pts
              <span className="ml-2 inline-flex items-center gap-1 text-white/60">
                <Shield size={12} /> {t.defenses}
              </span>
            </p>
          ) : (
            <p className="text-sm text-white/55">Trône vacant : à vous de le prendre !</p>
          )}
        </div>
      </div>
      {t.endsAt && (
        <p className="relative mt-3 flex items-center gap-1.5 text-xs text-white/65">
          <Hourglass size={13} /> {t.ended ? "Terminé" : <>Fin du règne dans <Countdown to={t.endsAt} className="font-semibold text-white tabular-nums" /></>}
        </p>
      )}
      <p className="relative mt-2 flex items-start gap-1.5 text-xs text-white/65">
        <Gift size={13} className="mt-0.5 shrink-0 text-fuchsia-300" /> <span>Gardez-le jusqu&apos;au bout : {t.rewardHint}</span>
      </p>
      {playable ? (
        <Link href={`/arena/challenge/${t.challengeId}`} className="btn-primary relative mt-4 justify-center">
          <Swords size={16} /> {cta}
        </Link>
      ) : (
        <span className="btn-ghost relative mt-4 cursor-default justify-center opacity-70">{cta}</span>
      )}
    </div>
  );
}

export function SpecialThronesPanel({ data, showRewards = true }: { data: SpecialThrones; showRewards?: boolean }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <ThroneCard t={data.daily} />
        {data.season ? (
          <ThroneCard t={data.season} />
        ) : (
          <div className="glass flex flex-col justify-center p-5 text-sm text-white/60">
            <p className="font-display text-lg font-bold text-white">🏰 Trône de saison</p>
            <p className="mt-1">Il s&apos;ouvre dès qu&apos;une saison commence. Consultez l&apos;onglet Saison des classements.</p>
          </div>
        )}
      </div>
      {data.previousDaily && (
        <p className="text-xs text-white/55">
          Hier, {data.previousDaily.avatar} <b>{data.previousDaily.name}</b> a gardé le Trône du jour ({data.previousDaily.score} pts){data.previousDaily.reward && ` et remporté ${data.previousDaily.reward}`}.
        </p>
      )}
      {showRewards && data.rewards.length > 0 && (
        <div className="glass p-4">
          <p className="flex items-center gap-2 text-sm font-semibold">
            <Gift size={15} className="text-fuchsia-300" /> Mes récompenses de trône
          </p>
          <ul className="mt-2 space-y-1.5 text-sm">
            {data.rewards.map((r) => (
              <li key={`${r.source}-${r.at}`} className="flex flex-wrap gap-x-2">
                <span className="font-semibold">{r.title}</span>
                <span className="text-white/60">{r.detail}</span>
                <span className="ml-auto text-xs text-white/40">{new Date(r.at).toLocaleDateString("fr-FR")}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
