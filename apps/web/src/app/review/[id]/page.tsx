"use client";

import clsx from "clsx";
import { ArrowLeft, CheckCircle2, ChevronDown, Clock, GitBranch, GitMerge, Lightbulb, ListChecks, MessageSquare, RotateCcw, Send, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { use, useCallback, useEffect, useMemo, useState } from "react";
import { Markdown } from "@/components/Markdown";
import { useApp } from "@/components/Providers";
import { DiffView, lineAnchor, type DraftComment } from "@/components/review/DiffView";
import { fileStats } from "@/components/review/diff";
import { BusyOverlay } from "@/components/ui/BusyOverlay";
import { ProgressRing } from "@/components/ui/ProgressRing";
import { RewardBurst } from "@/components/ui/RewardBurst";
import { api } from "@/lib/client/api";
import { CATEGORY_META, formatDuration, LANGUAGE_META, LEVEL_META, SEVERITY_META } from "@/lib/client/labels";
import type { ReviewView } from "@arena/domain/practice-schemas";
import type { PracticeReward } from "@arena/domain/schemas";

type Verdict = "approve" | "request_changes" | "comment";
const VERDICTS: { id: Verdict; label: string; emoji: string; text: string }[] = [
  { id: "approve", label: "Approuver", emoji: "✅", text: "Le code peut être fusionné en l'état." },
  { id: "request_changes", label: "Demander des modifications", emoji: "✋", text: "Des corrections sont nécessaires avant fusion." },
  { id: "comment", label: "Commenter", emoji: "💬", text: "Des remarques, sans statuer sur la fusion." },
];

const CHECKLIST: { id: string; label: string }[] = [
  { id: "bug", label: "Logique et cas limites" },
  { id: "security", label: "Sécurité (injection, secrets, droits)" },
  { id: "error-handling", label: "Gestion des erreurs" },
  { id: "data", label: "Données et transactions" },
  { id: "performance", label: "Performance (N+1, boucles, I/O)" },
  { id: "concurrency", label: "Concurrence et idempotence" },
  { id: "tests", label: "Tests présents et pertinents" },
  { id: "api", label: "Contrats d'API et compatibilité" },
  { id: "design", label: "Conception et responsabilités" },
  { id: "readability", label: "Lisibilité et nommage" },
];

function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(initial);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw) setValue(JSON.parse(raw) as T);
    } catch {
      // stockage local indisponible : on garde la valeur initiale
    }
    setLoaded(true);
  }, [key]);
  useEffect(() => {
    if (loaded) localStorage.setItem(key, JSON.stringify(value));
  }, [key, value, loaded]);
  return [value, setValue] as const;
}

