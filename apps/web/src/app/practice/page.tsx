"use client";

import { ArrowRight, GitPullRequest, Monitor, Theater } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useApp } from "@/components/Providers";
import { PageHeader } from "@/components/ui/Page";
import { api } from "@/lib/client/api";
import { useHandheld } from "@/lib/client/device";
import { ROLE_META } from "@/lib/client/labels";
import type { ReviewInsights, ScenarioSummary } from "@arena/domain/practice-schemas";

export default function PracticePage() {
  const { config } = useApp();
  const handheld = useHandheld();
  const [reviews, setReviews] = useState<ReviewInsights | null>(null);
  const [scenarios, setScenarios] = useState<ScenarioSummary[] | null>(null);

  useEffect(() => {
    api<{ insights: ReviewInsights }>("/api/reviews").then((d) => setReviews(d.insights)).catch(() => undefined);
    api<{ scenarios: ScenarioSummary[] }>("/api/scenarios").then((d) => setScenarios(d.scenarios)).catch(() => undefined);
  }, []);

  const done = scenarios?.filter((s) => s.status === "completed") ?? [];
  const avg = done.length ? Math.round(done.reduce((s, x) => s + (x.score ?? 0), 0) / done.length) : null;

  const cards = [
    config?.features.reviewDojo !== false && {
      href: "/review",
      icon: GitPullRequest,
      emoji: "🔎",
      title: "Dojo de revue de code",
      text: "Des merge requests réalistes avec des pièges courants : sécurité, erreurs, performances, tests. Commentez ligne à ligne, statuez, puis découvrez la correction d'un expert.",
      stats: [
        { label: "Revues", value: reviews?.reviewsDone ?? 0 },
        { label: "Moyenne", value: reviews?.averageScore ?? "–" },
        { label: "Record", value: reviews?.bestScore ?? "–" },
      ],
      gradient: "from-violet-500/25 via-fuchsia-500/10",
      cta: "Relire une merge request",
      desktop: true,
    },
    config?.features.scenarios !== false && {
      href: "/scenarios",
      icon: Theater,
      emoji: "🎭",
      title: "Mises en situation",
      text: "Incidents, arbitrages, besoins flous : incarnez un·e BA, un·e lead dev ou un·e développeur·se, dialoguez avec les personnages et mesurez l'effet de vos décisions.",
      stats: [
        { label: "Terminées", value: done.length },
        { label: "Moyenne", value: avg ?? "–" },
        { label: "Rôles joués", value: new Set(done.map((s) => s.role)).size },
      ],
      gradient: "from-emerald-500/25 via-teal-500/10",
      cta: "Choisir un rôle",
    },
  ].filter(Boolean) as { href: string; icon: typeof Theater; emoji: string; title: string; text: string; stats: { label: string; value: string | number }[]; gradient: string; cta: string; desktop?: boolean }[];
  // Sur téléphone, les formats sans clavier passent devant.
  if (handheld) cards.sort((a, b) => Number(!!a.desktop) - Number(!!b.desktop));

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <PageHeader eyebrow="S'entraîner" title="Mettez vos compétences à l'épreuve" subtitle="Deux formats d'entraînement inspirés du quotidien des équipes, évalués par un coach IA et récompensés en XP et en gemmes." />
      <div className="mt-6 grid gap-4 sm:mt-8 sm:gap-6 md:grid-cols-2">
        {cards.map((c, i) => (
          <motion.div key={c.href} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }}>
            <Link href={c.href} className="glass group relative flex h-full flex-col overflow-hidden p-5 transition sm:p-7 hover:-translate-y-1 hover:border-violet-400/40">
              <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${c.gradient} to-transparent opacity-80`} />
              <div className="relative flex flex-1 flex-col">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-5xl sm:text-6xl">{c.emoji}</span>
                  {c.desktop && (
                    <span className="chip border-white/15 bg-white/5 text-white/70">
                      <Monitor size={12} aria-hidden /> Idéal sur ordinateur
                    </span>
                  )}
                </div>
                <h2 className="mt-3 font-display text-xl font-bold sm:mt-4 sm:text-2xl">{c.title}</h2>
                <p className="mt-2 flex-1 text-white/65">{c.text}</p>
                <div className="mt-5 grid grid-cols-3 gap-2 sm:mt-6">
                  {c.stats.map((s) => (
                    <div key={s.label} className="rounded-2xl bg-white/5 p-3 text-center">
                      <p className="font-display text-xl font-bold tabular-nums">{s.value}</p>
                      <p className="text-[11px] text-white/50">{s.label}</p>
                    </div>
                  ))}
                </div>
                <span className="btn-primary mt-5 self-stretch sm:mt-6 sm:self-start">
                  {c.cta} <ArrowRight size={17} className="transition group-hover:translate-x-1" />
                </span>
              </div>
            </Link>
          </motion.div>
        ))}
      </div>
      {config?.features.scenarios !== false && (
        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          {Object.entries(ROLE_META).map(([id, r]) => (
            <Link key={id} href="/scenarios" className="glass flex items-center gap-3 p-4 transition hover:border-white/25">
              <span className="text-3xl">{r.emoji}</span>
              <span>
                <span className="block font-semibold">{r.label}</span>
                <span className="block text-xs text-white/50">{r.tagline}</span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
