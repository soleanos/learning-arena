"use client";

import clsx from "clsx";
import { ArrowLeft, RotateCcw, Swords } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { CardBack, ConceptCardView } from "@/components/cards/ConceptCard";
import { useApp } from "@/components/Providers";
import { RewardBurst } from "@/components/ui/RewardBurst";
import { v1 } from "@/lib/client/api";
import { celebrate } from "@/lib/client/confetti";
import { play } from "@/lib/client/sound";
import { STAT_LABELS, type ConceptCard, type StatKey } from "@arena/domain/cards/catalog";
import type { PracticeReward } from "@arena/domain/schemas";

interface Round {
  playerCard: string;
  botCard: string;
  stat: StatKey;
  chooser: "player" | "bot";
  winner: "player" | "bot" | "tie";
  playerCardData: ConceptCard;
  botCardData: ConceptCard;
}
interface BattleView {
  id: string;
  round: number;
  totalRounds: number;
  playerTurn: boolean;
  currentCard: ConceptCard | null;
  rounds: Round[];
  score: { player: number; bot: number };
  finished: boolean;
  outcome: "victory" | "defeat" | "draw" | null;
  reward: PracticeReward | null;
}

export default function BattlePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { toast } = useApp();
  const [view, setView] = useState<BattleView | null>(null);
  const [revealed, setRevealed] = useState<Round | null>(null);
  const [busy, setBusy] = useState(false);
  const [reward, setReward] = useState<PracticeReward | null>(null);

  useEffect(() => {
    v1<BattleView>(`/cards/battles/${id}`)
      .then(setView)
      .catch((e: Error) => toast(e.message, "error"));
  }, [id, toast]);

  const playRound = async (stat: StatKey | null) => {
    if (!view || busy || view.finished) return;
    setBusy(true);
    try {
      const v = await v1<BattleView>(`/cards/battles/${id}/play`, { method: "POST", json: { stat } });
      const last = v.rounds[v.rounds.length - 1];
      setRevealed(last);
      play(last.winner === "player" ? "correct" : last.winner === "bot" ? "wrong" : "flip");
      setView(v);
      if (v.reward) setReward(v.reward);
      if (v.finished && v.outcome === "victory") {
        play("win");
        celebrate("big");
      }
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const rematch = async () => {
    try {
      const { id: next } = await v1<{ id: string }>("/cards/battles", { method: "POST", json: {} });
      router.push(`/cards/battle/${next}`);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  if (!view) return <div className="mx-auto max-w-5xl px-4 py-10"><div className="skeleton h-[480px]" /></div>;

  const showing = revealed;
  const myCard = showing ? showing.playerCardData : view.currentCard;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/cards" className="inline-flex items-center gap-1.5 text-sm text-white/55 hover:text-white">
        <ArrowLeft size={15} /> Cartes
      </Link>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
        <h1 className="flex items-center gap-2 font-display text-2xl font-bold sm:text-3xl">
          <Swords className="text-rose-300" /> Duel de concepts
        </h1>
        <div className="flex items-center gap-3 font-display text-3xl font-bold tabular-nums">
          <span className="text-sky-300">{view.score.player}</span>
          <span className="text-base text-white/40">contre</span>
          <span className="text-rose-300">{view.score.bot}</span>
        </div>
      </div>
      <div className="mt-3 flex gap-1.5">
        {Array.from({ length: view.totalRounds }, (_, i) => {
          const r = view.rounds[i];
          return <span key={i} className={clsx("h-2 flex-1 rounded-full", r ? (r.winner === "player" ? "bg-sky-400" : r.winner === "bot" ? "bg-rose-400" : "bg-white/40") : i === view.round ? "bg-white/50" : "bg-white/10")} />;
        })}
      </div>

      {view.finished && !showing ? null : (
        <div className="mt-8 grid items-center gap-6 md:grid-cols-[1fr_auto_1fr]">
          <div className="flex flex-col items-center">
            <p className="mb-3 text-sm font-semibold text-sky-200">Votre carte</p>
            {myCard && <ConceptCardView card={myCard} size="lg" tilt={false} highlightStat={showing?.stat ?? null} onStatClick={!showing && view.playerTurn && !busy ? (s) => void playRound(s) : undefined} />}
          </div>
          <div className="text-center">
            <AnimatePresence mode="wait">
              {showing ? (
                <motion.div key="result" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="space-y-2">
                  <p className="text-sm text-white/55">{STAT_LABELS[showing.stat]}</p>
                  <p className="font-display text-4xl font-bold tabular-nums">
                    <span className="text-sky-300">{showing.playerCardData.stats[showing.stat]}</span>
                    <span className="mx-2 text-white/30">·</span>
                    <span className="text-rose-300">{showing.botCardData.stats[showing.stat]}</span>
                  </p>
                  <p className={clsx("font-display text-xl font-bold", showing.winner === "player" ? "text-emerald-300" : showing.winner === "bot" ? "text-rose-300" : "text-white/70")}>
                    {showing.winner === "player" ? "Manche gagnée !" : showing.winner === "bot" ? "Manche perdue" : "Égalité"}
                  </p>
                  <button type="button" onClick={() => setRevealed(null)} className="btn-primary mt-2">
                    {view.finished ? "Voir le résultat" : "Manche suivante"}
                  </button>
                </motion.div>
              ) : view.playerTurn ? (
                <motion.p key="you" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-[12rem] text-sm text-white/70">
                  <span className="block font-display text-lg font-bold text-white">À vous de choisir</span>
                  Cliquez sur la caractéristique de votre carte que vous voulez comparer.
                </motion.p>
              ) : (
                <motion.div key="bot" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-[12rem]">
                  <p className="font-display text-lg font-bold">L&apos;IA choisit</p>
                  <p className="text-sm text-white/60">Elle compare la caractéristique la plus forte de sa carte.</p>
                  <button type="button" onClick={() => void playRound(null)} disabled={busy} className="btn-primary mt-3">
                    Révéler
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="flex flex-col items-center">
            <p className="mb-3 text-sm font-semibold text-rose-200">Carte de l&apos;IA</p>
            <AnimatePresence mode="wait">
              {showing ? (
                <motion.div key={`bot-${showing.botCard}`} initial={{ rotateY: 90 }} animate={{ rotateY: 0 }} transition={{ duration: 0.4 }}>
                  <ConceptCardView card={showing.botCardData} size="lg" tilt={false} highlightStat={showing.stat} />
                </motion.div>
              ) : (
                <motion.div key="back" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <CardBack className="w-72" />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}

      {view.finished && !showing && (
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="glass-strong mx-auto mt-8 max-w-2xl p-8 text-center">
          <p className="text-6xl">{view.outcome === "victory" ? "🏆" : view.outcome === "draw" ? "🤝" : "🛡️"}</p>
          <h2 className="mt-3 font-display text-3xl font-bold">{view.outcome === "victory" ? "Victoire !" : view.outcome === "draw" ? "Match nul" : "Défaite"}</h2>
          <p className="mt-1 text-white/60">
            {view.score.player} manche{view.score.player > 1 ? "s" : ""} contre {view.score.bot}
          </p>
          {reward ? (
            <div className="mt-6 text-left">
              <RewardBurst reward={reward} />
            </div>
          ) : (
            <p className="mt-4 text-sm text-white/50">Duel d&apos;entraînement : le quota de duels récompensés du jour est atteint.</p>
          )}
          <div className="mt-6 flex justify-center gap-2">
            <button type="button" onClick={rematch} className="btn-primary">
              <RotateCcw size={16} /> Revanche
            </button>
            <Link href="/cards" className="btn-secondary">
              Retour à l&apos;album
            </Link>
          </div>
        </motion.div>
      )}
    </div>
  );
}
