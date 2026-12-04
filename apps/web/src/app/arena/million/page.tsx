"use client";

import clsx from "clsx";
import { ArrowLeft, ArrowRight, Check, CircleHelp, Crown, LoaderCircle, LockKeyhole, LogOut, RefreshCw, ShieldCheck, Sparkles, Trophy, Users } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { MILLION_LADDER, type MillionJoker, type MillionView } from "@arena/domain/arena/million";
import { PageHeader } from "@/components/ui/Page";
import { v1 } from "@/lib/client/api";

const points = (value: number) => value.toLocaleString("fr-FR");
const letters = ["A", "B", "C", "D"];
const JOKERS = [
  { kind: "fifty", label: "50 / 50", subtitle: "Deux mauvaises réponses en moins", icon: CircleHelp },
  { kind: "audience", label: "Public simulé", subtitle: "Un vote fictif, sans garantie", icon: Users },
  { kind: "expert", label: "Expert virtuel", subtitle: "Un conseil, pas une certitude", icon: Sparkles },
] as const;

function Ladder({ game }: { game: MillionView | null }) {
  return (
    <ol className="space-y-1" aria-label="Échelle des gains fictifs">
      {MILLION_LADDER.map((gain, index) => {
        const safe = index === 4 || index === 9;
        const current = game?.status === "playing" && game.index === index;
        return (
          <li key={gain} aria-current={current ? "step" : undefined} className={clsx("flex items-center gap-3 rounded-xl px-3 py-1.5 text-sm tabular-nums", current ? "bg-amber-400 font-bold text-ink-950" : safe ? "bg-emerald-500/10 text-emerald-200" : index < (game?.correctCount ?? 0) ? "text-white/75" : "text-white/40")}>
            <span className="w-5 text-xs">{index + 1}</span>
            <span className="flex-1">{points(gain)}</span>
            {safe ? <ShieldCheck size={14} aria-label="Palier garanti" /> : index === 14 ? <Crown size={14} aria-label="Le million" /> : index < (game?.correctCount ?? 0) ? <Check size={13} aria-label="Acquis" /> : null}
          </li>
        );
      }).reverse()}
    </ol>
  );
}

