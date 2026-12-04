"use client";

import clsx from "clsx";
import { ArrowRight, History, Wand2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/components/Providers";
import { BusyOverlay } from "@/components/ui/BusyOverlay";
import { EmptyState, PageHeader, Section } from "@/components/ui/Page";
import { api } from "@/lib/client/api";
import { formatDate, LEVEL_META, ROLE_META } from "@/lib/client/labels";
import { SCENARIO_ROLES, type ScenarioRole, type ScenarioSummary } from "@arena/domain/practice-schemas";
import { LEVELS, type Level } from "@arena/domain/schemas";

const THEME_IDEAS: Record<ScenarioRole, string[]> = {
  ba: ["Un besoin flou du métier", "Une recette qui dérape", "Un arbitrage de périmètre", "Une conformité RGPD"],
  "lead-dev": ["Un incident en production", "Une dette technique bloquante", "Un conflit dans l'équipe", "Une estimation sous pression"],
  dev: ["Un bug intermittent", "Une revue de code tendue", "Une mise en production risquée", "Une faille de sécurité"],
};

export default function ScenariosPage() {
  const router = useRouter();
  const { toast } = useApp();
  const [role, setRole] = useState<ScenarioRole>("dev");
  const [level, setLevel] = useState<Level>("intermediaire");
  const [theme, setTheme] = useState("");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<ScenarioSummary[] | null>(null);

  useEffect(() => {
    api<{ scenarios: ScenarioSummary[] }>("/api/scenarios")
      .then((d) => setHistory(d.scenarios))
      .catch((e: Error) => toast(e.message, "error"));
  }, [toast]);

  const start = async () => {
    setBusy(true);
    try {
      const { id } = await api<{ id: string }>("/api/scenarios", { method: "POST", json: { role, level, theme: theme.trim() || null } });
      router.push(`/scenarios/${id}`);
    } catch (e) {
      setBusy(false);
      toast((e as Error).message, "error");
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <AnimatePresence>
        {busy && (
          <BusyOverlay
            title="Mise en place de la situation"
            messages={["Écriture du contexte…", "Distribution des rôles aux personnages…", "Préparation des pièces du dossier…", "Calibrage des indicateurs…"]}
            phases={["Contexte", "Personnages", "Dossier", "Premier tour"]}
          />
        )}
      </AnimatePresence>
      <PageHeader
        eyebrow="S'entraîner"
        emoji="🎭"
        title="Mises en situation"
        subtitle="Vivez une situation professionnelle réaliste, échangez avec les personnages, prenez des décisions et mesurez leurs conséquences. Un coach évalue chaque choix."
      />

      <div className="mt-8 grid gap-4 md:grid-cols-3">
        {SCENARIO_ROLES.map((r, i) => {
          const meta = ROLE_META[r];
          const active = role === r;
          return (
            <motion.button
              key={r}
              type="button"
              onClick={() => setRole(r)}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.08 }}
              whileHover={{ y: -4 }}
              className={clsx("glass relative overflow-hidden p-6 text-left transition", active ? "border-violet-400/60 ring-2 ring-violet-400/40" : "hover:border-white/25")}
            >
              <div className={clsx("pointer-events-none absolute inset-0 bg-gradient-to-br", meta.gradient)} />
              <div className="relative">
                <span className="text-5xl">{meta.emoji}</span>
                <p className="mt-3 font-display text-xl font-bold">{meta.label}</p>
                <p className="mt-1 text-sm text-white/65">{meta.tagline}</p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {meta.skills.map((s) => (
                    <span key={s} className="chip border-white/10 bg-white/5 text-white/70">
                      {s}
                    </span>
                  ))}
                </div>
              </div>
              {active && <span className="absolute top-4 right-4 chip border-violet-400/50 bg-violet-500/25 text-white">Sélectionné</span>}
            </motion.button>
          );
        })}
      </div>

      <div className="glass-strong mt-6 grid gap-6 p-6 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
        <div>
          <p className="text-sm font-semibold text-white/70">Niveau</p>
          <div className="mt-2 flex gap-2">
            {LEVELS.map((l) => (
              <button key={l} type="button" onClick={() => setLevel(l)} className={clsx("flex-1 rounded-xl border px-3 py-2.5 text-sm font-semibold transition", level === l ? "border-violet-400/60 bg-violet-500/15" : "border-white/10 bg-white/[0.03] text-white/65 hover:text-white")}>
                {LEVEL_META[l].emoji} {LEVEL_META[l].label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label htmlFor="scenario-theme" className="text-sm font-semibold text-white/70">
            Thème <span className="font-normal text-white/45">(facultatif)</span>
          </label>
          <input id="scenario-theme" value={theme} onChange={(e) => setTheme(e.target.value)} maxLength={200} placeholder="Ex. migration vers le cloud, audit de sécurité…" className="input mt-2" />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {THEME_IDEAS[role].map((t) => (
              <button key={t} type="button" onClick={() => setTheme(t)} className="chip border-white/10 bg-white/5 text-white/60 hover:text-white">
                <Wand2 size={11} /> {t}
              </button>
            ))}
          </div>
        </div>
        <button type="button" onClick={start} disabled={busy} className="btn-primary px-8 py-4 text-lg">
          Commencer <ArrowRight size={20} />
        </button>
      </div>

      <Section title={<span className="flex items-center gap-2"><History size={20} className="text-sky-300" /> Vos mises en situation</span>}>
        {history && history.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-2">
            {history.map((s) => (
              <Link key={s.id} href={`/scenarios/${s.id}`} className="glass flex items-center gap-4 p-4 transition hover:-translate-y-0.5 hover:border-violet-400/40">
                <span className="text-3xl">{s.emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{s.title}</span>
                  <span className="text-xs text-white/50">
                    {ROLE_META[s.role].emoji} {ROLE_META[s.role].label} · {LEVEL_META[s.level].label} · {formatDate(s.createdAt)}
                  </span>
                </span>
                {s.status === "completed" ? (
                  <span className={clsx("rounded-xl px-3 py-1 font-display font-bold tabular-nums", (s.score ?? 0) >= 75 ? "bg-emerald-500/15 text-emerald-200" : (s.score ?? 0) >= 50 ? "bg-amber-500/15 text-amber-200" : "bg-rose-500/15 text-rose-200")}>
                    {s.score}
                  </span>
                ) : (
                  <span className="chip border-sky-400/40 bg-sky-500/10 text-sky-200">En cours</span>
                )}
              </Link>
            ))}
          </div>
        ) : (
          <EmptyState emoji="🎬" title="Aucune mise en situation pour l'instant" text="Choisissez un rôle ci-dessus pour démarrer votre première situation." />
        )}
      </Section>
    </div>
  );
}
