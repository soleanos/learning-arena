"use client";

import clsx from "clsx";
import { ArrowLeft, Copy, Crown, Play, Users } from "lucide-react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import Link from "next/link";
import { use, useCallback, useEffect, useRef, useState } from "react";
import { QuestionCard, TimerBar, useCountdown } from "@/components/arena/QuestionCard";
import { useApp } from "@/components/Providers";
import { RewardBurst } from "@/components/ui/RewardBurst";
import { v1 } from "@/lib/client/api";
import { appPath } from "@/lib/paths";
import { celebrate } from "@/lib/client/confetti";
import { LEVEL_META } from "@/lib/client/labels";
import { play } from "@/lib/client/sound";
import type { PublicQuestion } from "@arena/domain/arena/meta";
import type { Level, PracticeReward } from "@arena/domain/schemas";

interface RoomView {
  code: string;
  isHost: boolean;
  hostName: string;
  categoryLabel: string;
  level: Level;
  phase: "lobby" | "countdown" | "question" | "reveal" | "finished";
  index: number;
  total: number;
  endsAt: number | null;
  serverNow: number;
  question: PublicQuestion | null;
  reveal: { answer: number; explanation: string; distribution: number[] } | null;
  players: { key: string; name: string; avatar: string; score: number; answered: boolean; lastCorrect: boolean | null; isMe: boolean; rank: number; shielded: boolean; attacked: boolean }[];
  me: { joined: boolean; score: number; answered: boolean; choice: number | null; lastPoints: number | null; rank: number | null; jokers: Record<"freeze" | "slow" | "shield", boolean>; effect: { kind: "freeze" | "slow"; until: number; from: string } | null; shielded: boolean };
  reward: PracticeReward | null;
}

const QUESTION_MS = 20_000;

function Podium({ players }: { players: RoomView["players"] }) {
  const order = [players[1], players[0], players[2]];
  const heights = ["h-28", "h-40", "h-20"];
  const medals = ["🥈", "🥇", "🥉"];
  return (
    <div className="flex items-end justify-center gap-3 sm:gap-5">
      {order.map((p, i) =>
        p ? (
          <motion.div key={p.key} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: [0.4, 0.9, 0.1][i], type: "spring" }} className="flex w-24 flex-col items-center sm:w-32">
            {i === 1 && <Crown className="mb-1 text-amber-300" size={26} />}
            <span className="text-4xl sm:text-5xl">{p.avatar}</span>
            <span className={clsx("mt-1 max-w-full truncate text-sm font-semibold", p.isMe && "text-violet-200")}>{p.name}</span>
            <span className="text-xs text-white/55 tabular-nums">{p.score} pts</span>
            <div className={clsx("mt-2 grid w-full place-items-center rounded-t-2xl bg-gradient-to-b text-3xl", heights[i], i === 1 ? "from-amber-400/40 to-amber-600/10" : i === 0 ? "from-slate-300/30 to-slate-500/10" : "from-orange-400/30 to-orange-700/10")}>{medals[i]}</div>
          </motion.div>
        ) : (
          <div key={i} className="w-24 sm:w-32" />
        ),
      )}
    </div>
  );
}

