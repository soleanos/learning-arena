"use client";

import clsx from "clsx";
import { Activity, Copy, Gift, KeyRound, Megaphone, Plus, Send, Shield, Trash2, Webhook } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { CoursesAdmin } from "@/components/admin/CoursesAdmin";
import { AnnouncementsAdmin } from "@/components/admin/AnnouncementsAdmin";
import { PlayersAdmin } from "@/components/admin/PlayersAdmin";
import { ClockAdmin } from "@/components/admin/ClockAdmin";
import { SeasonsAdmin } from "@/components/admin/SeasonsAdmin";
import { useApp } from "@/components/Providers";
import { PageHeader, Section } from "@/components/ui/Page";
import { ApiError } from "@/lib/client/api";
import { formatDate } from "@/lib/client/labels";
import { appPath } from "@/lib/paths";

interface Overview {
  llm: {
    mode: string;
    provider: string;
    guard: { userDailyTokens: number; userDailyRequests: number; globalDailyTokens: number; maxConcurrency: number; circuitThreshold: number; circuitCooldownMs: number; fallbackToMock: boolean };
    status: { activeCalls: number; queued: number; circuitOpen: boolean; openUntil: string | null };
    today: { requests: number; tokens: number; byPurpose?: Record<string, number> };
    topUsers: { userId: string; requests: number; tokens: number }[];
  };
  store: string;
  features: Record<string, boolean>;
  eventTypes: string[];
}
interface Hook {
  id: string;
  name: string;
  url: string;
  kind: "teams" | "generic";
  events: string[];
  enabled: boolean;
  lastDelivery: { at: string; status: number | null; ok: boolean; error?: string } | null;
  createdAt: string;
}

const KEY_STORAGE = "arena_admin_key";
const EVENT_LABELS: Record<string, string> = {
  "badge.earned": "Badge obtenu",
  "level.up": "Passage de niveau",
  "course.completed": "Parcours terminé",
  "throne.taken": "Trône conquis",
  "room.finished": "Salle terminée",
  "daily.podium": "Podium du défi du jour",
  "leaderboard.digest": "Récapitulatif hebdomadaire",
  "card.legendary": "Carte légendaire",
  "review.excellent": "Revue de code excellente",
  "season.started": "Début de saison",
  "season.ended": "Fin de saison et palmarès",
  "throne.reward": "Trône gardé jusqu'au bout",
  "course.publish_requested": "Parcours proposé à la publication",
  "course.published": "Parcours publié",
  test: "Message de test",
};

