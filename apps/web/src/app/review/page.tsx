"use client";

import clsx from "clsx";
import { ArrowRight, BookOpenCheck, GitPullRequest, History, Target, Wand2 } from "lucide-react";
import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/components/Providers";
import { BusyOverlay } from "@/components/ui/BusyOverlay";
import { EmptyState, PageHeader, Section, Stat } from "@/components/ui/Page";
import { api } from "@/lib/client/api";
import { CATEGORY_META, formatDate, LANGUAGE_META, LEVEL_META } from "@/lib/client/labels";
import { REVIEW_CATEGORIES, REVIEW_LANGUAGES, type ReviewCategory, type ReviewInsights, type ReviewSummary } from "@arena/domain/practice-schemas";
import { LEVELS, type Level } from "@arena/domain/schemas";

const MOCK_LANGUAGES = ["javascript", "python", "java"];
const TOPIC_IDEAS = ["Spring Boot : architecture hexagonale", "API REST avec pagination", "Migration de schéma SQL", "Authentification JWT", "Traitement par lots asynchrone"];

export default function ReviewDojoPage() {
  const router = useRouter();
  const { config, toast } = useApp();
  const [data, setData] = useState<{ reviews: ReviewSummary[]; insights: ReviewInsights } | null>(null);
  const [language, setLanguage] = useState<string | null>(null);
  const [level, setLevel] = useState<Level>("intermediaire");
  const [focus, setFocus] = useState<ReviewCategory | null>(null);
  const [topic, setTopic] = useState("");
  const [busy, setBusy] = useState(false);
  const mock = config?.llmMode === "mock";
  const languages = mock ? MOCK_LANGUAGES : [...REVIEW_LANGUAGES];

  useEffect(() => {
    api<{ reviews: ReviewSummary[]; insights: ReviewInsights }>("/api/reviews")
      .then((d) => {
        setData(d);
        setLevel(d.insights.recommendedLevel);
      })
      .catch((e: Error) => toast(e.message, "error"));
  }, [toast]);

  const start = async () => {
    setBusy(true);
    try {
      const { id } = await api<{ id: string }>("/api/reviews", { method: "POST", json: { language, level, focus, topic: topic.trim() || null } });
      router.push(`/review/${id}`);
    } catch (e) {
      setBusy(false);
      toast((e as Error).message, "error");
    }
  };

  const insights = data?.insights;
  const open = data?.reviews.filter((r) => r.status === "open") ?? [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <AnimatePresence>
        {busy && (
          <BusyOverlay
            title="Préparation de votre merge request"
            messages={["Rédaction d'un code crédible…", "Dissimulation de pièges réalistes…", "Rédaction de la description de la MR…", "Préparation de la grille de correction…"]}
            phases={["Choix du contexte métier", "Écriture du diff", "Insertion des pièges", "Grille de correction"]}
          />
        )}
      </AnimatePresence>

      <PageHeader
        eyebrow="S'entraîner"
        emoji="🔎"
        title="Dojo de revue de code"
        subtitle="Relisez des merge requests réalistes truffées de pièges courants, commentez comme en équipe, puis comparez votre revue à celle d'un expert."
      />

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="glass-strong p-6 lg:col-span-2">
          <h2 className="flex items-center gap-2 font-display text-xl font-bold">
            <GitPullRequest size={20} className="text-violet-300" /> Nouvelle merge request
          </h2>

          <p className="mt-6 text-sm font-semibold text-white/70">1. Langage</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => setLanguage(null)} className={clsx("chip px-3.5 py-2 text-sm transition", language === null ? "border-violet-400/60 bg-violet-500/20 text-white" : "border-white/10 bg-white/5 text-white/65 hover:text-white")}>
              🎲 Au choix de l&apos;IA
            </button>
            {languages.map((l) => (
              <button key={l} type="button" onClick={() => setLanguage(l)} className={clsx("chip px-3.5 py-2 text-sm transition", language === l ? "border-violet-400/60 bg-violet-500/20 text-white" : "border-white/10 bg-white/5 text-white/65 hover:text-white")}>
                {LANGUAGE_META[l]?.emoji} {LANGUAGE_META[l]?.label ?? l}
              </button>
            ))}
          </div>
          {mock && <p className="mt-2 text-xs text-amber-200/80">Mode démo : trois merge requests préparées (JavaScript, Python, Java). Branchez un modèle pour en générer à l&apos;infini, dans neuf langages.</p>}

          <p className="mt-6 text-sm font-semibold text-white/70">2. Niveau</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {LEVELS.map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setLevel(l)}
                className={clsx("rounded-2xl border p-4 text-left transition", level === l ? "border-violet-400/60 bg-violet-500/15" : "border-white/10 bg-white/[0.03] hover:border-white/25")}
              >
                <span className="flex items-center justify-between">
                  <span className="font-display font-bold">
                    {LEVEL_META[l].emoji} {LEVEL_META[l].label}
                  </span>
                  {insights?.recommendedLevel === l && <span className="chip border-emerald-400/40 bg-emerald-500/15 text-[10px] text-emerald-200">Recommandé</span>}
                </span>
                <span className="mt-1 block text-xs text-white/55">{LEVEL_META[l].hint}</span>
              </button>
            ))}
          </div>

          <label htmlFor="review-topic" className="mt-6 block text-sm font-semibold text-white/70">
            3. Sujet de la MR <span className="font-normal text-white/45">(facultatif)</span>
          </label>
          <input id="review-topic" value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={200} placeholder="Ex. Spring Boot, mise en place d'une architecture hexagonale…" className="input mt-2" />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {TOPIC_IDEAS.map((t) => (
              <button key={t} type="button" onClick={() => setTopic(t)} className="chip border-white/10 bg-white/5 text-white/60 hover:text-white">
                <Wand2 size={11} /> {t}
              </button>
            ))}
          </div>
          {topic.trim() && language === null && !mock && <p className="mt-2 text-xs text-white/50">Langage « Au choix de l&apos;IA » : il sera adapté au sujet.</p>}
          {topic.trim() && mock && <p className="mt-2 text-xs text-amber-200/80">Mode démo : le sujet est ignoré, une MR préparée sera ouverte.</p>}

          <p className="mt-6 text-sm font-semibold text-white/70">
            4. Pièges à travailler <span className="font-normal text-white/45">(facultatif)</span>
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => setFocus(null)} className={clsx("chip px-3 py-1.5 transition", focus === null ? "border-violet-400/60 bg-violet-500/20 text-white" : "border-white/10 bg-white/5 text-white/60 hover:text-white")}>
              Tous les pièges
            </button>
            {REVIEW_CATEGORIES.map((c) => (
              <button key={c} type="button" onClick={() => setFocus(c)} className={clsx("chip px-3 py-1.5 transition", focus === c ? CATEGORY_META[c].tone : "border-white/10 bg-white/5 text-white/60 hover:text-white")}>
                {CATEGORY_META[c].emoji} {CATEGORY_META[c].label}
                {insights?.recommendedFocus === c && <Target size={12} className="text-emerald-300" />}
              </button>
            ))}
          </div>
          {insights?.recommendedFocus && (
            <p className="mt-2 text-xs text-white/50">
              <Target size={12} className="inline text-emerald-300" /> Suggestion : vos revues passées montrent une marge de progression sur « {CATEGORY_META[insights.recommendedFocus].label} ».
            </p>
          )}

          <button type="button" onClick={start} disabled={busy} className="btn-primary mt-8 w-full py-4 text-lg">
            Ouvrir la merge request <ArrowRight size={20} />
          </button>
        </div>

        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-3 gap-3 lg:grid-cols-1 xl:grid-cols-3">
            <Stat label="Revues" value={insights?.reviewsDone ?? "–"} />
            <Stat label="Moyenne" value={insights?.averageScore != null ? `${insights.averageScore}` : "–"} hint="sur 100" />
            <Stat label="Record" value={insights?.bestScore != null ? `${insights.bestScore}` : "–"} hint="sur 100" tone="text-amber-200" />
          </div>
          <div className="glass p-5">
            <p className="font-display font-bold">Taux de détection par thème</p>
            {insights && insights.categoryRates.length > 0 ? (
              <ul className="mt-4 space-y-3">
                {insights.categoryRates.map((r) => {
                  const pct = r.total ? Math.round((r.found / r.total) * 100) : 0;
                  return (
                    <li key={r.category}>
                      <div className="flex justify-between text-xs">
                        <span>
                          {CATEGORY_META[r.category].emoji} {CATEGORY_META[r.category].label}
                        </span>
                        <span className="text-white/55 tabular-nums">
                          {r.found}/{r.total} · {pct} %
                        </span>
                      </div>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
                        <div className={clsx("h-full rounded-full", pct >= 75 ? "bg-emerald-400" : pct >= 45 ? "bg-amber-400" : "bg-rose-400")} style={{ width: `${pct}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-3 text-sm text-white/50">Vos statistiques apparaîtront après votre première revue.</p>
            )}
          </div>
        </div>
      </div>

      {open.length > 0 && (
        <Section title="Revues en cours" subtitle="Reprenez là où vous vous étiez arrêté·e.">
          <div className="grid gap-3 md:grid-cols-2">
            {open.map((r) => (
              <Link key={r.id} href={`/review/${r.id}`} className="glass flex items-center gap-4 p-4 transition hover:-translate-y-0.5 hover:border-violet-400/40">
                <span className="text-2xl">{LANGUAGE_META[r.language]?.emoji ?? "📄"}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{r.title}</span>
                  <span className="text-xs text-white/50">
                    {LEVEL_META[r.level].label} · ouverte le {formatDate(r.createdAt)}
                  </span>
                </span>
                <ArrowRight size={18} className="text-white/40" />
              </Link>
            ))}
          </div>
        </Section>
      )}

      <Section title={<span className="flex items-center gap-2"><BookOpenCheck size={20} className="text-amber-300" /> Carnet de pièges</span>} subtitle="Les leçons tirées de vos revues : celles que vous avez manquées sont signalées.">
        {insights && insights.lessons.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {insights.lessons.map((l, i) => (
              <div key={i} className={clsx("glass p-4", l.missed && "border-amber-400/30")}>
                <div className="flex items-center gap-2">
                  <span className={clsx("chip", CATEGORY_META[l.category].tone)}>
                    {CATEGORY_META[l.category].emoji} {CATEGORY_META[l.category].label}
                  </span>
                  {l.missed && <span className="chip border-amber-400/40 bg-amber-500/10 text-amber-200">À revoir</span>}
                </div>
                <p className="mt-2 font-semibold">{l.title}</p>
                <p className="mt-1 text-sm text-white/65">{l.lesson}</p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState emoji="📓" title="Votre carnet est vide" text="Chaque revue soumise y ajoute les pièges rencontrés, pour réviser en un coup d'œil." />
        )}
      </Section>

      <Section title={<span className="flex items-center gap-2"><History size={20} className="text-sky-300" /> Historique</span>}>
        {data && data.reviews.some((r) => r.status === "submitted") ? (
          <div className="glass divide-y divide-white/5 overflow-hidden">
            {data.reviews
              .filter((r) => r.status === "submitted")
              .map((r) => (
                <Link key={r.id} href={`/review/${r.id}`} className="flex items-center gap-4 px-5 py-3.5 transition hover:bg-white/[0.04]">
                  <span className="text-xl">{LANGUAGE_META[r.language]?.emoji ?? "📄"}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{r.title}</span>
                    <span className="text-xs text-white/45">
                      {LEVEL_META[r.level].label} · {formatDate(r.createdAt)}
                    </span>
                  </span>
                  <span className={clsx("rounded-xl px-3 py-1 font-display font-bold tabular-nums", (r.score ?? 0) >= 80 ? "bg-emerald-500/15 text-emerald-200" : (r.score ?? 0) >= 50 ? "bg-amber-500/15 text-amber-200" : "bg-rose-500/15 text-rose-200")}>
                    {r.score ?? "–"}
                  </span>
                </Link>
              ))}
          </div>
        ) : (
          <EmptyState emoji="🧾" title="Aucune revue soumise pour l'instant" text="Votre première revue apparaîtra ici avec son score." />
        )}
      </Section>
    </div>
  );
}