export default function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = use(params);
  const { toast } = useApp();
  const [view, setView] = useState<RoomView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const [pending, setPending] = useState<number | null>(null);
  const [target, setTarget] = useState("");
  const [usingJoker, setUsingJoker] = useState(false);
  const [reward, setReward] = useState<PracticeReward | null>(null);
  const joining = useRef(false);
  const inflight = useRef(false);
  const lastPhase = useRef<string | null>(null);
  const action = useRef(false);
  const lastSnapshot = useRef(0);

  const apply = useCallback((v: RoomView) => {
    if (v.serverNow < lastSnapshot.current) return;
    lastSnapshot.current = v.serverNow;
    setOffset(v.serverNow - Date.now());
    setView(v);
    if (v.reward) setReward(v.reward);
  }, []);

  const poll = useCallback(async () => {
    if (inflight.current) return;
    inflight.current = true;
    try {
      const v = await v1<RoomView>(`/rooms/${code}`);
      apply(v);
      if (!v.me.joined && v.phase !== "finished" && !joining.current) {
        joining.current = true;
        apply(await v1<RoomView>(`/rooms/${code}/join`, { method: "POST" }));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      inflight.current = false;
    }
  }, [code, apply]);

  useEffect(() => {
    void poll();
    const t = setInterval(() => {
      if (lastPhase.current !== "finished") void poll();
    }, 1000);
    return () => clearInterval(t);
  }, [poll]);

  useEffect(() => {
    if (!view || view.phase === lastPhase.current) return;
    const previous = lastPhase.current;
    lastPhase.current = view.phase;
    if (view.phase === "question") setPending(null);
    if (view.phase === "reveal" && previous === "question") play(view.me.choice !== null && view.me.choice === view.reveal?.answer ? "correct" : "wrong");
    if (view.phase === "finished" && view.me.rank === 1 && view.players.length > 1) {
      play("win");
      celebrate("big");
    }
  }, [view]);

  const remaining = useCountdown(view?.endsAt ?? null, offset);
  const effectRemaining = useCountdown(view?.phase === "question" ? view.me.effect?.until ?? null : null, offset);
  const frozen = view?.me.effect?.kind === "freeze" && effectRemaining > 0;

  const answer = useCallback(
    async (choice: number) => {
      if (!view || view.phase !== "question" || view.me.answered || pending !== null || action.current || frozen) return;
      action.current = true;
      setPending(choice);
      play("click");
      try {
        apply(await v1<RoomView>(`/rooms/${code}/answers`, { method: "POST", json: { index: view.index, choice } }));
      } catch (e) {
        setPending(null);
        toast((e as Error).message, "error");
        void poll();
      } finally {
        action.current = false;
      }
    },
    [view, pending, code, apply, toast, frozen, poll],
  );

  const joker = async (kind: "freeze" | "slow" | "shield") => {
    if (!view || action.current) return;
    action.current = true;
    setUsingJoker(true);
    try {
      apply(await v1<RoomView>(`/rooms/${code}/jokers`, { method: "POST", json: { index: view.index, kind, ...(kind !== "shield" ? { target } : {}) } }));
      toast(kind === "shield" ? "Bouclier activé !" : "Joker envoyé !", "success");
    } catch (e) {
      toast((e as Error).message, "error");
      void poll();
    } finally {
      action.current = false;
      setUsingJoker(false);
    }
  };

  const start = async () => {
    try {
      apply(await v1<RoomView>(`/rooms/${code}/start`, { method: "POST" }));
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  if (error && !view) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="text-5xl">🚪</p>
        <p className="mt-3 font-display text-xl font-bold">{error}</p>
        <Link href="/arena" className="btn-secondary mt-6">
          <ArrowLeft size={16} /> Retour à l&apos;arène
        </Link>
      </div>
    );
  }
  if (!view) return <div className="mx-auto max-w-4xl px-4 py-10"><div className="skeleton h-96" /></div>;

  const answeredCount = view.players.filter((p) => p.answered).length;
  const shareUrl = typeof window !== "undefined" ? `${window.location.origin}${appPath(`/arena/room/${view.code}`)}` : "";

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/arena" className="inline-flex items-center gap-1.5 text-sm text-white/55 hover:text-white">
          <ArrowLeft size={15} /> Arène
        </Link>
        <span className="chip border-white/10 bg-white/5">{view.categoryLabel}</span>
        <span className="chip border-white/10 bg-white/5">
          {LEVEL_META[view.level].emoji} {LEVEL_META[view.level].label}
        </span>
        <span className="chip border-white/10 bg-white/5">
          <Users size={12} /> {view.players.length}
        </span>
        <span className="ml-auto font-mono text-sm text-white/50">
          Salle <strong className="text-white">{view.code}</strong>
        </span>
      </div>

      <AnimatePresence mode="wait">
        {view.phase === "lobby" && (
          <motion.div key="lobby" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="glass-strong mt-6 p-6 text-center sm:p-10">
            <p className="text-sm text-white/55">Code de la salle</p>
            <p className="mt-1 font-mono text-5xl font-bold tracking-[0.35em] sm:text-6xl">{view.code}</p>
            <button type="button" onClick={() => navigator.clipboard.writeText(shareUrl).then(() => toast("Lien copié.", "success"))} className="btn-secondary mt-4 py-2 text-sm">
              <Copy size={14} /> Copier le lien d&apos;invitation
            </button>
            <p className="mx-auto mt-5 max-w-lg text-sm text-white/60">Trois jokers gratuits : gel de 3 secondes, bonus de vitesse adverse divisé par deux, et bouclier pour une question. Un usage chacun par partie, une seule attaque reçue par question. Le bouclier dissipe aussi une attaque en cours.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <AnimatePresence>
                {view.players.map((p) => (
                  <motion.div key={p.key} initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={clsx("flex items-center gap-2 rounded-2xl border px-3 py-2", p.isMe ? "border-violet-400/50 bg-violet-500/15" : "border-white/10 bg-white/5")}>
                    <span className="text-2xl">{p.avatar}</span>
                    <span className="text-sm font-semibold">{p.name}</span>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
            {view.isHost ? (
              <button type="button" onClick={start} className="btn-primary mt-8 px-10 py-4 text-lg">
                <Play size={20} /> Lancer la partie
              </button>
            ) : (
              <p className="mt-8 text-white/60">
                En attente du lancement par <strong>{view.hostName}</strong>
                <motion.span animate={{ opacity: [0.2, 1, 0.2] }} transition={{ repeat: Infinity, duration: 1.4 }}>
                  …
                </motion.span>
              </p>
            )}
          </motion.div>
        )}

        {view.phase === "countdown" && (
          <motion.div key="countdown" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="grid min-h-[50vh] place-items-center">
            <motion.p key={Math.ceil(remaining / 1000)} initial={{ scale: 2.2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="font-display text-[9rem] leading-none font-bold text-gradient">
              {Math.max(1, Math.ceil(remaining / 1000))}
            </motion.p>
          </motion.div>
        )}

        {(view.phase === "question" || view.phase === "reveal") && view.question && (
          <motion.div key={`q-${view.index}`} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} className="mt-6 grid gap-6 lg:grid-cols-[1fr_260px]">
            <div>
              <div className="mb-3 flex items-center justify-between text-sm">
                <span className="font-semibold">
                  Question {view.index + 1}/{view.total}
                  {view.index === view.total - 1 && <span className="ml-2 chip border-amber-400/50 bg-amber-500/15 text-amber-200">Points doublés</span>}
                </span>
                <span className="text-white/55">
                  {answeredCount}/{view.players.length} réponse{answeredCount > 1 ? "s" : ""}
                </span>
              </div>
              {view.phase === "question" && <TimerBar remainingMs={remaining} totalMs={QUESTION_MS} />}
              {view.phase === "question" && (
                <div className="glass mt-4 space-y-3 p-4">
                  <p className="text-sm font-semibold">Jokers · un usage chacun par partie</p>
                  <div className="flex flex-wrap gap-2">
                    <label className="min-w-0 flex-1 text-sm">
                      <span className="sr-only">Adversaire à cibler</span>
                      <select aria-label="Adversaire à cibler" value={target} onChange={(e) => setTarget(e.target.value)} onKeyDown={(e) => e.stopPropagation()} disabled={usingJoker || view.me.answered} className="input w-full">
                        <option value="">Choisir un adversaire</option>
                        {view.players.filter((p) => !p.isMe).map((p) => (
                          <option key={p.key} value={p.key} disabled={p.answered || p.shielded || p.attacked}>{p.name}{p.shielded ? " · protégé" : p.answered ? " · a répondu" : p.attacked ? " · déjà attaqué" : ""}</option>
                        ))}
                      </select>
                    </label>
                    <button type="button" className="btn-secondary text-sm" disabled={!view.me.jokers.freeze || !target || usingJoker || view.me.answered || remaining <= 3000 || pending !== null} onClick={() => void joker("freeze")}>Gel 3 s{!view.me.jokers.freeze && " · utilisé"}</button>
                    <button type="button" className="btn-secondary text-sm" disabled={!view.me.jokers.slow || !target || usingJoker || view.me.answered || remaining <= 3000 || pending !== null} onClick={() => void joker("slow")}>Ralentir{!view.me.jokers.slow && " · utilisé"}</button>
                    <button type="button" className="btn-secondary text-sm" disabled={!view.me.jokers.shield || usingJoker || view.me.answered || pending !== null} onClick={() => void joker("shield")}>Bouclier{!view.me.jokers.shield && " · utilisé"}</button>
                  </div>
                  <div aria-live="polite" className="text-sm text-white/75">
                    {view.me.shielded ? "Bouclier actif : vous êtes protégé jusqu’à la fin de cette question." : frozen ? `Gel lancé par ${view.me.effect?.from} : encore ${Math.ceil(effectRemaining / 1000)} s. Votre bouclier peut vous libérer !` : view.me.effect?.kind === "slow" ? `${view.me.effect.from} vous ralentit : seul votre bonus de vitesse est divisé par deux sur cette question.` : "Ciblez un adversaire avant de répondre. Les attaques ne se cumulent pas."}
                  </div>
                </div>
              )}
              <div className="mt-4">
                <QuestionCard question={view.question} selected={view.me.choice ?? pending} disabled={view.phase !== "question" || view.me.answered || pending !== null || usingJoker || frozen} reveal={view.reveal} onSelect={answer} />
              </div>
              {view.phase === "question" && (view.me.answered || pending !== null) && <p className="mt-4 text-center text-sm text-white/60">Réponse enregistrée. Patientez jusqu&apos;à la fin du chrono…</p>}
              {view.phase === "reveal" && view.reveal && (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={clsx("mt-4 rounded-2xl border p-4", view.me.lastPoints ? "border-emerald-400/40 bg-emerald-500/10" : "border-rose-400/40 bg-rose-500/10")}>
                  <p className="font-display text-lg font-bold">{view.me.lastPoints ? `Bonne réponse ! +${view.me.lastPoints} points` : view.me.choice === null ? "Pas de réponse cette fois." : "Mauvaise réponse."}</p>
                  <p className="mt-1 text-sm text-white/75">{view.reveal.explanation}</p>
                </motion.div>
              )}
            </div>
            <aside className="glass h-fit p-4">
              <p className="mb-3 font-display font-bold">Classement</p>
              <LayoutGroup>
                <ul className="space-y-1.5">
                  {view.players.slice(0, 8).map((p) => (
                    <motion.li layout key={p.key} className={clsx("flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm", p.isMe && "bg-violet-500/15")}>
                      <span className="w-5 text-center font-bold text-white/50 tabular-nums">{p.rank}</span>
                      <span className="text-lg">{p.avatar}</span>
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      {view.phase === "question" && p.answered && <span className="text-xs text-emerald-300">✓</span>}
                      {view.phase === "reveal" && p.lastCorrect !== null && <span className="text-xs">{p.lastCorrect ? "✅" : "❌"}</span>}
                      <span className="font-semibold tabular-nums">{p.score}</span>
                    </motion.li>
                  ))}
                </ul>
              </LayoutGroup>
            </aside>
          </motion.div>
        )}

        {view.phase === "finished" && (
          <motion.div key="finished" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="mt-8 space-y-6">
            <div className="glass-strong p-6 sm:p-10">
              <h1 className="text-center font-display text-3xl font-bold">Partie terminée</h1>
              <p className="mt-1 text-center text-white/55">{view.me.rank ? `Vous terminez ${view.me.rank === 1 ? "1er·e" : `${view.me.rank}e`} sur ${view.players.length} avec ${view.me.score} points.` : "Classement final"}</p>
              <div className="mt-8">
                <Podium players={view.players} />
              </div>
            </div>
            {reward && <RewardBurst reward={reward} />}
            {view.players.length > 3 && (
              <div className="glass divide-y divide-white/5">
                {view.players.slice(3).map((p) => (
                  <div key={p.key} className={clsx("flex items-center gap-3 px-5 py-2.5", p.isMe && "bg-violet-500/10")}>
                    <span className="w-6 font-bold text-white/50 tabular-nums">{p.rank}</span>
                    <span className="text-xl">{p.avatar}</span>
                    <span className="flex-1">{p.name}</span>
                    <span className="font-semibold tabular-nums">{p.score}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-center gap-2">
              <Link href="/arena" className="btn-primary">
                Retour à l&apos;arène
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
