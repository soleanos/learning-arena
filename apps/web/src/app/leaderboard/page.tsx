"use client";

import clsx from "clsx";
import { Crown, Flame, Shield, Users } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ThroneArt } from "@/components/arena/Art";
import { SpecialThronesPanel, type SpecialThrones } from "@/components/arena/SpecialThrones";
import { useApp } from "@/components/Providers";
import { SeasonBoard, type SeasonBoardData } from "@/components/seasons/SeasonBoard";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState, PageHeader } from "@/components/ui/Page";
import { v1 } from "@/lib/client/api";

type Board = "xp" | "season" | "teams" | "daily" | "table" | "cards" | "thrones";
type Period = "week" | "month" | "all";

interface XpRow {
  rank: number;
  name: string;
  avatar: string;
  xp: number;
  level: number;
  levelTitle: string;
  streak: number;
  team: string | null;
  title: string | null;
  frame: string | null;
  isMe: boolean;
}
interface GenericRow {
  rank: number;
  name: string;
  avatar: string;
  score?: number;
  owned?: number;
  mastered?: number;
  completion?: number;
  correct?: number;
  games?: number;
  wins?: number;
  isMe: boolean;
}

const BOARDS: { id: Board; label: string; emoji: string }[] = [
  { id: "xp", label: "Expérience", emoji: "⭐" },
  { id: "season", label: "Saison", emoji: "🏆" },
  { id: "teams", label: "Équipes", emoji: "🤝" },
  { id: "daily", label: "Défi du jour", emoji: "📅" },
  { id: "table", label: "Table du Savoir", emoji: "🎓" },
  { id: "cards", label: "Collection", emoji: "🃏" },
  { id: "thrones", label: "Trônes", emoji: "👑" },
];
const PERIODS: { id: Period; label: string }[] = [
  { id: "week", label: "7 jours" },
  { id: "month", label: "30 jours" },
  { id: "all", label: "Depuis toujours" },
];

function XpLine({ row }: { row: XpRow }) {
  return (
    <div className={clsx("flex items-center gap-3 px-4 py-3", row.isMe && "bg-violet-500/10")}>
      <span className="w-8 text-center font-display font-bold text-white/55 tabular-nums">{row.rank}</span>
      <Avatar emoji={row.avatar} frame={row.frame ? `frame-${row.frame}` : null} size={40} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate font-semibold">{row.name}</span>
          {row.isMe && <span className="chip border-violet-400/40 bg-violet-500/15 text-[10px] text-violet-100">Vous</span>}
        </span>
        <span className="block truncate text-xs text-white/50">
          Niv. {row.level} · {row.levelTitle}
          {row.title && ` · ${row.title}`}
          {row.team && ` · ${row.team}`}
        </span>
      </span>
      {row.streak > 0 && (
        <span className="hidden items-center gap-1 text-xs text-orange-300 sm:flex">
          <Flame size={13} /> {row.streak}
        </span>
      )}
      <span className="font-display font-bold tabular-nums">{row.xp} XP</span>
    </div>
  );
}

