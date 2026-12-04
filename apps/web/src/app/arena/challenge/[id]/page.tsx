"use client";

import clsx from "clsx";
import { ArrowLeft, ArrowRight, Copy, Crown, Hourglass, Shield, Timer, Trophy } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { ThroneArt } from "@/components/arena/Art";
import { QuestionCard, TimerBar, useCountdown } from "@/components/arena/QuestionCard";
import { useApp } from "@/components/Providers";
import { Countdown } from "@/components/ui/Countdown";
import { RewardBurst } from "@/components/ui/RewardBurst";
import { v1 } from "@/lib/client/api";
import { appPath } from "@/lib/paths";
import { celebrate } from "@/lib/client/confetti";
import { spotlight } from "@/lib/client/spotlight";
import { formatDate, LEVEL_META } from "@/lib/client/labels";
import { play } from "@/lib/client/sound";
import type { PublicQuestion } from "@arena/domain/arena/meta";
import type { Level, PracticeReward } from "@arena/domain/schemas";

interface ChallengeView {
  id: string;
  kind: "daily" | "throne" | "custom";
  title: string;
  categoryLabel: string;
  level: Level;
  questionCount: number;
  code: string | null;
  creatorName: string | null;
  expiresAt: string | null;
  questionSeconds: number;
  attempt: { status: "none" | "playing" | "finished"; index: number; score: number; answers: { correct: boolean; points: number }[] };
  throne: { holder: { name: string; avatar: string } | null; score: number; defenses: number; since: string | null; kind?: "classic" | "daily" | "season"; label?: string; endsAt?: string | null; ended?: boolean } | null;
  isThroneCurrent: boolean;
  leaderboard: { rank: number; name: string; avatar: string; score: number; correct: number; isMe: boolean }[];
}
interface NextQuestion {
  index: number;
  total: number;
  question: PublicQuestion;
  deadline: number;
  serverNow: number;
  removed: number[];
  score: number;
}
interface AnswerResult {
  correct: boolean;
  timeout: boolean;
  points: number;
  answer: number;
  explanation: string;
  score: number;
  finished: boolean;
  reward: PracticeReward | null;
  throneTaken: boolean;
}

const KIND_META = {
  daily: { label: "Défi du jour", emoji: "📅" },
  throne: { label: "Le Trône", emoji: "👑" },
  custom: { label: "Défi entre collègues", emoji: "🤝" },
};