function Results({ review, reward }: { review: ReviewView; reward: PracticeReward | null }) {
  const result = review.result!;
  const comments = (review.submission?.comments ?? []).map((c, i) => ({ ...c, id: `c${i}` }));
  const ratio = result.score / 100;
  return (
    <div>
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="glass-strong grid gap-8 p-6 sm:p-8 lg:grid-cols-[auto_1fr]">
        <div className="flex flex-col items-center text-center">
          <ProgressRing value={ratio} size={170} stroke={12} color={ratio >= 0.8 ? "#34d399" : ratio >= 0.5 ? "#fbbf24" : "#fb7185"} color2={ratio >= 0.8 ? "#22d3ee" : ratio >= 0.5 ? "#f97316" : "#f43f5e"}>
            <span className="flex flex-col items-center">
              <span className="font-display text-5xl font-bold tabular-nums">{result.score}</span>
              <span className="text-xs text-white/50">/ 100</span>
            </span>
          </ProgressRing>
          <p className="mt-3 font-display text-xl font-bold">
            {result.grade.emoji} {result.grade.label}
          </p>
        </div>
        <div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl bg-white/5 p-3">
              <p className="text-xs text-white/50">Problèmes trouvés</p>
              <p className="font-display text-2xl font-bold tabular-nums">
                {result.detected}/{result.total}
              </p>
            </div>
            <div className="rounded-2xl bg-white/5 p-3">
              <p className="text-xs text-white/50">Bloquants trouvés</p>
              <p className={clsx("font-display text-2xl font-bold tabular-nums", result.blockersFound < result.blockersTotal && "text-rose-300")}>
                {result.blockersFound}/{result.blockersTotal}
              </p>
            </div>
            <div className="rounded-2xl bg-white/5 p-3">
              <p className="text-xs text-white/50">Décision</p>
              <p className={clsx("font-display text-lg font-bold", result.verdictCorrect ? "text-emerald-300" : "text-rose-300")}>{result.verdictCorrect ? "Juste ✓" : "À revoir ✗"}</p>
            </div>
            <div className="rounded-2xl bg-white/5 p-3">
              <p className="text-xs text-white/50">Durée</p>
              <p className="font-display text-lg font-bold">{formatDuration(result.elapsedSeconds)}</p>
            </div>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <p className="text-xs font-bold tracking-wider text-white/50 uppercase">Détail du score</p>
              <ul className="mt-2 space-y-1.5 text-sm">
                {result.breakdown.map((b) => (
                  <li key={b.label} className="flex justify-between gap-3">
                    <span className="text-white/70">{b.label}</span>
                    <span className={clsx("font-semibold tabular-nums", b.points < 0 ? "text-rose-300" : "text-emerald-300")}>
                      {b.points > 0 ? "+" : ""}
                      {b.points}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-xs font-bold tracking-wider text-white/50 uppercase">L&apos;avis du coach</p>
              <p className="mt-2 text-sm text-white/80">{result.coach.overall}</p>
              {result.coach.strengths.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm text-emerald-200/90">
                  {result.coach.strengths.map((s) => (
                    <li key={s}>✓ {s}</li>
                  ))}
                </ul>
              )}
              {result.coach.improvements.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm text-amber-200/90">
                  {result.coach.improvements.map((s) => (
                    <li key={s}>→ {s}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          {reward && (
            <div className="mt-5">
              <RewardBurst reward={reward} compact />
            </div>
          )}
        </div>
      </motion.div>

      <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">Correction détaillée</h2>
          <p className="text-sm text-white/55">Chaque piège est expliqué sous les lignes concernées, avec la correction attendue et vos commentaires évalués.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/review" className="btn-primary">
            <RotateCcw size={16} /> Nouvelle revue
          </Link>
        </div>
      </div>
      <div className="mt-4">
        <DiffView files={review.exercise.files} comments={comments} editable={false} issues={result.issues} commentResults={result.comments} />
      </div>
    </div>
  );
}

export default function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { toast, economy, refreshUser } = useApp();
  const [review, setReview] = useState<ReviewView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useStored<DraftComment[]>(`arena-review-${id}-drafts`, []);
  const [checked, setChecked] = useStored<string[]>(`arena-review-${id}-checklist`, []);
  const [startedAt, setStartedAt] = useStored<number>(`arena-review-${id}-start`, 0);
  const [now, setNow] = useState(() => Date.now());
  const [hint, setHint] = useState<{ hint: string; path: string | null; charged: boolean } | null>(null);
  const [hintBusy, setHintBusy] = useState(false);
  const [showSubmit, setShowSubmit] = useState(false);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [summary, setSummary] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reward, setReward] = useState<PracticeReward | null>(null);
  const [descOpen, setDescOpen] = useState(true);

  useEffect(() => {
    api<{ review: ReviewView }>(`/api/reviews/${id}`)
      .then((d) => setReview(d.review))
      .catch((e: Error) => setError(e.message));
  }, [id]);

  useEffect(() => {
    if (review?.status === "open" && startedAt === 0) setStartedAt(Date.now());
  }, [review, startedAt, setStartedAt]);

  useEffect(() => {
    if (review?.status !== "open") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [review?.status]);

  const elapsed = startedAt ? Math.max(0, Math.round((now - startedAt) / 1000)) : 0;
  const stats = useMemo(() => {
    const files = review?.exercise.files ?? [];
    return files.reduce((acc, f) => {
      const s = fileStats(f.lines);
      return { added: acc.added + s.added, removed: acc.removed + s.removed };
    }, { added: 0, removed: 0 });
  }, [review]);

  const addComment = useCallback((c: Omit<DraftComment, "id">) => setDrafts((d) => [...d, { ...c, id: crypto.randomUUID() }]), [setDrafts]);
  const updateComment = useCallback((cid: string, patch: Partial<DraftComment>) => setDrafts((d) => d.map((c) => (c.id === cid ? { ...c, ...patch } : c))), [setDrafts]);
  const deleteComment = useCallback((cid: string) => setDrafts((d) => d.filter((c) => c.id !== cid)), [setDrafts]);

  const askHint = async () => {
    setHintBusy(true);
    try {
      const res = await api<{ hint: string; path: string | null; charged: boolean; hintsUsed: number }>(`/api/reviews/${id}/hint`, {
        method: "POST",
        json: { comments: drafts.map(({ path, lineIndex, endLineIndex }) => ({ path, lineIndex, endLineIndex })) },
      });
      setHint(res);
      setReview((r) => (r ? { ...r, hintsUsed: res.hintsUsed } : r));
      if (!res.charged) void refreshUser();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setHintBusy(false);
    }
  };

  const submit = async () => {
    if (!verdict) return;
    setSubmitting(true);
    try {
      const res = await api<{ review: ReviewView; reward: PracticeReward }>(`/api/reviews/${id}/submit`, {
        method: "POST",
        json: { verdict, summary, comments: drafts.map(({ id: _id, ...c }) => c), elapsedSeconds: elapsed },
      });
      setReview(res.review);
      setReward(res.reward);
      setShowSubmit(false);
      for (const k of ["drafts", "checklist", "start"]) localStorage.removeItem(`arena-review-${id}-${k}`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const goTo = (path: string, lineIndex: number) => {
    const el = document.getElementById(lineAnchor(path, lineIndex));
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    el?.animate([{ outline: "2px solid #38bdf8" }, { outline: "2px solid transparent" }], { duration: 1600 });
  };

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p className="text-5xl">🧐</p>
        <p className="mt-3 font-display text-xl font-bold">{error}</p>
        <Link href="/review" className="btn-secondary mt-6">
          <ArrowLeft size={16} /> Retour au dojo
        </Link>
      </div>
    );
  }
  if (!review) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 px-4 py-10 sm:px-6">
        <div className="skeleton h-10 w-2/3" />
        <div className="skeleton h-40" />
        <div className="skeleton h-96" />
      </div>
    );
  }

  const ex = review.exercise;
  const freeHints = economy?.inventory["free-hint"] ?? 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <AnimatePresence>
        {submitting && (
          <BusyOverlay
            title="Correction de votre revue"
            messages={["Rapprochement de vos commentaires et des pièges…", "Évaluation de la qualité des explications…", "Calcul du score…", "Rédaction du retour du coach…"]}
            phases={["Détection", "Qualité des commentaires", "Décision de fusion", "Synthèse"]}
          />
        )}
      </AnimatePresence>

      <Link href="/review" className="inline-flex items-center gap-1.5 text-sm text-white/55 hover:text-white">
        <ArrowLeft size={15} /> Dojo de revue
      </Link>

      <div className="mt-3 flex flex-wrap items-start gap-3">
        <h1 className="min-w-0 flex-1 font-display text-2xl font-bold sm:text-3xl">{ex.title}</h1>
        <span className={clsx("chip mt-1 py-1.5 text-sm", review.status === "open" ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200" : "border-violet-400/40 bg-violet-500/15 text-violet-200")}>
          {review.status === "open" ? <GitBranch size={14} /> : <GitMerge size={14} />} {review.status === "open" ? "Ouverte" : "Revue soumise"}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/60">
        <span className="flex items-center gap-1.5">
          <span className="text-lg">{ex.author.avatar}</span>
          <strong className="text-white/85">{ex.author.name}</strong> ({ex.author.role}) souhaite fusionner
        </span>
        <code className="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-xs text-sky-200">{ex.sourceBranch}</code>
        <span>dans</span>
        <code className="rounded-md bg-white/10 px-1.5 py-0.5 text-xs">{ex.targetBranch}</code>
        <span className="chip border-white/10 bg-white/5">
          {LANGUAGE_META[ex.language]?.emoji} {LANGUAGE_META[ex.language]?.label ?? ex.language}
        </span>
        <span className="chip border-white/10 bg-white/5">
          {LEVEL_META[review.level].emoji} {LEVEL_META[review.level].label}
        </span>
        <span className="font-mono text-xs">
          <span className="text-emerald-400">+{stats.added}</span> <span className="text-rose-400">−{stats.removed}</span> · {ex.files.length} fichier{ex.files.length > 1 ? "s" : ""}
        </span>
      </div>

      {review.status === "submitted" && review.result ? (
        <div className="mt-6">
          <Results review={review} reward={reward} />
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_300px]">
          <div className="min-w-0">
            <div className="glass overflow-hidden">
              <button type="button" onClick={() => setDescOpen((o) => !o)} className="flex w-full items-center gap-2 px-5 py-3.5 text-left font-display font-bold">
                <ChevronDown size={16} className={clsx("transition", !descOpen && "-rotate-90")} /> Description de la merge request
              </button>
              {descOpen && (
                <div className="grid gap-4 border-t border-white/5 px-5 py-4 md:grid-cols-[1fr_260px]">
                  <Markdown className="text-sm">{ex.description}</Markdown>
                  <div className="rounded-2xl border border-sky-400/20 bg-sky-500/[0.07] p-4 text-sm">
                    <p className="text-xs font-bold tracking-wider text-sky-300 uppercase">Contexte</p>
                    <p className="mt-1.5 text-white/75">{ex.context}</p>
                  </div>
                </div>
              )}
            </div>
            <p className="mt-5 mb-3 flex items-center gap-2 text-sm text-white/55">
              <MessageSquare size={15} /> Cliquez sur une ligne pour la commenter · Maj + clic pour sélectionner plusieurs lignes.
            </p>
            <DiffView files={ex.files} comments={drafts} editable onAdd={addComment} onUpdate={updateComment} onDelete={deleteComment} />
          </div>

          <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
            <div className="glass p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-1.5 text-white/60">
                  <Clock size={15} /> Temps
                </span>
                <span className="font-semibold tabular-nums">{formatDuration(elapsed)}</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-sm">
                <span className="flex items-center gap-1.5 text-white/60">
                  <MessageSquare size={15} /> Commentaires
                </span>
                <span className="font-semibold tabular-nums">{drafts.length}</span>
              </div>
              <button type="button" onClick={() => setShowSubmit(true)} className="btn-primary mt-4 w-full">
                <Send size={16} /> Terminer la revue
              </button>
            </div>

            <div className="glass p-4">
              <p className="flex items-center gap-2 font-display font-bold">
                <Lightbulb size={16} className="text-amber-300" /> Besoin d&apos;un indice ?
              </p>
              <p className="mt-1 text-xs text-white/50">
                {freeHints > 0 ? `Vous disposez de ${freeHints} indice${freeHints > 1 ? "s" : ""} offert${freeHints > 1 ? "s" : ""} : aucune pénalité.` : "Chaque indice retire 5 points au score final."} Indices utilisés : {review.hintsUsed}.
              </p>
              <button type="button" onClick={askHint} disabled={hintBusy} className="btn-secondary mt-3 w-full py-2 text-sm">
                {hintBusy ? "Recherche…" : freeHints > 0 ? "Utiliser un indice offert" : "Obtenir un indice (−5 pts)"}
              </button>
              <AnimatePresence>
                {hint && (
                  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-3 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-sm">
                    <p className="text-amber-100">💡 {hint.hint}</p>
                    {hint.path && (
                      <button type="button" className="mt-2 text-xs font-semibold text-amber-200 underline underline-offset-2" onClick={() => document.getElementById(`file-${hint.path!.replace(/[^\w-]/g, "_")}`)?.scrollIntoView({ behavior: "smooth" })}>
                        Voir le fichier {hint.path}
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {drafts.length > 0 && (
              <div className="glass p-4">
                <p className="font-display font-bold">Vos commentaires</p>
                <ul className="mt-2 max-h-60 space-y-1.5 overflow-y-auto pr-1">
                  {drafts.map((c) => (
                    <li key={c.id}>
                      <button type="button" onClick={() => goTo(c.path, c.lineIndex)} className="flex w-full items-start gap-2 rounded-xl px-2 py-1.5 text-left text-xs hover:bg-white/5">
                        <span className={clsx("mt-1 h-2 w-2 shrink-0 rounded-full", SEVERITY_META[c.severity].dot)} />
                        <span className="min-w-0">
                          <span className="block font-semibold">
                            {CATEGORY_META[c.category].emoji} {CATEGORY_META[c.category].label}
                          </span>
                          <span className="line-clamp-2 text-white/55">{c.text}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="glass p-4">
              <p className="flex items-center gap-2 font-display font-bold">
                <ListChecks size={16} className="text-emerald-300" /> Checklist du relecteur
              </p>
              <ul className="mt-2 space-y-1">
                {CHECKLIST.map((item) => {
                  const on = checked.includes(item.id);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => setChecked((c) => (on ? c.filter((x) => x !== item.id) : [...c, item.id]))}
                        className={clsx("flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-sm transition hover:bg-white/5", on ? "text-white/45 line-through" : "text-white/80")}
                      >
                        <CheckCircle2 size={15} className={on ? "text-emerald-400" : "text-white/25"} />
                        {item.label}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-xs text-white/40">
                {checked.length}/{CHECKLIST.length} axes passés en revue
              </p>
            </div>
          </aside>
        </div>
      )}

      <AnimatePresence>
        {showSubmit && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[80] grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => setShowSubmit(false)}>
            <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0 }} className="glass-strong w-full max-w-lg p-6" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Terminer la revue">
              <h2 className="font-display text-2xl font-bold">Terminer la revue</h2>
              <p className="mt-1 text-sm text-white/55">
                {drafts.length} commentaire{drafts.length > 1 ? "s" : ""} · {formatDuration(elapsed)}
                {drafts.length === 0 && " — aucun commentaire : êtes-vous certain·e qu'il n'y a rien à signaler ?"}
              </p>
              <div className="mt-5 space-y-2">
                {VERDICTS.map((v) => (
                  <button key={v.id} type="button" onClick={() => setVerdict(v.id)} className={clsx("flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition", verdict === v.id ? "border-violet-400/60 bg-violet-500/15" : "border-white/10 bg-white/[0.03] hover:border-white/25")}>
                    <span className="text-2xl">{v.emoji}</span>
                    <span>
                      <span className="block font-semibold">{v.label}</span>
                      <span className="block text-sm text-white/55">{v.text}</span>
                    </span>
                  </button>
                ))}
              </div>
              <textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} maxLength={2000} placeholder="Synthèse pour l'auteur·e (facultatif)" className="input mt-4 resize-y text-sm" />
              <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={() => setShowSubmit(false)} className="btn-secondary">
                  Continuer la revue
                </button>
                <button type="button" onClick={submit} disabled={!verdict || submitting} className="btn-primary">
                  <Sparkles size={16} /> Soumettre et voir la correction
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
