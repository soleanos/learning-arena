"use client";

import { Clock, FastForward, RotateCcw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/Providers";
import { api } from "@/lib/client/api";
import type { PublicConfig } from "@arena/domain/schemas";
import { Section } from "@/components/ui/Page";

interface ClockView {
  allowed: boolean;
  simulated: boolean;
  now: string;
  realNow: string;
  offsetMs: number;
  setBy: string | null;
  setAt: string | null;
}

type Call = <T>(path: string, init?: RequestInit & { json?: unknown }) => Promise<T>;

const pad = (n: number) => String(n).padStart(2, "0");
const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const fmt = (iso: string) => new Date(iso).toLocaleString("fr-FR", { weekday: "short", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Simulation de la date du jour : saisons, trônes quotidiens, boosters, calendrier de l'Avent et boutique de Noël suivent l'horloge métier. */
export function ClockAdmin({ call }: { call: Call }) {
  const { toast, setConfig } = useApp();
  const [clock, setClock] = useState<ClockView | null>(null);
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);

  const apply = useCallback(
    async (view: ClockView) => {
      setClock(view);
      setTarget(toLocalInput(view.now));
      // Rafraîchit le bandeau « date simulée » de l'en-tête.
      setConfig(await api<PublicConfig>("/api/config"));
    },
    [setConfig],
  );

  useEffect(() => {
    call<ClockView>("/admin/clock")
      .then((view) => {
        setClock(view);
        setTarget(toLocalInput(view.now));
      })
      .catch((e: Error) => toast(e.message, "error"));
  }, [call, toast]);

  async function run(action: () => Promise<ClockView>, message: string) {
    setBusy(true);
    try {
      await apply(await action());
      toast(message, "success");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  const setAt = (iso: string) => run(() => call<ClockView>("/admin/clock", { method: "POST", json: { at: iso } }), `Date simulée : ${fmt(iso)}`);

  return (
    <Section
      title={
        <span className="flex items-center gap-2">
          <Clock size={20} className="text-cyan-300" /> Date du jour simulée
        </span>
      }
      subtitle="Testez les saisons, trônes quotidiens, boosters, l'événement de Noël… sans attendre. Le temps continue de s'écouler à partir de la date choisie, pour toute l'instance."
    >
      {!clock ? (
        <div className="skeleton h-28 rounded-2xl" />
      ) : !clock.allowed ? (
        <div className="glass p-5 text-sm text-white/60">
          Simulation désactivée sur cette instance. Activez-la avec <code className="font-mono">ADMIN_TIME_TRAVEL=true</code> (déconseillé en production : elle s&apos;applique à tous les utilisateurs).
        </div>
      ) : (
        <div className="glass grid gap-5 p-5 md:grid-cols-[1fr_auto]">
          <div className="space-y-1 text-sm">
            <p>
              <span className="text-white/55">Date réelle : </span>
              <span className="font-mono">{fmt(clock.realNow)}</span>
            </p>
            <p>
              <span className="text-white/55">Date de l&apos;application : </span>
              <span className={clock.simulated ? "font-mono font-bold text-amber-300" : "font-mono"}>{fmt(clock.now)}</span>
              {clock.simulated && <span className="ml-2 rounded-full border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-xs text-amber-200">simulée</span>}
            </p>
            {clock.simulated && clock.setBy && (
              <p className="text-xs text-white/45">
                Réglée par {clock.setBy}
                {clock.setAt ? ` le ${fmt(clock.setAt)}` : ""}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs text-white/55">
              Nouvelle date
              <input type="datetime-local" className="input mt-1 block py-2 text-sm" value={target} onChange={(e) => setTarget(e.target.value)} />
            </label>
            <button type="button" className="btn-primary py-2 text-sm" disabled={busy || !target} onClick={() => void setAt(new Date(target).toISOString())}>
              Appliquer
            </button>
            <button type="button" className="btn-secondary py-2 text-sm" disabled={busy} onClick={() => void setAt(new Date(Date.parse(clock.now) + 86_400_000).toISOString())}>
              <FastForward size={15} /> +1 jour
            </button>
            <button
              type="button"
              className="btn-secondary py-2 text-sm"
              disabled={busy || !clock.simulated}
              onClick={() => void run(() => call<ClockView>("/admin/clock", { method: "DELETE" }), "Retour à la date réelle.")}
            >
              <RotateCcw size={15} /> Date réelle
            </button>
          </div>
        </div>
      )}
    </Section>
  );
}