export default function AdminPage() {
  const { toast, economy, refreshUser, user } = useApp();
  const [key, setKey] = useState<string>("");
  const [keyInput, setKeyInput] = useState("");
  const [overview, setOverview] = useState<Overview | null>(null);
  const [hooks, setHooks] = useState<Hook[]>([]);
  const [denied, setDenied] = useState(false);
  const [form, setForm] = useState({ name: "", url: "", kind: "teams" as "teams" | "generic", events: ["*"] as string[] });
  const [secret, setSecret] = useState<string | null>(null);

  useEffect(() => {
    setKey(sessionStorage.getItem(KEY_STORAGE) ?? "");
  }, []);

  const call = useCallback(
    async <T,>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> => {
      const { json, ...rest } = init ?? {};
      const res = await fetch(appPath(`/api/v1${path}`), {
        ...rest,
        headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...(key ? { Authorization: `Bearer ${key}` } : {}), ...rest.headers },
        body: json !== undefined ? JSON.stringify(json) : rest.body,
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { detail?: string; title?: string } | null;
        throw new ApiError(data?.detail ?? data?.title ?? `Erreur ${res.status}`, res.status);
      }
      return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
    },
    [key],
  );

  const load = useCallback(async () => {
    try {
      const [o, h] = await Promise.all([call<Overview>("/admin/overview"), call<{ webhooks: Hook[] }>("/admin/webhooks")]);
      setOverview(o);
      setHooks(h.webhooks);
      setDenied(false);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) setDenied(true);
      else toast((e as Error).message, "error");
    }
  }, [call, toast]);

  useEffect(() => {
    if (key || economy?.isAdmin) void load();
    else if (economy) setDenied(true);
  }, [key, economy, load]);

  const saveKey = () => {
    sessionStorage.setItem(KEY_STORAGE, keyInput.trim());
    setKey(keyInput.trim());
    setKeyInput("");
  };

  const createHook = async () => {
    try {
      const res = await call<{ id: string; secret: string }>("/admin/webhooks", { method: "POST", json: { ...form, enabled: true } });
      setSecret(form.kind === "generic" ? res.secret : null);
      setForm({ name: "", url: "", kind: "teams", events: ["*"] });
      toast("Webhook créé.", "success");
      void load();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const testHook = async (id: string) => {
    try {
      const { delivery } = await call<{ delivery: { ok: boolean; status: number | null; error?: string } }>(`/admin/webhooks/${id}/test`, { method: "POST" });
      toast(delivery.ok ? `Message de test livré (HTTP ${delivery.status}).` : `Échec de livraison : ${delivery.error ?? delivery.status}`, delivery.ok ? "success" : "error");
      void load();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const deleteHook = async (id: string) => {
    if (!window.confirm("Supprimer définitivement ce webhook ?")) return;
    try {
      await call(`/admin/webhooks/${id}`, { method: "DELETE" });
      void load();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const digest = async () => {
    try {
      const res = await call<{ entries: number }>("/admin/digest", { method: "POST" });
      toast(`Récapitulatif publié (${res.entries} entrées).`, "success");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const refill = async () => {
    try {
      const res = await call<{ credited: number; wallet: { balance: number } }>("/admin/me/refill", { method: "POST" });
      toast(res.credited > 0 ? `+${res.credited} 💎 — solde : ${res.wallet.balance}` : `Solde déjà au plein (${res.wallet.balance} 💎).`, "success");
      void refreshUser();
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  if (denied && !overview) {
    return (
      <div className="mx-auto max-w-md px-4 py-20">
        <div className="glass-strong p-6 text-center">
          <Shield size={36} className="mx-auto text-violet-300" />
          <h1 className="mt-3 font-display text-2xl font-bold">Administration</h1>
          <p className="mt-1 text-sm text-white/55">Accès réservé. Connectez-vous avec un compte SSO listé dans ADMIN_EMAILS, saisissez la clé d&apos;administration (ADMIN_API_KEY) ou demandez l&apos;ajout de votre identifiant dans ADMIN_USER_IDS.</p>
          <form
            className="mt-5 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              saveKey();
            }}
          >
            <input type="password" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} className="input py-2.5 text-sm" placeholder="Clé d'administration" aria-label="Clé d'administration" autoComplete="off" />
            <button type="submit" className="btn-primary shrink-0" disabled={keyInput.trim().length < 24}>
              <KeyRound size={16} />
            </button>
          </form>
          <p className="mt-3 text-xs text-white/40">La clé reste dans cet onglet uniquement (sessionStorage).</p>
        </div>
      </div>
    );
  }
  if (!overview) return <div className="mx-auto max-w-6xl px-4 py-10"><div className="skeleton h-96" /></div>;

  const g = overview.llm.guard;
  const usagePct = Math.min(100, Math.round((overview.llm.today.tokens / Math.max(1, g.globalDailyTokens)) * 100));

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <PageHeader eyebrow="Exploitation" emoji="🛡️" title="Administration" subtitle="Consommation IA, garde-fous, intégrations Teams et webhooks, récompenses." />

      <div className="mt-8 grid gap-4 md:grid-cols-4">
        <div className="glass p-4">
          <p className="text-xs text-white/50 uppercase">Moteur IA</p>
          <p className="mt-1 font-display text-lg font-bold">{overview.llm.mode === "mock" ? "Démo (simulé)" : overview.llm.provider === "copilot" ? "Copilot local" : "IA générative"}</p>
          <p className="truncate text-xs text-white/50">Modèle défini dans la configuration serveur</p>
        </div>
        <div className="glass p-4">
          <p className="text-xs text-white/50 uppercase">Disjoncteur</p>
          <p className={clsx("mt-1 font-display text-lg font-bold", overview.llm.status.circuitOpen ? "text-rose-300" : "text-emerald-300")}>{overview.llm.status.circuitOpen ? "Ouvert (repli démo)" : "Fermé"}</p>
          <p className="text-xs text-white/50">
            {overview.llm.status.activeCalls}/{g.maxConcurrency} appels · {overview.llm.status.queued} en file
          </p>
        </div>
        <div className="glass p-4">
          <p className="text-xs text-white/50 uppercase">Requêtes du jour</p>
          <p className="mt-1 font-display text-lg font-bold tabular-nums">{overview.llm.today.requests}</p>
          <p className="text-xs text-white/50">max {g.userDailyRequests} / personne</p>
        </div>
        <div className="glass p-4">
          <p className="text-xs text-white/50 uppercase">Jetons du jour</p>
          <p className="mt-1 font-display text-lg font-bold tabular-nums">{overview.llm.today.tokens.toLocaleString("fr-FR")}</p>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className={clsx("h-full rounded-full", usagePct > 85 ? "bg-rose-400" : usagePct > 60 ? "bg-amber-400" : "bg-emerald-400")} style={{ width: `${usagePct}%` }} />
          </div>
          <p className="mt-1 text-xs text-white/50">
            {usagePct} % du budget global ({g.globalDailyTokens.toLocaleString("fr-FR")})
          </p>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="glass p-5">
          <p className="flex items-center gap-2 font-display font-bold">
            <Activity size={16} className="text-sky-300" /> Consommation par usage
          </p>
          <ul className="mt-3 space-y-1.5 text-sm">
            {Object.entries(overview.llm.today.byPurpose ?? {}).length === 0 && <li className="text-white/50">Aucun appel au modèle aujourd&apos;hui.</li>}
            {Object.entries(overview.llm.today.byPurpose ?? {})
              .sort((a, b) => b[1] - a[1])
              .map(([purpose, tokens]) => (
                <li key={purpose} className="flex justify-between">
                  <span className="text-white/70">{purpose}</span>
                  <span className="tabular-nums">
                    {tokens.toLocaleString("fr-FR")} jetons
                  </span>
                </li>
              ))}
          </ul>
        </div>
        <div className="glass p-5">
          <p className="font-display font-bold">Plus gros consommateurs du jour</p>
          <ul className="mt-3 space-y-1.5 text-sm">
            {overview.llm.topUsers.length === 0 && <li className="text-white/50">Rien à signaler.</li>}
            {overview.llm.topUsers.map((u) => (
              <li key={u.userId} className="flex justify-between gap-3">
                <span className="truncate font-mono text-xs text-white/60">{u.userId}</span>
                <span className="shrink-0 tabular-nums">
                  {u.requests} req · {u.tokens.toLocaleString("fr-FR")} jetons {u.tokens > g.userDailyTokens * 0.8 && <span className="text-amber-300">⚠</span>}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-white/40">
            Plafond individuel : {g.userDailyTokens.toLocaleString("fr-FR")} jetons/jour. Repli démo {g.fallbackToMock ? "activé" : "désactivé"}.
          </p>
        </div>
      </div>

      <PlayersAdmin call={call} myId={economy?.isAdmin ? (user?.id ?? null) : null} />

      <AnnouncementsAdmin call={call} />

      <CoursesAdmin call={call} onChange={() => void refreshUser()} />

      <ClockAdmin call={call} />

      <SeasonsAdmin call={call} />

      <Section title={<span className="flex items-center gap-2"><Webhook size={20} className="text-violet-300" /> Webhooks et Microsoft Teams</span>} subtitle="Publiez les réussites sur un canal Teams (workflow « Publier sur un canal lorsqu'une requête webhook est reçue ») ou vers vos outils via un webhook signé HMAC-SHA256.">
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <div className="glass h-fit p-5">
            <p className="font-display font-bold">Nouveau webhook</p>
            <div className="mt-3 flex gap-1 rounded-xl bg-black/20 p-1">
              {(["teams", "generic"] as const).map((k) => (
                <button key={k} type="button" onClick={() => setForm((f) => ({ ...f, kind: k }))} className={clsx("flex-1 rounded-lg py-2 text-sm font-semibold", form.kind === k ? "on-accent bg-violet-500 text-white" : "text-white/60")}>
                  {k === "teams" ? "Microsoft Teams" : "Générique (HMAC)"}
                </button>
              ))}
            </div>
            <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="input mt-3 py-2.5 text-sm" placeholder="Nom (ex. Canal Communauté Dev)" />
            <input value={form.url} onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))} className="input mt-2 py-2.5 font-mono text-xs" placeholder="https://…" />
            <p className="mt-3 text-xs font-semibold text-white/60">Événements</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              <button type="button" onClick={() => setForm((f) => ({ ...f, events: ["*"] }))} className={clsx("chip", form.events.includes("*") ? "border-violet-400/60 bg-violet-500/20 text-white" : "border-white/10 bg-white/5 text-white/60")}>
                Tous
              </button>
              {overview.eventTypes
                .filter((e) => e !== "test")
                .map((e) => {
                  const on = form.events.includes(e);
                  return (
                    <button key={e} type="button" onClick={() => setForm((f) => ({ ...f, events: on ? f.events.filter((x) => x !== e) : [...f.events.filter((x) => x !== "*"), e] }))} className={clsx("chip", on ? "border-violet-400/60 bg-violet-500/20 text-white" : "border-white/10 bg-white/5 text-white/60")}>
                      {EVENT_LABELS[e] ?? e}
                    </button>
                  );
                })}
            </div>
            <button type="button" onClick={createHook} disabled={form.name.trim().length < 2 || !form.url.startsWith("https://") || form.events.length === 0} className="btn-primary mt-4 w-full">
              <Plus size={16} /> Créer
            </button>
            {secret && (
              <div className="mt-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs">
                <p className="font-semibold text-amber-200">Secret de signature (affiché une seule fois)</p>
                <div className="mt-1 flex items-center gap-2">
                  <code className="flex-1 truncate">{secret}</code>
                  <button type="button" className="btn-ghost p-1" onClick={() => navigator.clipboard.writeText(secret)} aria-label="Copier le secret">
                    <Copy size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
          <div className="space-y-3">
            {hooks.length === 0 && <p className="glass p-5 text-sm text-white/50">Aucun webhook configuré. Astuce : la variable TEAMS_WEBHOOK_URL en crée un automatiquement.</p>}
            {hooks.map((h) => (
              <div key={h.id} className="glass flex flex-wrap items-center gap-3 p-4">
                <span className="text-2xl">{h.kind === "teams" ? "💬" : "🔗"}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{h.name}</p>
                  <p className="truncate font-mono text-xs text-white/45">{h.url}</p>
                  <p className="mt-1 text-xs text-white/55">
                    {h.events.includes("*") ? "Tous les événements" : h.events.map((e) => EVENT_LABELS[e] ?? e).join(", ")}
                    {h.lastDelivery && (
                      <span className={h.lastDelivery.ok ? "text-emerald-300" : "text-rose-300"}>
                        {" "}
                        · dernier envoi {formatDate(h.lastDelivery.at)} {h.lastDelivery.ok ? "✓" : `✗ ${h.lastDelivery.error ?? h.lastDelivery.status ?? ""}`}
                      </span>
                    )}
                  </p>
                </div>
                <button type="button" onClick={() => testHook(h.id)} className="btn-secondary py-2 text-sm">
                  <Send size={14} /> Tester
                </button>
                {h.id !== "env-teams" && (
                  <button type="button" onClick={() => deleteHook(h.id)} className="btn-ghost p-2 hover:text-rose-300" aria-label="Supprimer">
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </Section>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <div className="glass p-5">
          <p className="flex items-center gap-2 font-display font-bold">
            <Megaphone size={16} className="text-fuchsia-300" /> Récapitulatif hebdomadaire
          </p>
          <p className="mt-1 text-sm text-white/55">Publie le top 5 de la semaine et l&apos;équipe en tête. À planifier chaque lundi (cron, pipeline) : <code className="text-xs">POST /api/v1/admin/digest</code>.</p>
          <button type="button" onClick={digest} className="btn-secondary mt-4">
            Publier maintenant
          </button>
        </div>
        <div className="glass p-5">
          <p className="flex items-center gap-2 font-display font-bold">
            <Gift size={16} className="text-cyan-300" /> Récompenses par intégration
          </p>
          <p className="mt-1 text-sm text-white/55">
            Pour créditer, débiter, changer un niveau ou bannir, utilisez la section <strong>Joueurs</strong> ci-dessus. Les outils externes peuvent créditer via <code className="text-xs">POST /api/v1/admin/rewards</code> (idempotent).
          </p>
          {economy?.isAdmin && (
            <button type="button" onClick={refill} className="btn-secondary mt-4">
              💎 Recharger mon solde
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