export default function ChallengePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { toast, economy, refreshUser } = useApp();
  const [view, setView] = useState<ChallengeView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState<NextQuestion | null>(null);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [final, setFinal] = useState<AnswerResult | null>(null);
  const [history, setHistory] = useState<boolean[]>([]);
  const sending = useRef(false);

  const load = useCallback(async () => {
    try {
      const v = await v1<ChallengeView>(`/challenges/${id}`);
      setView(v);
      setHistory(v.attempt.answers.map((a) => a.correct));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const next = useCallback(async () => {
    try {
      const q = await v1<NextQuestion>(`/challenges/${id}/next`, { method: "POST" });
      setOffset(q.serverNow - Date.now());
      setCurrent(q);
      setSelected(null);
      setResult(null);
    } catch (e) {
      toast((e as Error).message, "error");
      void load();
    }
  }, [id, toast, load]);

  const remaining = useCountdown(current && !result ? current.deadline : null, offset);

  const submit = useCallback(
    async (choice: number | null) => {
      if (!current || result || sending.current) return;
      sending.current = true;
      setSelected(choice);
      try {
        const res = await v1<AnswerResult>(`/challenges/${id}/answers`, { method: "POST", json: { index: current.index, choice } });
        setResult(res);
        setHistory((h) => [...h, res.correct]);
        play(res.correct ? "correct" : "wrong");
        if (res.finished) {
          setFinal(res);
          if (res.throneTaken) {
            play("levelup");
            celebrate("epic");
            spotlight({ icon: "👑", eyebrow: "Trône conquis", title: "Vous êtes champion !", subtitle: "Gardez votre place pour remporter les récompenses du trône.", tone: "gold" });
          }
        }
      } catch (e) {
        toast((e as Error).message, "error");
      } finally {
        sending.current = false;
      }
    },
    [current, result, id, toast],
  );

  useEffect(() => {
    if (current && !result && remaining === 0 && Date.now() + offset >= current.deadline) void submit(null);
  }, [current, result, remaining, offset, submit]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && result && !result.finished) void next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [result, next]);

  const joker = async () => {
    try {
      const { removed } = await v1<{ removed: number[] }>(`/challenges/${id}/joker`, { method: "POST" });
      setCurrent((c) => (c ? { ...c, removed } : c));
      void refreshUser();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="text-5xl">🏁</p>
        <p className="mt-3 font-display text-xl font-bold">{error}</p>
        <Link href="/arena" className="btn-secondary mt-6">
          <ArrowLeft size={16} /> Retour à l&apos;arène
        </Link>
      </div>
    );
  }
  if (!view) return <div className="mx-auto max-w-4xl px-4 py-10"><div className="skeleton h-96" /></div>;

  const meta = KIND_META[view.kind];
  const jokers = economy?.inventory["joker-5050"] ?? 0;
  const playing = !!current && !final;
  const throneEnded = !!view.throne?.ended;
  const canPlay = view.attempt.status !== "finished" && view.isThroneCurrent && !throneEnded && !final;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link href="/arena" className="inline-flex items-center gap-1.5 text-sm text-white/55 hover:text-white">
        <ArrowLeft size={15} /> Arène
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <span className="text-4xl">{meta.emoji}</span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold tracking-[0.2em] text-amber-300 uppercase">{meta.label}</p>
          <h1 className="font-display text-2xl font-bold sm:text-3xl">{view.title}</h1>
        </div>
        <span className="chip border-white/10 bg-white/5">{view.categoryLabel}</span>
        <span className="chip border-white/10 bg-white/5">
          {LEVEL_META[view.level].emoji} {LEVEL_META[view.level].label}
        </span>
      </div>

      {playing && current ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_240px]">
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
              <span className="font-semibold">
                Question {current.index + 1}/{current.total}
              </span>
              <div className="flex gap-1">
                {Array.from({ length: current.total }, (_, i) => (
                  <span key={i} className={clsx("h-2 w-5 rounded-full", i < history.length ? (history[i] ? "bg-emerald-400" : "bg-rose-400") : i === current.index ? "bg-white/50" : "bg-white/10")} />
                ))}
              </div>
              <span className="ml-auto font-display font-bold tabular-nums">{result?.score ?? current.score} pts</span>
            </div>
            {!result && <TimerBar remainingMs={remaining} totalMs={view.questionSeconds * 1000} />}
            <div className="mt-4">
              <QuestionCard question={current.question} selected={selected} disabled={!!result || sending.current} removed={current.removed} reveal={result ? { answer: result.answer } : null} onSelect={(c) => void submit(c)} />
            </div>
            <AnimatePresence>
              {result && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={clsx("mt-4 rounded-2xl border p-4", result.correct ? "border-emerald-400/40 bg-emerald-500/10" : "border-rose-400/40 bg-rose-500/10")}>
                  <p className="font-display text-lg font-bold">{result.correct ? `Bonne réponse ! +${result.points} points` : result.timeout ? "⏰ Temps écoulé." : "Mauvaise réponse."}</p>
                  <p className="mt-1 text-sm text-white/75">{result.explanation}</p>
                  {!result.finished && (
                    <button type="button" onClick={() => void next()} className="btn-primary mt-4 w-full">
                      Question suivante (Entrée) <ArrowRight size={16} />
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <aside className="space-y-3">
            <div className="glass p-4 text-sm">
              <p className="flex items-center gap-2 font-semibold">
                <Timer size={15} /> {view.questionSeconds} s par question
              </p>
              <p className="mt-1 text-xs text-white/50">Bonus de rapidité jusqu&apos;à +500 points. Dernière question : points doublés.</p>
            </div>
            <button type="button" onClick={joker} disabled={!!result || jokers === 0 || current.removed.length > 0} className="glass flex w-full items-center gap-3 p-4 text-left transition enabled:hover:border-violet-400/40 disabled:opacity-50">
              <span className="text-2xl">🎭</span>
              <span>
                <span className="block text-sm font-semibold">Joker 50/50</span>
                <span className="block text-xs text-white/50">{jokers > 0 ? `${jokers} disponible${jokers > 1 ? "s" : ""}` : "Disponible en boutique"}</span>
              </span>
            </button>
          </aside>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-6">
            {final ? (
              <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="glass-strong p-6 text-center sm:p-8">
                {final.throneTaken && (
                  <div className="mb-4 flex flex-col items-center">
                    <ThroneArt size={120} />
                    <p className="font-display text-2xl font-bold text-amber-200">Vous prenez le Trône !</p>
                    <p className="text-sm text-white/60">Votre nom est désormais affiché. À vous de le défendre.</p>
                  </div>
                )}
                <p className="text-sm text-white/55">Score final</p>
                <p className="font-display text-6xl font-bold tabular-nums">{final.score}</p>
                <p className="mt-1 text-white/60">
                  {history.filter(Boolean).length}/{view.questionCount} bonnes réponses
                </p>
                {view.kind === "throne" && !final.throneTaken && <p className="mt-3 text-sm text-white/60">Le champion conserve son trône pour cette fois : il gagne une défense.</p>}
                {final.reward && (
                  <div className="mt-6 text-left">
                    <RewardBurst reward={final.reward} />
                  </div>
                )}
                <button type="button" onClick={() => { setFinal(null); setCurrent(null); void load(); }} className="btn-secondary mt-6">
                  <Trophy size={16} /> Voir le classement
                </button>
              </motion.div>
            ) : (
              <div className="glass-strong p-6 sm:p-8">
                {view.kind === "throne" && view.throne && (
                  <div className="mb-6 flex flex-wrap items-center gap-5">
                    <ThroneArt size={110} vacant={!view.throne.holder} />
                    <div>
                      {view.throne.holder ? (
                        <>
                          <p className="text-sm text-white/55">Champion·ne en place</p>
                          <p className="flex items-center gap-2 font-display text-2xl font-bold">
                            <span>{view.throne.holder.avatar}</span> {view.throne.holder.name}
                          </p>
                          <p className="mt-1 flex flex-wrap gap-3 text-sm text-white/60">
                            <span>
                              <Crown size={13} className="inline text-amber-300" /> {view.throne.score} points à battre
                            </span>
                            <span>
                              <Shield size={13} className="inline" /> {view.throne.defenses} défense{view.throne.defenses > 1 ? "s" : ""}
                            </span>
                            {view.throne.since && <span>depuis le {formatDate(view.throne.since)}</span>}
                          </p>
                        </>
                      ) : (
                        <>
                          <p className="font-display text-2xl font-bold">Trône vacant</p>
                          <p className="text-sm text-white/60">Terminez le défi pour devenir le premier champion.</p>
                        </>
                      )}
                    </div>
                  </div>
                )}
                {view.throne?.endsAt && (
                  <p className={clsx("mb-5 flex items-center gap-2 rounded-2xl p-3 text-sm", throneEnded ? "bg-white/5 text-white/60" : "bg-fuchsia-500/10 text-fuchsia-100")}>
                    <Hourglass size={15} />
                    {throneEnded ? (
                      "Ce règne est terminé : la récompense a été remise au champion. Un nouveau trône vous attend dans l'arène."
                    ) : (
                      <span>
                        {view.throne.label ?? "Trône éphémère"} · fin du règne dans <Countdown to={view.throne.endsAt} className="font-semibold tabular-nums" />. Le champion en place à la fin remporte une récompense aléatoire.
                      </span>
                    )}
                  </p>
                )}
                <ul className="grid gap-3 text-sm sm:grid-cols-3">
                  <li className="rounded-2xl bg-white/5 p-3">
                    <p className="font-display text-2xl font-bold">{view.questionCount}</p>
                    <p className="text-white/55">questions</p>
                  </li>
                  <li className="rounded-2xl bg-white/5 p-3">
                    <p className="font-display text-2xl font-bold">{view.questionSeconds} s</p>
                    <p className="text-white/55">par question</p>
                  </li>
                  <li className="rounded-2xl bg-white/5 p-3">
                    <p className="font-display text-2xl font-bold">1</p>
                    <p className="text-white/55">seule tentative</p>
                  </li>
                </ul>
                {(view.kind === "throne" || view.kind === "custom") && (
                  <p className="mt-4 text-sm text-white/60">
                    {view.kind === "throne"
                      ? "Une série renouvelée pour chaque challenger, au même niveau de difficulté. Les questions restent les mêmes si vous rechargez votre tentative."
                      : "Une série renouvelée à la création du défi, puis identique pour tous les collègues : mêmes questions, mêmes chances. Les jokers offensifs sont réservés aux salles en direct."}
                  </p>
                )}
                {view.kind === "custom" && (
                  <div className="mt-5 flex flex-wrap items-center gap-3 text-sm text-white/60">
                    {view.creatorName && <span>Proposé par {view.creatorName}</span>}
                    {view.expiresAt && <span>· expire le {formatDate(view.expiresAt)}</span>}
                    {view.code && (
                      <button type="button" className="chip border-white/10 bg-white/5 font-mono" onClick={() => navigator.clipboard.writeText(`${window.location.origin}${appPath(`/arena/challenge/${view.id}`)}`).then(() => toast("Lien copié.", "success"))}>
                        {view.code} <Copy size={11} />
                      </button>
                    )}
                  </div>
                )}
                {!view.isThroneCurrent && <p className="mt-5 rounded-2xl bg-amber-500/10 p-3 text-sm text-amber-200">Ce trône a changé de champion : un nouveau défi est disponible depuis l&apos;arène.</p>}
                {view.attempt.status === "finished" ? (
                  <p className="mt-6 rounded-2xl bg-white/5 p-4 text-center">
                    Vous avez déjà joué ce défi : <strong>{view.attempt.score} points</strong>.
                  </p>
                ) : (
                  canPlay && (
                    <button type="button" onClick={() => void next()} className="btn-primary mt-6 w-full py-4 text-lg">
                      {view.attempt.status === "playing" ? "Reprendre" : "Commencer"} <ArrowRight size={18} />
                    </button>
                  )
                )}
              </div>
            )}
          </div>
          <aside className="glass h-fit p-5">
            <p className="flex items-center gap-2 font-display font-bold">
              <Trophy size={17} className="text-amber-300" /> Classement
            </p>
            {view.leaderboard.length > 0 ? (
              <ol className="mt-3 space-y-1.5">
                {view.leaderboard.slice(0, 15).map((r) => (
                  <li key={r.rank} className={clsx("flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm", r.isMe && "bg-violet-500/15")}>
                    <span className="w-6 text-center font-bold tabular-nums">{r.rank <= 3 ? ["🥇", "🥈", "🥉"][r.rank - 1] : r.rank}</span>
                    <span className="text-lg">{r.avatar}</span>
                    <span className="min-w-0 flex-1 truncate">{r.name}</span>
                    <span className="text-xs text-white/45">{r.correct}✓</span>
                    <span className="font-semibold tabular-nums">{r.score}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-sm text-white/50">Personne n&apos;a encore terminé ce défi. Soyez le premier !</p>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
