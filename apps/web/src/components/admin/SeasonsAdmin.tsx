"use client";

import clsx from "clsx";
import { CalendarClock, Pencil, Plus, Square, Trophy, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/Providers";
import { Section } from "@/components/ui/Page";

export interface SeasonView {
  id: string;
  name: string;
  emoji: string;
  description: string;
  startsAt: string;
  endsAt: string;
  stoppedAt: string | null;
  effectiveEndsAt: string;
  status: "scheduled" | "active" | "ended" | "cancelled";
  finalized: boolean;
  participants: number | null;
  podium: { rank: number; name: string; avatar: string; xp: number }[];
}
interface SeasonList {
  current: SeasonView | null;
  upcoming: SeasonView[];
  past: SeasonView[];
  cancelled: SeasonView[];
}

type Call = <T>(path: string, init?: RequestInit & { json?: unknown }) => Promise<T>;

const STATUS: Record<SeasonView["status"], { label: string; cls: string }> = {
  active: { label: "En cours", cls: "border-emerald-400/50 bg-emerald-500/15 text-emerald-200" },
  scheduled: { label: "Programmée", cls: "border-cyan-400/50 bg-cyan-500/15 text-cyan-200" },
  ended: { label: "Terminée", cls: "border-white/15 bg-white/5 text-white/60" },
  cancelled: { label: "Annulée", cls: "border-rose-400/40 bg-rose-500/10 text-rose-200" },
};

/** Valeur pour <input type="datetime-local"> dans le fuseau du navigateur. */
const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fromLocalInput = (value: string) => new Date(value).toISOString();
const fmt = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

function defaultForm() {
  const start = new Date();
  start.setSeconds(0, 0);
  const end = new Date(start.getTime() + 28 * 86_400_000);
  return { name: "", emoji: "🌟", description: "", startsAt: toLocalInput(start.toISOString()), endsAt: toLocalInput(end.toISOString()) };
}

export function SeasonsAdmin({ call }: { call: Call }) {
  const { toast } = useApp();
  const [list, setList] = useState<SeasonList | null>(null);
  const [form, setForm] = useState(defaultForm);
  const [editing, setEditing] = useState<{ id: string; name: string; startsAt: string; endsAt: string; status: SeasonView["status"] } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setList(await call<SeasonList>("/admin/seasons"));
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }, [call, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (action: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try {
      await action();
      toast(success, "success");
      await load();
      return true;
    } catch (e) {
      toast((e as Error).message, "error");
      return false;
    } finally {
      setBusy(false);
    }
  };

  const create = async () => {
    const ok = await run(
      () => call("/admin/seasons", { method: "POST", json: { ...form, startsAt: fromLocalInput(form.startsAt), endsAt: fromLocalInput(form.endsAt) } }),
      `Saison « ${form.name} » créée.`,
    );
    if (ok) setForm(defaultForm());
  };

  const saveEdit = async () => {
    if (!editing) return;
    const json: Record<string, string> = { name: editing.name, endsAt: fromLocalInput(editing.endsAt) };
    if (editing.status === "scheduled") json.startsAt = fromLocalInput(editing.startsAt);
    if (await run(() => call(`/admin/seasons/${editing.id}`, { method: "PATCH", json }), "Saison mise à jour.")) setEditing(null);
  };

  const stop = async (s: SeasonView) => {
    const msg =
      s.status === "active"
        ? `Arrêter « ${s.name} » maintenant ? Le classement sera figé et les récompenses distribuées immédiatement.`
        : `Annuler la saison programmée « ${s.name} » ?`;
    if (!window.confirm(msg)) return;
    await run(() => call(`/admin/seasons/${s.id}/stop`, { method: "POST" }), s.status === "active" ? "Saison clôturée, récompenses distribuées." : "Saison annulée.");
  };

  const editable = [list?.current, ...(list?.upcoming ?? [])].filter((s): s is SeasonView => !!s);
  const history = [...(list?.past ?? []), ...(list?.cancelled ?? [])];

  return (
    <Section
      title={<span className="flex items-center gap-2"><CalendarClock size={20} className="text-amber-300" /> Saisons</span>}
      subtitle="Une saison ouvre un classement dédié (XP gagnée entre ses dates), un Trône de saison et des articles exclusifs en boutique. À la clôture, le classement est figé et les récompenses sont distribuées automatiquement."
    >
      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <div className="glass h-fit p-5">
          <p className="font-display font-bold">Nouvelle saison</p>
          <div className="mt-3 flex gap-2">
            <input value={form.emoji} onChange={(e) => setForm((f) => ({ ...f, emoji: e.target.value }))} className="input w-16 py-2.5 text-center text-lg" aria-label="Emoji" maxLength={8} />
            <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="input py-2.5 text-sm" placeholder="Nom (ex. Saison 1 · Printemps)" maxLength={60} />
          </div>
          <textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} className="input mt-2 min-h-16 py-2.5 text-sm" placeholder="Description (facultatif)" maxLength={280} />
          <label className="mt-3 block text-xs font-semibold text-white/60">
            Début
            <input type="datetime-local" value={form.startsAt} onChange={(e) => setForm((f) => ({ ...f, startsAt: e.target.value }))} className="input mt-1 py-2 text-sm" />
          </label>
          <label className="mt-2 block text-xs font-semibold text-white/60">
            Fin
            <input type="datetime-local" value={form.endsAt} onChange={(e) => setForm((f) => ({ ...f, endsAt: e.target.value }))} className="input mt-1 py-2 text-sm" />
          </label>
          <button type="button" onClick={create} disabled={busy || form.name.trim().length < 3 || !form.startsAt || !form.endsAt} className="btn-primary mt-4 w-full">
            <Plus size={16} /> Créer la saison
          </button>
        </div>

        <div className="space-y-3">
          {list && editable.length === 0 && <p className="glass p-5 text-sm text-white/50">Aucune saison en cours ni programmée.</p>}
          {editable.map((s) => (
            <div key={s.id} className={clsx("glass p-4", s.status === "active" && "border-emerald-400/30")}>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-3xl">{s.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {s.name}
                    <span className={clsx("chip text-[11px]", STATUS[s.status].cls)}>{STATUS[s.status].label}</span>
                  </p>
                  <p className="text-xs text-white/55">
                    Du {fmt(s.startsAt)} au {fmt(s.effectiveEndsAt)}
                  </p>
                </div>
                <button type="button" className="btn-secondary py-2 text-sm" onClick={() => setEditing({ id: s.id, name: s.name, startsAt: toLocalInput(s.startsAt), endsAt: toLocalInput(s.endsAt), status: s.status })}>
                  <Pencil size={14} /> Modifier
                </button>
                <button type="button" className="btn-ghost py-2 text-sm text-rose-300 hover:bg-rose-500/10" onClick={() => stop(s)} disabled={busy}>
                  <Square size={14} /> {s.status === "active" ? "Arrêter" : "Annuler"}
                </button>
              </div>
              {editing?.id === s.id && (
                <div className="mt-3 grid gap-2 rounded-2xl border border-white/10 bg-black/20 p-3 sm:grid-cols-3">
                  <input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="input py-2 text-sm sm:col-span-3" maxLength={60} aria-label="Nom" />
                  <label className="text-xs font-semibold text-white/60">
                    Début
                    <input type="datetime-local" value={editing.startsAt} disabled={editing.status !== "scheduled"} onChange={(e) => setEditing({ ...editing, startsAt: e.target.value })} className="input mt-1 py-2 text-sm disabled:opacity-50" />
                  </label>
                  <label className="text-xs font-semibold text-white/60">
                    Fin
                    <input type="datetime-local" value={editing.endsAt} onChange={(e) => setEditing({ ...editing, endsAt: e.target.value })} className="input mt-1 py-2 text-sm" />
                  </label>
                  <div className="flex items-end gap-2">
                    <button type="button" className="btn-primary flex-1 py-2 text-sm" onClick={saveEdit} disabled={busy || editing.name.trim().length < 3}>
                      Enregistrer
                    </button>
                    <button type="button" className="btn-ghost p-2" onClick={() => setEditing(null)} aria-label="Fermer">
                      <X size={16} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}

          {history.length > 0 && (
            <div className="glass p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-white/70">
                <Trophy size={14} className="text-amber-300" /> Historique
              </p>
              <ul className="mt-2 divide-y divide-white/5 text-sm">
                {history.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center gap-2 py-2">
                    <span>{s.emoji}</span>
                    <span className="font-medium">{s.name}</span>
                    <span className={clsx("chip text-[11px]", STATUS[s.status].cls)}>{STATUS[s.status].label}</span>
                    <span className="text-xs text-white/45">
                      {fmt(s.startsAt)} → {fmt(s.effectiveEndsAt)}
                      {s.participants !== null && ` · ${s.participants} participant${s.participants > 1 ? "s" : ""}`}
                    </span>
                    {s.podium.length > 0 && (
                      <span className="ml-auto text-xs text-white/70">
                        {s.podium.map((p) => `${["🥇", "🥈", "🥉"][p.rank - 1]} ${p.avatar} ${p.name}`).join("  ")}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </Section>
  );
}