export default function LeaderboardPage() {
  const { toast } = useApp();
  const [board, setBoard] = useState<Board>("xp");
  const [period, setPeriod] = useState<Period>("week");
  const [result, setResult] = useState<{ board: Board; period: Period; data: Record<string, unknown> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const data = result?.board === board && result.period === period ? result.data : null;

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    v1<Record<string, unknown>>(`/leaderboards/${board}?period=${period}&limit=50`, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setResult({ board, period, data });
      })
      .catch((e: Error) => {
        if (controller.signal.aborted) return;
        setError(e.message);
        toast(e.message, "error");
      });
    return () => controller.abort();
  }, [board, period, toast]);

  const xp = board === "xp" ? (data as { rows: XpRow[]; me: XpRow | null } | null) : null;
  const teams = board === "teams" ? (data as { rows: { rank: number; team: string; xp: number; members: number; average: number; isMine: boolean }[]; myTeam: string | null } | null) : null;
  const rows = board !== "xp" && board !== "teams" && board !== "thrones" && board !== "season" ? ((data as { rows: GenericRow[] } | null)?.rows ?? null) : null;
  const season = board === "season" ? (data as SeasonBoardData | null) : null;
  const thronesData = board === "thrones" ? (data as { rows: { key: string; label: string; emoji: string; holder: { name: string; avatar: string } | null; score: number; defenses: number; challengeId: string }[]; special: SpecialThrones } | null) : null;
  const thrones = thronesData?.rows ?? null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <PageHeader eyebrow="Compétition" emoji="🏆" title="Classements" subtitle="Progressez, défiez vos collègues et portez les couleurs de votre équipe." />
      <div className="mt-8 flex flex-wrap gap-1.5">
        {BOARDS.map((b) => (
          <button key={b.id} type="button" onClick={() => setBoard(b.id)} className={clsx("chip px-3.5 py-2 text-sm transition", board === b.id ? "border-violet-400/60 bg-violet-500/20 text-white" : "border-white/10 bg-white/5 text-white/60 hover:text-white")}>
            {b.emoji} {b.label}
          </button>
        ))}
      </div>
      {(board === "xp" || board === "teams") && (
        <div className="mt-3 flex gap-1 rounded-2xl border border-white/10 bg-white/[0.03] p-1 sm:w-fit">
          {PERIODS.map((p) => (
            <button key={p.id} type="button" onClick={() => setPeriod(p.id)} className={clsx("flex-1 rounded-xl px-4 py-1.5 text-sm font-semibold transition", period === p.id ? "bg-white/10 text-white" : "text-white/55 hover:text-white")}>
              {p.label}
            </button>
          ))}
        </div>
      )}

      <div className="mt-6">
        {!data && !error && <div className="skeleton h-96" aria-label="Chargement du classement" />}
        {error && <p role="alert" className="rounded-2xl border border-rose-400/30 p-4 text-rose-200">{error}</p>}

        {xp && (
          <>
            {xp.rows.length >= 3 && (
              <div className="mb-6 grid grid-cols-3 items-end gap-3">
                {[xp.rows[1], xp.rows[0], xp.rows[2]].map((r, i) => (
                  <motion.div key={`podium-${i}`} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: [0.15, 0, 0.3][i] }} className={clsx("glass flex flex-col items-center p-4 text-center", i === 1 && "border-amber-400/40 pb-8")}>
                    {i === 1 && <Crown size={22} className="mb-1 text-amber-300" />}
                    <Avatar emoji={r.avatar} frame={r.frame ? `frame-${r.frame}` : null} size={i === 1 ? 72 : 56} />
                    <p className="mt-2 max-w-full truncate font-semibold">{r.name}</p>
                    <p className="text-xs text-white/50">Niv. {r.level}</p>
                    <p className="mt-1 font-display text-lg font-bold">{r.xp} XP</p>
                    <p className="text-2xl">{["🥈", "🥇", "🥉"][i]}</p>
                  </motion.div>
                ))}
              </div>
            )}
            {xp.rows.length === 0 ? (
              <EmptyState emoji="🌱" title="Aucune activité sur cette période" text="Terminez une étape ou un entraînement pour ouvrir le classement." />
            ) : (
              <div className="glass divide-y divide-white/5 overflow-hidden">
                {xp.rows.map((r, i) => (
                  <XpLine key={`xp-${i}-${r.rank}`} row={r} />
                ))}
                {xp.me && !xp.rows.some((r) => r.isMe) && (
                  <>
                    <div className="py-1 text-center text-xs text-white/30">···</div>
                    <XpLine row={xp.me} />
                  </>
                )}
              </div>
            )}
          </>
        )}

        {teams && (
          <>
            {!teams.myTeam && (
              <p className="mb-4 rounded-2xl border border-sky-400/25 bg-sky-500/[0.07] p-4 text-sm">
                <Users size={15} className="mr-1 inline text-sky-300" /> Renseignez votre équipe depuis votre{" "}
                <Link href="/profile" className="font-semibold underline">
                  profil
                </Link>{" "}
                pour la faire figurer ici.
              </p>
            )}
            {teams.rows.length === 0 ? (
              <EmptyState emoji="🤝" title="Aucune équipe classée" text="Les équipes apparaissent dès qu'un membre gagne de l'XP." />
            ) : (
              <div className="glass divide-y divide-white/5 overflow-hidden">
                {teams.rows.map((t, i) => (
                  <div key={`team-${i}-${t.team}`}  className={clsx("flex items-center gap-3 px-4 py-3", t.isMine && "bg-violet-500/10")}>
                    <span className="w-8 text-center font-display font-bold text-white/55 tabular-nums">{t.rank <= 3 ? ["🥇", "🥈", "🥉"][t.rank - 1] : t.rank}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{t.team}</span>
                      <span className="text-xs text-white/50">
                        {t.members} membre{t.members > 1 ? "s" : ""} actif{t.members > 1 ? "s" : ""} · moyenne {t.average} XP
                      </span>
                    </span>
                    <span className="font-display font-bold tabular-nums">{t.xp} XP</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {rows &&
          (rows.length === 0 ? (
            <EmptyState emoji="🏁" title="Pas encore de classement" text="Soyez le premier à vous y inscrire !" />
          ) : (
            <div className="glass divide-y divide-white/5 overflow-hidden">
              {rows.map((r, i) => (
                <div key={`${board}-${i}-${r.rank}`}  className={clsx("flex items-center gap-3 px-4 py-3", r.isMe && "bg-violet-500/10")}>
                  <span className="w-8 text-center font-display font-bold text-white/55 tabular-nums">{r.rank <= 3 ? ["🥇", "🥈", "🥉"][r.rank - 1] : r.rank}</span>
                  <span className="text-2xl">{r.avatar}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span>
                  {board === "daily" && <span className="text-xs text-white/50">{r.correct} bonnes réponses</span>}
                  {board === "table" && (
                    <span className="text-xs text-white/50">
                      {r.wins} victoire{(r.wins ?? 0) > 1 ? "s" : ""} / {r.games} partie{(r.games ?? 0) > 1 ? "s" : ""}
                    </span>
                  )}
                  <span className="font-display font-bold tabular-nums">{board === "cards" ? `${r.mastered ?? 0} maîtrisées · ${r.owned} cartes` : `${r.score} pts`}</span>
                </div>
              ))}
            </div>
          ))}

        {season && <SeasonBoard data={season} />}

        {thronesData?.special && (
          <div className="mb-6">
            <p className="mb-3 font-display font-bold">⏳ Trônes éphémères</p>
            <SpecialThronesPanel data={thronesData.special} showRewards={false} />
          </div>
        )}

        {thrones && (
          <div className="grid gap-4 sm:grid-cols-2">
            {thrones.map((t) => (
              <Link key={`throne-${t.key}`} href={`/arena/challenge/${t.challengeId}`} className="glass flex items-center gap-4 p-4 transition hover:border-amber-400/40">
                <ThroneArt size={64} vacant={!t.holder} />
                <span className="min-w-0 flex-1">
                  <span className="block font-display font-bold">
                    {t.emoji} {t.label}
                  </span>
                  {t.holder ? (
                    <span className="block text-sm">
                      {t.holder.avatar} {t.holder.name} · {t.score} pts
                    </span>
                  ) : (
                    <span className="block text-sm text-white/50">Trône vacant</span>
                  )}
                </span>
                {t.holder && (
                  <span className="flex items-center gap-1 text-sm text-white/60">
                    <Shield size={14} /> {t.defenses}
                  </span>
                )}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