export default function MillionPage() {
  const [game, setGame] = useState<MillionView | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const pending = useRef(false);

  const refresh = useCallback(async () => {
    if (pending.current) return;
    try {
      const { game: saved } = await v1<{ game: MillionView | null }>("/million");
      if (!pending.current) { setGame(saved); setError(null); }
    } catch (e) {
      if (!pending.current) setError(e instanceof Error ? e.message : "Impossible de reprendre la partie.");
    } finally { setLoaded(true); }
  }, []);

  useEffect(() => {
    void refresh();
    const onFocus = () => { void refresh(); };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  useEffect(() => {
    if (game?.status !== "preparing" || busy) return;
    const timer = window.setTimeout(() => { void refresh(); }, 2_000);
    return () => window.clearTimeout(timer);
  }, [game, busy, refresh]);

  useEffect(() => { setSelected(null); setConfirmStop(false); }, [game?.id, game?.index, game?.status]);

  const act = async (path: string, json: unknown) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    try {
      const next = await v1<MillionView>(path, { method: "POST", json });
      setGame(next);
      setSelected((value) => value !== null && next.removed.includes(value) ? null : value);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Action impossible. Réessayez.";
      // Une réponse réseau perdue ne doit pas obliger à rejouer une action déjà validée.
      try { setGame((await v1<{ game: MillionView | null }>("/million")).game); } catch { /* L'erreur reste visible et la reprise reste possible. */ }
      setError(message);
    } finally {
      pending.current = false;
      setBusy(false);
      setLoaded(true);
    }
  };

  const start = () => act("/million", game ? { previousId: game.id } : {});
  const joker = (kind: MillionJoker) => game && act(`/million/${game.id}/jokers`, { index: game.index, kind });
  const feedbackKey = game?.last ? `${game.id}:${game.last.index}` : null;
  const showFeedback = !!game?.last && feedbackKey !== dismissed;
  const playing = game?.status === "playing";
  const preparing = game?.status === "preparing" || (busy && !playing);
  const finished = game && ["won", "lost", "stopped"].includes(game.status);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <Link href="/arena" className="mb-6 inline-flex items-center gap-2 text-sm text-white/60 hover:text-white"><ArrowLeft size={16} /> Retour à l&apos;Arène</Link>
      <PageHeader eyebrow="Solo · Sang-froid & savoir" emoji="🏆" title="Le Million Tech" subtitle="15 questions. Trois jokers. Jusqu'où oserez-vous aller ?" />
      <div className="mt-4 flex flex-wrap gap-2 text-xs">
        <span className="chip border-amber-400/20 bg-amber-400/10 text-amber-200">1 000 000 de points fictifs</span>
        <span className="chip border-white/10 bg-white/5 text-white/60">Aucune gemme créditée</span>
        {game && <span className="chip border-white/10 bg-white/5 text-white/60">{game.mode === "demo" ? "Questions de démonstration · banque tech" : "Questions IA · repli démo selon configuration"}</span>}
      </div>

      {error && <div role="alert" className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-100"><p>{error}</p><button type="button" disabled={busy} onClick={() => void refresh()} className="btn-secondary py-2 text-xs"><RefreshCw size={14} /> Recharger l&apos;état</button></div>}

      <div className="mt-7 grid items-start gap-6 lg:grid-cols-[1fr_260px]">
        <div className="min-w-0 space-y-5">
          {!loaded ? <div className="glass grid min-h-72 place-items-center p-8" role="status"><span className="flex items-center gap-3 text-white/60"><LoaderCircle className="animate-spin" size={20} /> Reprise de votre partie…</span></div> : preparing ? (
            <section className="glass-strong relative overflow-hidden p-8 text-center" aria-live="polite">
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-amber-400/10 via-transparent to-violet-500/15" />
              <LoaderCircle className="relative mx-auto animate-spin text-amber-300" size={40} />
              <h2 className="relative mt-5 font-display text-2xl font-bold">Le plateau se prépare</h2>
              <p className="relative mt-3 text-sm text-white/60">Sélection de 5 questions débutant, 5 intermédiaire et 5 avancé. Votre progression restera enregistrée côté serveur.</p>
              <p className="relative mt-4 text-xs text-white/40">La génération peut prendre quelques instants.</p>
              {!busy && <button type="button" onClick={() => void start()} className="btn-secondary relative mt-5"><RefreshCw size={14} /> Réessayer si la préparation est bloquée</button>}
            </section>
          ) : !game || game.status === "error" ? (
            <section className="glass-strong relative overflow-hidden p-6 sm:p-9">
              <div className="pointer-events-none absolute -top-20 -right-20 h-72 w-72 rounded-full bg-amber-400/15 blur-3xl" />
              <Trophy size={48} className="text-amber-300" />
              <h2 className="mt-5 font-display text-2xl font-bold">Une ascension vers le million</h2>
              <p className="mt-3 text-white/65">Code, architecture, data, sécurité… Des questions techniques aléatoires et une difficulté qui monte à chaque étage.</p>
              <ul className="mt-6 space-y-4 text-sm text-white/75">
                <li className="flex gap-3"><ShieldCheck size={20} className="shrink-0 text-emerald-300" /><span>Questions 5 et 10 : paliers garantis à <strong>1 000</strong> et <strong>32 000 points</strong>. Une erreur termine la partie avec votre dernier palier.</span></li>
                <li className="flex gap-3"><LogOut size={20} className="shrink-0 text-sky-300" /><span>Arrêtez-vous avant de valider une réponse pour conserver votre gain courant.</span></li>
                <li className="flex gap-3"><Sparkles size={20} className="shrink-0 text-violet-300" /><span>50/50, public <strong>simulé</strong>, expert <strong>virtuel</strong> : trois jokers gratuits, une utilisation chacun pour toute la partie. Les avis peuvent se tromper.</span></li>
                <li className="flex gap-3"><LockKeyhole size={20} className="shrink-0 text-amber-300" /><span>Pas de chronomètre : réfléchissez et reprenez après rechargement. Points fictifs uniquement, jamais un million de gemmes.</span></li>
              </ul>
              {game?.error && <p role="status" className="mt-5 text-sm text-rose-200">{game.error}</p>}
              <button type="button" disabled={busy || (!game && !!error)} onClick={() => void start()} className="btn-primary mt-7 px-7 py-3">Entrer en jeu <ArrowRight size={17} /></button>
            </section>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="glass-strong p-4"><p className="text-xs text-white/50">{finished ? "Votre gain final" : "Votre gain courant"}</p><p className="mt-1 font-display text-2xl font-bold text-amber-200 sm:text-3xl">{points(game.gain)} <span className="text-xs font-normal text-white/50">pts fictifs</span></p></div>
                <div className="glass p-4"><p className="flex items-center gap-2 text-xs text-white/50"><ShieldCheck size={13} /> Palier garanti</p><p className="mt-1 font-display text-2xl font-bold text-emerald-200 sm:text-3xl">{points(game.guaranteed)} <span className="text-xs font-normal text-white/50">pts</span></p></div>
              </div>

              {finished && <section className="glass-strong p-7 text-center" aria-live="polite">
                <span className="text-5xl" aria-hidden>{game.status === "won" ? "🏆" : game.status === "stopped" ? "🛟" : "🌟"}</span>
                <h2 className="mt-4 font-display text-2xl font-bold">{game.status === "won" ? "Le million est à vous !" : game.status === "stopped" ? "Un départ bien négocié" : "L'ascension s'arrête ici"}</h2>
                <p className="mt-2 text-sm text-white/60">{game.correctCount} bonne{game.correctCount > 1 ? "s" : ""} réponse{game.correctCount > 1 ? "s" : ""} sur 15 · {game.status === "lost" ? "Votre dernier palier est conservé." : "Votre gain est conservé."}</p>
                <p className="mt-2 text-xs text-amber-200/75">Points fictifs uniquement. Aucune gemme n&apos;est ajoutée au portefeuille.</p>
                <button type="button" disabled={busy} onClick={() => void start()} className="btn-primary mt-5"><RefreshCw size={16} /> Retenter l&apos;ascension</button>
              </section>}

              {(showFeedback || finished) && game.last && <section className={clsx("rounded-2xl border p-5", game.last.correct ? "border-emerald-400/25 bg-emerald-500/10" : "border-rose-400/25 bg-rose-500/10")} aria-live="polite">
                <h2 className="font-display font-bold">{game.last.correct ? "Bonne réponse !" : "Ce n'était pas la bonne réponse."}</h2>
                <p className="mt-2 text-sm text-white/60">{game.last.question}</p>
                <p className="mt-2 text-sm font-semibold">Réponse {letters[game.last.answer]} : {game.last.options[game.last.answer]}</p>
                <p className="mt-2 text-sm text-white/75">{game.last.explanation}</p>
                {playing && <button type="button" disabled={busy} onClick={() => setDismissed(feedbackKey)} className="btn-primary mt-4">Question suivante <ArrowRight size={15} /></button>}
              </section>}

              {playing && !showFeedback && game.question && <>
                <section className="glass-strong overflow-hidden p-5 sm:p-7" aria-busy={busy}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="font-bold tracking-wider text-amber-200 uppercase">Question {game.index + 1} / 15</span><span className="text-white/50">{["Débutant", "Intermédiaire", "Avancé"][game.question.difficulty - 1]} · Pour {points(MILLION_LADDER[game.index])} pts</span></div>
                  <progress value={game.correctCount} max={15} aria-label="Bonnes réponses" className="mt-4 h-1.5 w-full accent-amber-400" />
                  <h2 className="mt-6 font-display text-xl leading-relaxed font-bold sm:text-2xl">{game.question.question}</h2>
                  <div className="mt-6 grid gap-3 sm:grid-cols-2" role="group" aria-label="Choisir une réponse">
                    {game.question.options.map((option, index) => <button key={`${game.index}-${index}`} type="button" aria-pressed={selected === index} disabled={busy || game.removed.includes(index)} onClick={() => setSelected(index)} className={clsx("flex min-h-20 items-center gap-3 rounded-2xl border px-4 py-4 text-left text-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300", game.removed.includes(index) ? "border-white/5 bg-white/[0.02] text-white/20" : selected === index ? "border-amber-300 bg-amber-400/15 text-amber-100" : "border-white/10 bg-white/5 text-white/80 hover:border-white/30")}>
                      <span className="font-bold text-amber-300">{letters[index]}</span><span className="min-w-0 break-words">{game.removed.includes(index) ? "Réponse éliminée" : option}</span>
                    </button>)}
                  </div>
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                    <button type="button" disabled={busy || selected === null} onClick={() => selected !== null && void act(`/million/${game.id}/answers`, { index: game.index, choice: selected })} className="btn-primary flex-1 sm:flex-none">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Check size={16} />} Valider ma réponse</button>
                    <button type="button" disabled={busy} onClick={() => setConfirmStop(true)} className="btn-secondary text-sm"><LogOut size={15} /> Partir avec {points(game.gain)} pts</button>
                  </div>
                  {confirmStop && <div role="group" aria-label="Confirmer l'arrêt volontaire" className="mt-4 rounded-xl border border-amber-300/25 bg-amber-500/10 p-4">
                    <p className="text-sm">Terminer maintenant et conserver {points(game.gain)} points fictifs ?</p>
                    <div className="mt-3 flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => void act(`/million/${game.id}/stop`, { index: game.index })} className="btn-primary py-2 text-sm">Confirmer mon départ</button><button type="button" disabled={busy} onClick={() => setConfirmStop(false)} className="btn-secondary py-2 text-sm">Continuer à jouer</button></div>
                  </div>}
                </section>

                <section className="glass p-5" aria-label="Vos jokers">
                  <h2 className="text-sm font-bold">Vos trois jokers gratuits</h2>
                  <div className="mt-3 grid gap-2 sm:grid-cols-3">
                    {JOKERS.map(({ kind, label, subtitle, icon: Icon }) => <button key={kind} type="button" disabled={busy || !game.jokers[kind]} onClick={() => void joker(kind)} className="rounded-xl border border-violet-400/20 bg-violet-500/10 p-3 text-left transition hover:bg-violet-500/20 disabled:opacity-40">
                      <span className="flex items-center gap-2 text-sm font-bold text-violet-200"><Icon size={16} /> {label}</span>
                      <span className="mt-1 block text-xs text-white/50">{game.jokers[kind] ? subtitle : "Utilisé pour cette partie"}</span>
                    </button>)}
                  </div>
                  <p className="mt-3 text-xs text-white/45">Une fois chacun pour toute la partie. Public et expert sont fictifs, leurs avis ne garantissent pas la bonne réponse.</p>
                  {game.audience && <div className="mt-4 space-y-2 rounded-xl bg-white/5 p-4" aria-live="polite"><h3 className="mb-3 text-sm font-semibold text-sky-200">{game.audience.label}</h3>{game.audience.percentages.map((value, i) => <div key={i} className="flex items-center gap-3 text-xs"><span className="font-bold">{letters[i]}</span><div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-sky-400 transition-all" style={{ width: `${value}%` }} /></div><span className="w-10 text-right tabular-nums">{value} %</span></div>)}</div>}
                  {game.expert && <p className="mt-4 rounded-xl bg-violet-500/10 p-4 text-sm text-violet-100" aria-live="polite"><strong>{game.expert.label}</strong><br />« Je pencherais pour {letters[game.expert.choice]}. À vous de décider ! »</p>}
                </section>
              </>}
            </>
          )}
        </div>
        <aside className="glass hidden p-4 lg:block"><h2 className="mb-3 flex items-center gap-2 text-sm font-bold"><Crown size={16} className="text-amber-300" /> L&apos;échelle du million</h2><Ladder game={game} /><p className="mt-4 flex gap-2 text-xs text-emerald-200/70"><ShieldCheck size={14} className="shrink-0" /> Paliers garantis aux questions 5 et 10.</p></aside>
        <details className="glass p-4 lg:hidden"><summary className="cursor-pointer text-sm font-bold text-amber-200">Voir l&apos;échelle et les paliers garantis</summary><div className="mt-4"><Ladder game={game} /></div></details>
      </div>
    </div>
  );
}
