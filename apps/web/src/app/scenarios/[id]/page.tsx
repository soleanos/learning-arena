"use client";

import clsx from "clsx";
import { ArrowLeft, ArrowRight, HelpCircle, Lightbulb, MessageCircleQuestion, PenLine, RotateCcw, Send, Target } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { use, useEffect, useMemo, useState } from "react";
import { Markdown } from "@/components/Markdown";
import { useApp } from "@/components/Providers";
import { DocumentCard } from "@/components/scenario/DocumentCard";
import { Gauges, Radar } from "@/components/scenario/Gauges";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { RewardBurst } from "@/components/ui/RewardBurst";
import { api } from "@/lib/client/api";
import { play } from "@/lib/client/sound";
import { LEVEL_META, QUALITY_META, ROLE_META } from "@/lib/client/labels";
import type { ScenarioTurnView, ScenarioView } from "@arena/domain/practice-schemas";
import type { PracticeReward } from "@arena/domain/schemas";

const MAX_QUESTIONS = 3;
type Character = ScenarioView["characters"][number];

function Bubble({ character, text, mine = false }: { character?: Character; text: string; mine?: boolean }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} className={clsx("flex gap-3", mine && "flex-row-reverse")}>
      <span className={clsx("grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-xl", mine ? "bg-sky-500/25" : "bg-violet-500/20")}>{mine ? "🙋" : (character?.avatar ?? "🙂")}</span>
      <div className={clsx("max-w-[85%] rounded-2xl px-4 py-2.5", mine ? "rounded-tr-sm bg-sky-500/15" : "rounded-tl-sm bg-white/[0.06]")}>
        <p className={clsx("text-xs font-semibold", mine ? "text-sky-200" : "text-violet-200")}>
          {mine ? "Vous" : character?.name ?? "Interlocuteur"}
          {!mine && character && <span className="font-normal text-white/45"> · {character.role}</span>}
        </p>
        <p className="mt-0.5 text-sm leading-relaxed whitespace-pre-line">{text}</p>
      </div>
    </motion.div>
  );
}

function Typing({ character }: { character?: Character }) {
  return (
    <div className="flex items-center gap-3 text-xs text-white/45">
      <span className="grid h-10 w-10 place-items-center rounded-2xl bg-violet-500/20 text-xl">{character?.avatar ?? "🙂"}</span>
      <span className="flex gap-1 rounded-2xl bg-white/[0.06] px-4 py-3">
        {[0, 1, 2].map((i) => (
          <motion.span key={i} className="h-1.5 w-1.5 rounded-full bg-white/50" animate={{ y: [0, -4, 0] }} transition={{ repeat: Infinity, duration: 0.8, delay: i * 0.15 }} />
        ))}
      </span>
    </div>
  );
}

function TurnScene({ turn, characters, live }: { turn: ScenarioTurnView; characters: Map<string, Character>; live: boolean }) {
  const [visible, setVisible] = useState(live ? 0 : turn.messages.length);
  useEffect(() => {
    if (visible >= turn.messages.length) return;
    const t = setTimeout(() => {
      setVisible((v) => v + 1);
      play("click");
    }, visible === 0 ? 700 : 1300);
    return () => clearTimeout(t);
  }, [visible, turn.messages.length]);

  return (
    <div className="space-y-4">
      <Markdown className="text-[15px]">{turn.narrative}</Markdown>
      {turn.messages.length > 0 && (
        <div className="space-y-3">
          {turn.messages.slice(0, visible).map((m, i) => (
            <Bubble key={i} character={characters.get(m.characterId)} text={m.text} />
          ))}
          {visible < turn.messages.length && <Typing character={characters.get(turn.messages[visible].characterId)} />}
        </div>
      )}
      {visible >= turn.messages.length && turn.documents.map((d, i) => <DocumentCard key={i} doc={d} delay={i * 0.15} />)}
    </div>
  );
}

