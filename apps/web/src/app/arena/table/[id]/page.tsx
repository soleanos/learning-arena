"use client";

import clsx from "clsx";
import { ArrowLeft, Heart, RotateCcw, Trophy } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useCallback, useEffect, useState } from "react";
import { KnowledgeBoard } from "@/components/arena/Art";
import { QuestionCard, TimerBar, useCountdown } from "@/components/arena/QuestionCard";
import { rotationFor, Wheel, type WheelSector } from "@/components/arena/Wheel";
import { useApp } from "@/components/Providers";
import { RewardBurst } from "@/components/ui/RewardBurst";
import { v1 } from "@/lib/client/api";
import { celebrate } from "@/lib/client/confetti";
import { play } from "@/lib/client/sound";
import { CATEGORY_META, QUESTION_CATEGORIES, type PublicQuestion, type QuestionCategory } from "@arena/domain/arena/meta";
import type { PracticeReward } from "@arena/domain/schemas";

const TABLE_QUESTION_MS = 30_000;

interface TableView {
  id: string;
  wedges: Record<QuestionCategory, number>;
  target: number;
  lives: number;
  maxLives: number;
  turns: number;
  finished: boolean;
  won: boolean;
  score: number;
  canSecondChance: boolean;
  current: { sector: WheelSector; category: QuestionCategory | null; question: PublicQuestion | null; deadline: number | null; removed: number[] } | null;
  last: { correct: boolean; answer: number; explanation: string; category: QuestionCategory; wedgeWon: boolean } | null;
  serverNow: number;
  reward: PracticeReward | null;
}

type Stage = "idle" | "spinning" | "joker" | "question" | "feedback";

