"use client";

import { Globe2, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/client/api";
import type { PublicationStatus } from "@arena/domain/views";
import { useApp } from "@/components/Providers";

type State = { status: PublicationStatus; note: string | null; adoptedFrom: string | null; uses: number };

/** Statut de partage d'un parcours et bouton « Proposer à la publication ». */
export function PublicationPanel({ courseId }: { courseId: string }) {
  const { toast } = useApp();
  const [state, setState] = useState<State | null>(null);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<State>(`/api/v1/courses/${courseId}/publication`)
      .then(setState)
      .catch(() => setState(null));
  }, [courseId]);

  async function submit() {
    setBusy(true);
    try {
      await api(`/api/v1/courses/${courseId}/publication`, { method: "POST", json: { message: message.trim() || undefined } });
      setState((s) => (s ? { ...s, status: "pending", note: null } : s));
      setOpen(false);
      toast("Proposition envoyée : les administrateurs vont la relire.", "success");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  if (!state) return null;
  if (state.adoptedFrom) {
    return (
      <p className="mt-4 flex items-center gap-2 rounded-2xl border border-sky-300/20 bg-sky-400/10 px-4 py-3 text-sm text-sky-50">
        <Globe2 size={16} /> Copie personnelle d&apos;un parcours existant : ta progression t&apos;appartient.
      </p>
    );
  }

  const canRequest = state.status === "private" || state.status === "rejected" || state.status === "withdrawn";
  return (
    <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Globe2 size={18} className="shrink-0 text-violet-200" />
        <p className="min-w-0 flex-1 basis-56 text-sm text-white/85">
          {state.status === "private" && "Ce parcours t'a plu ? Propose-le à la publication pour en faire profiter tout le monde (+150 💎 s'il est publié)."}
          {state.status === "pending" && "⏳ Proposition en cours de revue par les administrateurs."}
          {state.status === "public" && `🌍 Parcours public${state.uses ? ` · suivi par ${state.uses} apprenant${state.uses > 1 ? "s" : ""}` : ""}. Merci pour ta contribution !`}
          {state.status === "rejected" && "Proposition non retenue pour le moment."}
          {state.status === "withdrawn" && "Ce parcours a été retiré du catalogue public."}
          {state.note && <span className="mt-1 block text-white/65">Note de l&apos;administrateur : « {state.note} »</span>}
        </p>
        {canRequest && !open && (
          <button className="btn-secondary w-full text-sm sm:w-auto" onClick={() => setOpen(true)}>
            <Send size={14} /> {state.status === "private" ? "Proposer à la publication" : "Proposer à nouveau"}
          </button>
        )}
      </div>
      {open && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={400}
            placeholder="Un mot pour les administrateurs (facultatif)"
            className="flex-1 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-sm text-white outline-none focus:border-violet-400/50"
            aria-label="Message aux administrateurs"
          />
          <button className="btn-primary text-sm" onClick={submit} disabled={busy}>
            {busy ? "Envoi…" : "Envoyer"}
          </button>
          <button className="btn-ghost text-sm" onClick={() => setOpen(false)} disabled={busy}>
            Annuler
          </button>
        </div>
      )}
    </div>
  );
}