function Evaluation({ turn, total }: { turn: ScenarioTurnView; total?: number }) {
  const ev = turn.evaluation!;
  const choice = turn.choices.find((c) => c.id === turn.answer?.choiceId);
  const q = QUALITY_META[ev.quality];
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
      <div className="rounded-2xl border border-sky-400/25 bg-sky-500/[0.07] p-4">
        <p className="text-xs font-bold tracking-wider text-sky-300 uppercase">Votre décision</p>
        <p className="mt-1 text-sm">{choice ? choice.label : turn.answer?.text}</p>
      </div>
      <div className={clsx("rounded-2xl border-2 p-4", q.tone.split(" ").filter((c) => c.startsWith("border")).join(" "), "bg-ink-800/60")}>
        <div className="flex flex-wrap items-center gap-2">
          <span className={clsx("chip py-1 text-sm", q.tone)}>
            {q.emoji} {q.label}
          </span>
          <span className="font-display text-lg font-bold tabular-nums">{ev.points}/10</span>
          {total !== undefined && <span className="text-xs text-white/45">· score cumulé {total}</span>}
        </div>
        <p className="mt-3 text-sm leading-relaxed text-white/85">{ev.feedback}</p>
        <div className="mt-3 rounded-xl bg-white/[0.05] p-3 text-sm">
          <p className="text-xs font-bold tracking-wider text-amber-200 uppercase">Conséquence</p>
          <p className="mt-1 text-white/80">{ev.consequence}</p>
        </div>
      </div>
    </motion.div>
  );
}

