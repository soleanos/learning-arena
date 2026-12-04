"use client";

import clsx from "clsx";
import { CalendarClock, Crown, Gift, History, Trophy } from "lucide-react";
import { motion } from "motion/react";
import type { SeasonView } from "@/components/admin/SeasonsAdmin";
import { Avatar } from "@/components/ui/Avatar";
import { Countdown } from "@/components/ui/Countdown";
import { EmptyState } from "@/components/ui/Page";
import { SeasonChat } from "./SeasonChat";

interface SeasonRow {
  rank: number;
  name: string;
  avatar: string;
  xp: number;
  title: string | null;
  frame: string | null;
  isMe: boolean;
}
export interface SeasonBoardData {
  current: SeasonView | null;
  upcoming: SeasonView[];
  past: SeasonView[];
  rewardTiers: { ranks: string; reward: string }[];
  standings: { season: SeasonView; rows: SeasonRow[]; me: SeasonRow | null } | null;
}

const MEDALS = ["🥇", "🥈", "🥉"];
const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

function Line({ row }: { row: SeasonRow }) {
  return (
    <div className={clsx("flex items-center gap-3 px-4 py-3", row.isMe && "bg-violet-500/10")}>
      <span className="w-8 text-center font-display font-bold text-white/55 tabular-nums">{row.rank <= 3 ? MEDALS[row.rank - 1] : row.rank}</span>
      <Avatar emoji={row.avatar} frame={row.frame ? `frame-${row.frame}` : null} size={40} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-semibold">{row.name}</span>
          {row.isMe && <span className="chip border-violet-400/40 bg-violet-500/15 text-[10px] text-violet-100">Vous</span>}
        </span>
        {row.title && <span className="block truncate text-xs text-white/50">{row.title}</span>}
      </span>
      <span className="font-display font-bold tabular-nums">{row.xp} XP</span>
    </div>
  );
}

export function SeasonBoard({ data }: { data: SeasonBoardData }) {
  const { current, upcoming, past, rewardTiers, standings } = data;
  const next = upcoming[0] ?? null;
  const live = standings?.season.status === "active";

  return (
    <div className="space-y-6">
      {current ? (
        <div className="glass-strong relative overflow-hidden border-amber-400/30 p-5 sm:p-6">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-amber-400/15 blur-3xl" />
          <div className="relative flex flex-wrap items-center gap-4">
            <span className="text-5xl drop-shadow-[0_0_18px_rgb(251_191_36/0.55)]">{current.emoji}</span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-amber-200">Saison en cours</p>
              <h2 className="font-display text-2xl font-bold">{current.name}</h2>
              {current.description && <p className="mt-1 text-sm text-white/70">{current.description}</p>}
              <p className="mt-1 text-xs text-white/55">
                Du {fmtDay(current.startsAt)} au {fmtDay(current.effectiveEndsAt)}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-400/30 bg-black/30 px-4 py-3 text-center">
              <p className="flex items-center justify-center gap-1 text-xs text-white/60">
                <CalendarClock size={13} /> Fin dans
              </p>
              <Countdown to={current.effectiveEndsAt} className="font-display text-xl font-bold text-amber-200 tabular-nums" />
            </div>
          </div>
        </div>
      ) : (
        <div className="glass p-5 text-sm">
          <p className="font-display font-bold">Pas de saison en cours</p>
          <p className="mt-1 text-white/60">
            {next ? (
              <>
                {next.emoji} <b>{next.name}</b> commence dans <Countdown to={next.startsAt} className="font-semibold text-cyan-200" /> ({fmtDay(next.startsAt)}).
              </>
            ) : (
              "Les administrateurs annonceront bientôt la prochaine saison. Le classement « Depuis toujours » reste disponible dans l'onglet Expérience."
            )}
          </p>
        </div>
      )}

      {standings && (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div>
            <p className="mb-3 flex items-center gap-2 font-display font-bold">
              <Trophy size={16} className="text-amber-300" />
              {live ? "Classement de la saison (en direct)" : `Classement final · ${standings.season.emoji} ${standings.season.name}`}
            </p>
            {standings.rows.length >= 3 && (
              <div className="mb-4 grid grid-cols-3 items-end gap-3">
                {[standings.rows[1], standings.rows[0], standings.rows[2]].map((r, i) => (
                  <motion.div key={`season-podium-${i}`} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: [0.15, 0, 0.3][i] }} className={clsx("glass flex flex-col items-center p-4 text-center", i === 1 && "border-amber-400/40 pb-8")}>
                    {i === 1 && <Crown size={22} className="mb-1 text-amber-300" />}
                    <Avatar emoji={r.avatar} frame={r.frame ? `frame-${r.frame}` : null} size={i === 1 ? 72 : 56} />
                    <p className="mt-2 max-w-full truncate font-semibold">{r.name}</p>
                    <p className="mt-1 font-display text-lg font-bold">{r.xp} XP</p>
                    <p className="text-2xl">{["🥈", "🥇", "🥉"][i]}</p>
                  </motion.div>
                ))}
              </div>
            )}
            {standings.rows.length === 0 ? (
              <EmptyState emoji="🌱" title="Personne n'a encore marqué de points" text="Chaque XP gagnée pendant la saison compte : à vous de lancer la course !" />
            ) : (
              <div className="glass divide-y divide-white/5 overflow-hidden">
                {standings.rows.map((r) => (
                  <Line key={`season-${r.rank}`} row={r} />
                ))}
                {standings.me && !standings.rows.some((r) => r.isMe) && (
                  <>
                    <div className="py-1 text-center text-xs text-white/30">···</div>
                    <Line row={standings.me} />
                  </>
                )}
              </div>
            )}
          </div>
          <div className="space-y-6">
          {live && <SeasonChat />}
          <aside className="glass h-fit p-5">
            <p className="flex items-center gap-2 font-display font-bold">
              <Gift size={16} className="text-fuchsia-300" /> Récompenses de fin de saison
            </p>
            <ul className="mt-3 space-y-2 text-sm">
              {rewardTiers.map((t) => (
                <li key={t.ranks} className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                  <span className="block font-semibold text-amber-200">{t.ranks}</span>
                  <span className="text-white/70">{t.reward}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-white/50">Les objets « Saison » de la boutique ne sont achetables que pendant une saison. Le Trône de saison se dispute dans l&apos;Arène.</p>
          </aside>
                      </div>
        </div>
      )}

      {past.length > 0 && (
        <div>
          <p className="mb-3 flex items-center gap-2 font-display font-bold">
            <History size={16} className="text-cyan-300" /> Palmarès des saisons
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {past.map((s) => (
              <div key={s.id} className="glass p-4">
                <p className="font-semibold">
                  {s.emoji} {s.name}
                </p>
                <p className="text-xs text-white/50">
                  {fmtDay(s.startsAt)} → {fmtDay(s.effectiveEndsAt)}
                  {s.participants !== null && ` · ${s.participants} participant${s.participants > 1 ? "s" : ""}`}
                </p>
                {s.podium.length ? (
                  <ul className="mt-2 space-y-1 text-sm">
                    {s.podium.map((p) => (
                      <li key={p.rank} className="flex items-center gap-2">
                        <span>{MEDALS[p.rank - 1]}</span>
                        <span>{p.avatar}</span>
                        <span className="min-w-0 flex-1 truncate">{p.name}</span>
                        <span className="tabular-nums text-white/60">{p.xp} XP</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-white/45">Aucun participant.</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