export default function TablePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { toast, economy, refreshUser } = useApp();
  const [view, setView] = useState<TableView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<Stage>("idle");
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [lastQuestion, setLastQuestion] = useState<PublicQuestion | null>(null);
  const [reward, setReward] = useState<PracticeReward | null>(null);
  const [leaderboard, setLeaderboard] = useState<{ rank: number; name: string; avatar: string; score: number; isMe: boolean }[]>([]);

  const apply = useCallback((v: TableView) => {
    setOffset(v.serverNow - Date.now());
    setView(v);
    if (v.reward) setReward(v.reward);
  }, []);

  useEffect(() => {
    v1<TableView>(`/table/${id}`)
      .then((v) => {
        apply(v);
        if (v.current?.question) setStage("question");
        else if (v.current?.sector === "joker") setStage("joker");
      })
      .catch((e: Error) => setError(e.message));
  }, [id, apply]);

  useEffect(() => {
    if (!view?.finished) return;
    v1<{ rows: typeof leaderboard }>("/leaderboards/table")
      .then((d) => setLeaderboard(d.rows))
      .catch(() => undefined);
    if (view.won) {
      play("levelup");
      celebrate("big");
    }
  }, [view?.finished, view?.won]);

  const remaining = useCountdown(stage === "question" ? (view?.current?.deadline ?? null) : null, offset);

  const spin = async () => {
    if (!view || stage !== "idle") return;
    setStage("spinning");
    play("click");
    try {
      const v = await v1<TableView>(`/table/${id}/spin`, { method: "POST" });
      apply(v);
      setRotation((r) => rotationFor(v.current!.sector, r));
    } catch (e) {
      toast((e as Error).message, "error");
      setStage("idle");
    }
  };

  const onSpinEnd = () => {
    if (stage !== "spinning" || !view?.current) return;
    play("flip");
    setStage(view.current.sector === "joker" && !view.current.question ? "joker" : "question");
  };

  const choose = async (category: QuestionCategory) => {
    try {
      apply(await v1<TableView>(`/table/${id}/choose`, { method: "POST", json: { category } }));
      setStage("question");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const answer = useCallback(
    async (choice: number | null) => {
      if (!view?.current?.question || stage !== "question") return;
      setSelected(choice);
      setLastQuestion(view.current.question);
      setStage("feedback");
      try {
        const v = await v1<TableView>(`/table/${id}/answers`, { method: "POST", json: { choice } });
        apply(v);
        play(v.last?.correct ? "correct" : "wrong");
        if (v.last?.wedgeWon) celebrate();
      } catch (e) {
        toast((e as Error).message, "error");
      }
    },
    [view, stage, id, apply, toast],
  );

  useEffect(() => {
    if (stage === "question" && view?.current?.deadline && remaining === 0 && Date.now() + offset >= view.current.deadline) void answer(null);
  }, [stage, remaining, view, offset, answer]);

  const joker = async () => {
    try {
      apply(await v1<TableView>(`/table/${id}/joker`, { method: "POST" }));
      void refreshUser();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const secondChance = async (accept: boolean) => {
    try {
      apply(await v1<TableView>(`/table/${id}/second-chance`, { method: "POST", json: { accept } }));
      if (accept) {
        void refreshUser();
        toast("Une vie récupérée. La partie continue !", "success");
      }
      setStage("idle");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const restart = async () => {
    try {
      const { id: next } = await v1<{ id: string }>("/table", { method: "POST" });
      router.push(`/arena/table/${next}`);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="text-5xl">🎓</p>
        <p className="mt-3 font-display text-xl font-bold">{error}</p>
        <Link href="/arena" className="btn-secondary mt-6">
          <ArrowLeft size={16} /> Retour à l&apos;arène
        </Link>
      </div>
    );
  }
  if (!view) return <div className="mx-auto max-w-5xl px-4 py-10"><div className="skeleton h-96" /></div>;

  const secondChances = economy?.inventory["second-chance"] ?? 0;
  const jokers = economy?.inventory["joker-5050"] ?? 0;
  const suspended = view.lives <= 0 && view.canSecondChance && !view.finished;
  const category = view.current?.category ?? view.last?.category ?? null;
  const owned = Object.values(view.wedges).filter((w) => w >= view.target).length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/arena" className="inline-flex items-center gap-1.5 text-sm text-white/55 hover:text-white">
        <ArrowLeft size={15} /> Arène
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <h1 className="font-display text-2xl font-bold sm:text-3xl">🎓 La Table du Savoir</h1>
        <div className="ml-auto flex items-center gap-4">
          <span className="flex gap-1" aria-label={`${view.lives} vie(s) restante(s)`}>
            {Array.from({ length: view.maxLives }, (_, i) => (
              <motion.span key={i} animate={{ scale: i < view.lives ? 1 : 0.8, opacity: i < view.lives ? 1 : 0.25 }}>
                <Heart size={22} className={i < view.lives ? "fill-rose-500 text-rose-500" : "text-white/40"} />
              </motion.span>
            ))}
          </span>
          <span className="chip border-amber-400/40 bg-amber-500/15 py-1.5 text-sm text-amber-200">
            <Trophy size={14} /> {view.score} pts
          </span>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[300px_1fr]">
        <aside className="glass h-fit p-5">
          <div className="flex justify-center">
            <KnowledgeBoard wedges={view.wedges} target={view.target} size={240} highlight={category} />
          </div>
          <p className="mt-3 text-center text-sm text-white/60">
            {owned}/6 parts conquises · tour {view.turns}
          </p>
          <ul className="mt-4 space-y-1.5">
            {QUESTION_CATEGORIES.map((c) => (
              <li key={c} className="flex items-center gap-2 text-sm">
                <span>{CATEGORY_META[c].emoji}</span>
                <span className="flex-1">{CATEGORY_META[c].label}</span>
                <span className="flex gap-1">
                  {Array.from({ length: view.target }, (_, i) => (
                    <span key={i} className="h-2.5 w-2.5 rounded-full" style={{ background: i < view.wedges[c] ? CATEGORY_META[c].color : "rgb(127 127 127 / 0.25)" }} />
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </aside>

        <div className="glass-strong min-h-[520px] p-6">
          {view.finished ? (
            <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="text-center">
              <p className="text-6xl">{view.won ? "🏆" : "📚"}</p>
              <h2 className="mt-3 font-display text-3xl font-bold">{view.won ? "Table conquise !" : "Partie terminée"}</h2>
              <p className="mt-1 text-white/60">{view.won ? `Les six parts en ${view.turns} tours. Remarquable.` : `${owned} part${owned > 1 ? "s" : ""} conquise${owned > 1 ? "s" : ""} sur 6. La prochaine sera la bonne.`}</p>
              <p className="mt-4 font-display text-5xl font-bold tabular-nums">{view.score}</p>
              <p className="text-sm text-white/50">points</p>
              {reward && (
                <div className="mx-auto mt-6 max-w-lg text-left">
                  <RewardBurst reward={reward} />
                </div>
              )}
              {leaderboard.length > 0 && (
                <div className="mx-auto mt-6 max-w-md text-left">
                  <p className="mb-2 font-display font-bold">Meilleurs scores</p>
                  <ol className="space-y-1">
                    {leaderboard.slice(0, 8).map((r) => (
                      <li key={r.rank} className={clsx("flex items-center gap-2 rounded-xl px-3 py-1.5 text-sm", r.isMe && "bg-violet-500/15")}>
                        <span className="w-6 font-bold tabular-nums">{r.rank}</span>
                        <span>{r.avatar}</span>
                        <span className="flex-1 truncate">{r.name}</span>
                        <span className="font-semibold tabular-nums">{r.score}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
              <button type="button" onClick={restart} className="btn-primary mt-6">
                <RotateCcw size={16} /> Rejouer
              </button>
            </motion.div>
          ) : (
            <AnimatePresence mode="wait">
              {(stage === "idle" || stage === "spinning") && (
                <motion.div key="wheel" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center">
                  <Wheel rotation={rotation} onDone={onSpinEnd} size={320} />
                  <button type="button" onClick={spin} disabled={stage !== "idle" || suspended} className="btn-primary mt-6 px-10 py-4 text-lg">
                    {stage === "spinning" ? "La roue tourne…" : "Lancer la roue"}
                  </button>
                  <p className="mt-3 max-w-md text-center text-sm text-white/50">Deux bonnes réponses par catégorie pour conquérir une part. Le secteur 🃏 vous laisse choisir la catégorie.</p>
                </motion.div>
              )}

              {stage === "joker" && (
                <motion.div key="joker" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="text-center">
                  <p className="text-5xl">🃏</p>
                  <h2 className="mt-2 font-display text-2xl font-bold">Secteur joker !</h2>
                  <p className="text-white/60">Choisissez la catégorie de votre question.</p>
                  <div className="mt-6 grid gap-3 sm:grid-cols-3">
                    {QUESTION_CATEGORIES.filter((c) => view.wedges[c] < view.target).map((c) => (
                      <button key={c} type="button" onClick={() => choose(c)} className="glass flex flex-col items-center gap-1 p-4 transition hover:-translate-y-1" style={{ borderColor: `${CATEGORY_META[c].color}80` }}>
                        <span className="text-3xl">{CATEGORY_META[c].emoji}</span>
                        <span className="text-sm font-semibold">{CATEGORY_META[c].label}</span>
                      </button>
                    ))}
                  </div>
                </motion.div>
              )}

              {(stage === "question" || stage === "feedback") && (view.current?.question || lastQuestion) && (
                <motion.div key="question" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                  {category && (
                    <p className="mb-3 flex items-center gap-2 text-sm font-semibold" style={{ color: CATEGORY_META[category].color }}>
                      {CATEGORY_META[category].emoji} {CATEGORY_META[category].label}
                      {view.wedges[category] >= 1 && stage === "question" && <span className="chip border-white/10 bg-white/5 text-white/70">Question pour la part complète</span>}
                    </p>
                  )}
                  {stage === "question" && <TimerBar remainingMs={remaining} totalMs={TABLE_QUESTION_MS} />}
                  <div className="mt-4">
                    <QuestionCard
                      question={(stage === "question" ? view.current?.question : lastQuestion) ?? lastQuestion!}
                      selected={selected}
                      disabled={stage !== "question"}
                      removed={stage === "question" ? (view.current?.removed ?? []) : []}
                      reveal={stage === "feedback" && view.last ? { answer: view.last.answer } : null}
                      onSelect={(c) => void answer(c)}
                    />
                  </div>
                  {stage === "question" && (
                    <button type="button" onClick={joker} disabled={jokers === 0 || (view.current?.removed.length ?? 0) > 0} className="btn-ghost mt-4 text-sm">
                      🎭 Joker 50/50 {jokers > 0 ? `(${jokers})` : "· disponible en boutique"}
                    </button>
                  )}
                  {stage === "feedback" && view.last && (
                    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={clsx("mt-4 rounded-2xl border p-4", view.last.correct ? "border-emerald-400/40 bg-emerald-500/10" : "border-rose-400/40 bg-rose-500/10")}>
                      <p className="font-display text-lg font-bold">{view.last.correct ? (view.last.wedgeWon ? "🧀 Part conquise !" : "✅ Bonne réponse : encore une pour la part.") : selected === null ? "⏰ Temps écoulé : une vie en moins." : "❌ Mauvaise réponse : une vie en moins."}</p>
                      <p className="mt-1 text-sm text-white/75">{view.last.explanation}</p>
                      {suspended ? (
                        <div className="mt-4 rounded-2xl border border-rose-400/30 bg-ink-800/60 p-4">
                          <p className="font-semibold">Plus aucune vie… Utiliser une Seconde chance ?</p>
                          <p className="text-sm text-white/55">{secondChances > 0 ? `Vous en possédez ${secondChances}.` : "Vous n'en possédez pas : elles sont disponibles en boutique."}</p>
                          <div className="mt-3 flex gap-2">
                            <button type="button" onClick={() => secondChance(true)} disabled={secondChances === 0} className="btn-primary py-2 text-sm">
                              ❤️‍🩹 Utiliser une Seconde chance
                            </button>
                            <button type="button" onClick={() => secondChance(false)} className="btn-secondary py-2 text-sm">
                              Terminer la partie
                            </button>
                          </div>
                        </div>
                      ) : (
                        !view.finished && (
                          <button type="button" onClick={() => { setStage("idle"); setSelected(null); }} className="btn-primary mt-4 w-full">
                            Tourner à nouveau
                          </button>
                        )
                      )}
                    </motion.div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </div>
      </div>
    </div>
  );
}