export default function ScenarioPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { toast } = useApp();
  const [scenario, setScenario] = useState<ScenarioView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState(0);
  const [choice, setChoice] = useState<string | null>(null);
  const [freeMode, setFreeMode] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [askTo, setAskTo] = useState<string | null>(null);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [deltas, setDeltas] = useState<Record<string, number>>({});
  const [reward, setReward] = useState<PracticeReward | null>(null);
  const [briefingOpen, setBriefingOpen] = useState(true);

  useEffect(() => {
    api<{ scenario: ScenarioView }>(`/api/scenarios/${id}`)
      .then((d) => {
        setScenario(d.scenario);
        setShown(d.scenario.turns.length);
        setBriefingOpen(d.scenario.turns.length === 1 && !d.scenario.turns[0].answer);
      })
      .catch((e: Error) => setError(e.message));
  }, [id]);

  const characters = useMemo(() => new Map((scenario?.characters ?? []).map((c) => [c.id, c])), [scenario]);

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="text-5xl">🎭</p>
        <p className="mt-3 font-display text-xl font-bold">{error}</p>
        <Link href="/scenarios" className="btn-secondary mt-6">
          <ArrowLeft size={16} /> Retour aux mises en situation
        </Link>
      </div>
    );
  }
  if (!scenario) {
    return (
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-10 sm:px-6">
        <div className="skeleton h-10 w-1/2" />
        <div className="skeleton h-64" />
      </div>
    );
  }

  const turns = scenario.turns.slice(0, shown);
  const current = turns[turns.length - 1];
  const currentIndex = turns.length - 1;
  const awaitingNext = shown < scenario.turns.length;
  const finished = scenario.status === "completed" && !awaitingNext;
  const canAnswer = !!current && !current.answer && scenario.status === "active";
  const role = ROLE_META[scenario.role];

  const answer = async () => {
    if (!canAnswer || sending) return;
    setSending(true);
    try {
      const res = await api<{ scenario: ScenarioView; reward: PracticeReward | null }>(`/api/scenarios/${id}/answer`, {
        method: "POST",
        json: freeMode ? { text } : { choiceId: choice },
      });
      const answered = res.scenario.turns[currentIndex];
      const ev = answered?.evaluation;
      setDeltas(Object.fromEntries((ev?.gaugeDeltas ?? []).map((g) => [g.id, g.delta])));
      play(ev && (ev.quality === "excellent" || ev.quality === "bon") ? "correct" : "wrong");
      setScenario(res.scenario);
      setReward(res.reward);
      setChoice(null);
      setText("");
      setFreeMode(false);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setSending(false);
    }
  };

  const nextTurn = () => {
    setShown((s) => s + 1);
    setDeltas({});
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const ask = async () => {
    if (!askTo || question.trim().length < 3) return;
    setAsking(true);
    try {
      const res = await api<{ scenario: ScenarioView }>(`/api/scenarios/${id}/ask`, { method: "POST", json: { characterId: askTo, question: question.trim() } });
      setScenario(res.scenario);
      setQuestion("");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setAsking(false);
    }
  };

  const tip = async () => {
    try {
      const res = await api<{ scenario: ScenarioView }>(`/api/scenarios/${id}/tip`, { method: "POST" });
      setScenario(res.scenario);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const totalPoints = scenario.turns.reduce((s, t) => s + (t.evaluation?.points ?? 0), 0);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Link href="/scenarios" className="inline-flex items-center gap-1.5 text-sm text-white/55 hover:text-white">
        <ArrowLeft size={15} /> Mises en situation
      </Link>

      <div className="mt-3 flex flex-wrap items-center gap-4">
        <span className="text-5xl">{scenario.emoji}</span>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl font-bold sm:text-3xl">{scenario.title}</h1>
          <p className="mt-1 text-sm text-white/60">{scenario.pitch}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className="chip border-violet-400/40 bg-violet-500/15 py-1.5 text-violet-100">
            {role.emoji} {role.label}
          </span>
          <span className="chip border-white/10 bg-white/5 py-1.5">
            {LEVEL_META[scenario.level].emoji} {LEVEL_META[scenario.level].label}
          </span>
        </div>
      </div>

      <div className="mt-5 flex items-center gap-2">
        {Array.from({ length: scenario.totalTurns }, (_, i) => {
          const t = scenario.turns[i];
          const q = t?.evaluation?.quality;
          return (
            <div key={i} className="flex flex-1 flex-col gap-1">
              <div className={clsx("h-2 rounded-full transition-colors", q === "excellent" || q === "bon" ? "bg-emerald-400" : q === "moyen" ? "bg-amber-400" : q === "risque" ? "bg-rose-400" : i === currentIndex && !finished ? "bg-white/50" : "bg-white/10")} />
              <span className="text-[11px] text-white/40">Tour {i + 1}</span>
            </div>
          );
        })}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          {briefingOpen && !finished && (
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="glass-strong space-y-4 p-6">
              <p className="text-xs font-bold tracking-[0.2em] text-violet-300 uppercase">Briefing</p>
              <Markdown>{scenario.context}</Markdown>
              <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 p-4">
                <p className="flex items-center gap-2 text-sm font-bold text-emerald-200">
                  <Target size={16} /> Votre objectif
                </p>
                <p className="mt-1 text-sm">{scenario.objective}</p>
              </div>
              {scenario.documents.length > 0 && <div className="grid gap-4">{scenario.documents.map((d, i) => <DocumentCard key={i} doc={d} delay={0.1 * i} />)}</div>}
              <button type="button" className="btn-primary" onClick={() => setBriefingOpen(false)}>
                J&apos;ai pris connaissance du dossier <ArrowRight size={16} />
              </button>
            </motion.div>
          )}

          {!briefingOpen &&
            turns.map((turn, i) => {
              const isCurrent = i === currentIndex;
              if (!isCurrent) {
                return (
                  <details key={i} className="glass group overflow-hidden">
                    <summary className="flex cursor-pointer items-center gap-3 px-5 py-3.5">
                      <span className="text-sm font-semibold text-white/50">Tour {i + 1}</span>
                      <span className="min-w-0 flex-1 truncate text-sm">{turn.question}</span>
                      {turn.evaluation && <span className={clsx("chip", QUALITY_META[turn.evaluation.quality].tone)}>{QUALITY_META[turn.evaluation.quality].emoji} {turn.evaluation.points}/10</span>}
                    </summary>
                    <div className="space-y-4 border-t border-white/5 p-5">
                      <TurnScene turn={turn} characters={characters} live={false} />
                      {turn.evaluation && <Evaluation turn={turn} />}
                    </div>
                  </details>
                );
              }
              return (
                <motion.section key={i} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="glass-strong space-y-5 p-6">
                  <p className="text-xs font-bold tracking-[0.2em] text-fuchsia-300 uppercase">
                    Tour {i + 1} sur {scenario.totalTurns}
                  </p>
                  <TurnScene turn={turn} characters={characters} live={!turn.answer} />

                  {turn.questions.length > 0 && (
                    <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                      <p className="text-xs font-bold tracking-wider text-white/45 uppercase">Vos échanges</p>
                      {turn.questions.map((qa, k) => (
                        <div key={k} className="space-y-2">
                          <Bubble text={qa.question} mine />
                          <Bubble character={characters.get(qa.characterId)} text={qa.answer} />
                        </div>
                      ))}
                    </div>
                  )}

                  {turn.coachTip && (
                    <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="flex gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-sm">
                      <Lightbulb size={18} className="mt-0.5 shrink-0 text-amber-300" />
                      <p>
                        <span className="font-semibold text-amber-200">Conseil du coach : </span>
                        {turn.coachTip}
                      </p>
                    </motion.div>
                  )}

                  {turn.answer && turn.evaluation ? (
                    <>
                      <Evaluation turn={turn} total={totalPoints} />
                      {awaitingNext ? (
                        <button type="button" onClick={nextTurn} className="btn-primary w-full py-3.5">
                          Tour suivant <ArrowRight size={18} />
                        </button>
                      ) : (
                        scenario.status === "completed" && <p className="text-center text-sm text-white/55">La situation est terminée : découvrez votre bilan ci-dessous.</p>
                      )}
                    </>
                  ) : (
                    canAnswer && (
                      <div className="space-y-3">
                        <p className="flex items-start gap-2 font-display text-lg font-bold">
                          <HelpCircle size={20} className="mt-1 shrink-0 text-fuchsia-300" /> {turn.question}
                        </p>
                        {!freeMode ? (
                          <div className="grid gap-2.5">
                            {turn.choices.map((c, k) => (
                              <motion.button
                                key={c.id}
                                type="button"
                                onClick={() => setChoice(c.id)}
                                whileHover={{ x: 4 }}
                                className={clsx("flex items-start gap-3 rounded-2xl border p-4 text-left transition", choice === c.id ? "border-violet-400/70 bg-violet-500/15" : "border-white/10 bg-white/[0.03] hover:border-white/25")}
                              >
                                <span className={clsx("grid h-8 w-8 shrink-0 place-items-center rounded-xl font-display font-bold", choice === c.id ? "on-accent bg-violet-500 text-white" : "bg-white/10")}>{String.fromCharCode(65 + k)}</span>
                                <span>
                                  <span className="block font-semibold">{c.label}</span>
                                  {c.detail && <span className="mt-0.5 block text-sm text-white/55">{c.detail}</span>}
                                </span>
                              </motion.button>
                            ))}
                          </div>
                        ) : (
                          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={2000} placeholder="Décrivez précisément ce que vous faites, à qui vous parlez et pourquoi…" className="input resize-y" />
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <button type="button" onClick={() => setFreeMode((f) => !f)} className="btn-ghost text-sm">
                            <PenLine size={15} /> {freeMode ? "Revenir aux propositions" : "Répondre librement"}
                          </button>
                          <button type="button" onClick={answer} disabled={sending || (freeMode ? text.trim().length < 5 : !choice)} className="btn-primary ml-auto px-6">
                            {sending ? "Analyse en cours…" : "Valider ma décision"} <Send size={16} />
                          </button>
                        </div>
                      </div>
                    )
                  )}
                </motion.section>
              );
            })}

          {finished && scenario.debrief && (
            <motion.section initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="glass-strong space-y-6 p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-6">
                <ProgressRing value={(scenario.score ?? 0) / 100} size={140} stroke={11} color="#34d399" color2="#22d3ee">
                  <span className="font-display text-4xl font-bold">{scenario.score}</span>
                </ProgressRing>
                <div className="min-w-0 flex-1">
                  <p className={clsx("chip py-1", scenario.debrief.outcome === "success" ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200" : scenario.debrief.outcome === "partial" ? "border-amber-400/40 bg-amber-500/15 text-amber-200" : "border-rose-400/40 bg-rose-500/15 text-rose-200")}>
                    {scenario.debrief.outcome === "success" ? "Situation maîtrisée" : scenario.debrief.outcome === "partial" ? "Résultat mitigé" : "Situation dégradée"}
                  </p>
                  <h2 className="mt-2 font-display text-2xl font-bold">{scenario.debrief.headline}</h2>
                  <p className="mt-2 text-white/75">{scenario.debrief.summary}</p>
                </div>
              </div>
              {reward && <RewardBurst reward={reward} />}
              <div className="grid gap-6 md:grid-cols-2">
                {scenario.competencyFinal && scenario.competencyFinal.length >= 3 && (
                  <div className="glass p-4">
                    <p className="font-display font-bold">Vos compétences</p>
                    <Radar items={scenario.competencyFinal} />
                  </div>
                )}
                <div className="space-y-4">
                  {scenario.debrief.strengths.length > 0 && (
                    <div>
                      <p className="text-xs font-bold tracking-wider text-emerald-300 uppercase">Points forts</p>
                      <ul className="mt-1.5 space-y-1 text-sm">
                        {scenario.debrief.strengths.map((s) => (
                          <li key={s}>✓ {s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {scenario.debrief.improvements.length > 0 && (
                    <div>
                      <p className="text-xs font-bold tracking-wider text-amber-300 uppercase">Axes de progrès</p>
                      <ul className="mt-1.5 space-y-1 text-sm">
                        {scenario.debrief.improvements.map((s) => (
                          <li key={s}>→ {s}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-bold tracking-wider text-violet-300 uppercase">À retenir</p>
                    <ul className="mt-1.5 space-y-1.5 text-sm">
                      {scenario.debrief.keyLessons.map((s) => (
                        <li key={s} className="rounded-xl bg-white/5 px-3 py-2">
                          💡 {s}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
              <div className="rounded-2xl border border-sky-400/25 bg-sky-500/[0.07] p-5">
                <p className="text-xs font-bold tracking-wider text-sky-300 uppercase">L&apos;approche d&apos;un·e expert·e</p>
                <Markdown className="mt-2 text-sm">{scenario.debrief.bestApproach}</Markdown>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href="/scenarios" className="btn-primary">
                  <RotateCcw size={16} /> Nouvelle mise en situation
                </Link>
                <Link href="/practice" className="btn-secondary">
                  Autres entraînements
                </Link>
              </div>
            </motion.section>
          )}
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
          <div className="glass p-5">
            <p className="mb-4 font-display font-bold">Indicateurs</p>
            <Gauges gauges={scenario.gauges} deltas={deltas} />
          </div>
          <div className="glass p-5">
            <p className="font-display font-bold">Personnages</p>
            <ul className="mt-3 space-y-2">
              {scenario.characters.map((c) => (
                <li key={c.id} className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-violet-500/20 text-xl">{c.avatar}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold">{c.name}</span>
                    <span className="block truncate text-xs text-white/50">{c.role}</span>
                  </span>
                  {canAnswer && !briefingOpen && current.questions.length < MAX_QUESTIONS && (
                    <button type="button" onClick={() => setAskTo(askTo === c.id ? null : c.id)} className={clsx("btn-ghost p-2", askTo === c.id && "bg-white/10 text-white")} title={`Poser une question à ${c.name}`}>
                      <MessageCircleQuestion size={17} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <AnimatePresence>
              {askTo && canAnswer && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                  <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
                    <p className="text-xs text-white/55">Question à {characters.get(askTo)?.name} ({MAX_QUESTIONS - current.questions.length} restante{MAX_QUESTIONS - current.questions.length > 1 ? "s" : ""} pour ce tour)</p>
                    <textarea value={question} onChange={(e) => setQuestion(e.target.value)} rows={3} maxLength={600} placeholder="Votre question…" className="input resize-none text-sm" />
                    <button type="button" onClick={ask} disabled={asking || question.trim().length < 3} className="btn-secondary w-full py-2 text-sm">
                      {asking ? "Réponse en cours…" : "Envoyer la question"}
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          {canAnswer && !briefingOpen && !current.coachTip && (
            <button type="button" onClick={tip} className="glass flex items-center gap-3 p-4 text-left transition hover:border-amber-400/40">
              <Lightbulb size={20} className="text-amber-300" />
              <span>
                <span className="block text-sm font-semibold">Demander conseil au coach</span>
                <span className="block text-xs text-white/50">Une piste de réflexion, sans donner la réponse.</span>
              </span>
            </button>
          )}
          {!briefingOpen && (
            <button type="button" onClick={() => setBriefingOpen(true)} className="btn-ghost justify-start text-sm" disabled={finished}>
              Relire le briefing
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}
