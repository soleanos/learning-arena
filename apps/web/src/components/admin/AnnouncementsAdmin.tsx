"use client";

import { Megaphone, Send, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { Announcement } from "@arena/domain/announcements";
import { AnnouncementCard } from "@/components/AnnouncementBanner";
import { useApp } from "@/components/Providers";
import { Section } from "@/components/ui/Page";

type Call = <T>(path: string, init?: RequestInit & { json?: unknown }) => Promise<T>;

export function AnnouncementsAdmin({ call }: { call: Call }) {
  const { toast } = useApp();
  const [active, setActive] = useState<Announcement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await call<{ announcement: Announcement | null }>("/admin/announcements");
      setActive(result.announcement);
      setLoaded(true);
      setLoadError(null);
    } catch (e) {
      setLoadError((e as Error).message);
      toast((e as Error).message, "error");
    }
  }, [call, toast]);

  useEffect(() => { void load(); }, [load]);

  async function publish() {
    setBusy(true);
    try {
      const result = await call<{ announcement: Announcement }>("/admin/announcements", { method: "POST", json: { title: title.trim(), message: message.trim() } });
      setActive(result.announcement);
      setTitle("");
      setMessage("");
      window.dispatchEvent(new Event("arena:announcement"));
      toast("Annonce publiée pour tous les utilisateurs.", "success");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm("Retirer l'annonce affichée pour tous les utilisateurs ?")) return;
    setBusy(true);
    try {
      await call("/admin/announcements", { method: "DELETE" });
      setActive(null);
      window.dispatchEvent(new Event("arena:announcement"));
      toast("Annonce retirée.", "success");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section title={<span className="flex items-center gap-2"><Megaphone size={20} className="text-violet-300" /> Annonces en direct</span>} subtitle="Un bandeau visible sur toutes les pages, actualisé sous 5 secondes sans rechargement. L'annonce reste affichée jusqu'à son retrait ou son remplacement.">
      {loadError && <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 text-sm text-rose-200"><p>{loadError}</p><button className="btn-secondary" onClick={() => void load()}>Réessayer</button></div>}
      {!loaded ? (!loadError && <div className="skeleton h-24" />) : active ? (
        <div className="mb-5">
          <AnnouncementCard announcement={active} />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-white/70">Annonce active · publiée le {new Date(active.publishedAt).toLocaleString("fr-FR")}</p>
            <button className="btn-ghost text-sm text-rose-200" disabled={busy} onClick={remove}><Trash2 size={16} /> Retirer l'annonce</button>
          </div>
        </div>
      ) : <p className="mb-4 text-sm text-white/70">Aucune annonce active.</p>}
      <form className="glass p-5" onSubmit={(e) => { e.preventDefault(); void publish(); }}>
        <label className="block text-sm font-semibold">Titre
          <input className="input mt-2" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} required disabled={busy} placeholder="Ex. Une nouvelle saison commence !" />
        </label>
        <label className="mt-4 block text-sm font-semibold">Message
          <textarea className="input mt-2 min-h-28 resize-y" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={1000} required disabled={busy} placeholder="Partagez une information avec toute la communauté…" />
        </label>
        <p className="mt-1 text-right text-xs text-white/70">{message.length}/1000</p>
        {title.trim() && message.trim() && <div className="mt-4"><p className="mb-2 text-sm text-white/70">Aperçu du bandeau</p><AnnouncementCard announcement={{ title, message }} /></div>}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-white/70">{active ? "Publier remplacera l'annonce actuelle." : "Diffusion à tous les utilisateurs."}</p>
          <button className="btn-primary" disabled={busy || !loaded || !title.trim() || !message.trim()}><Send size={16} /> {busy ? "En cours…" : active ? "Remplacer l'annonce" : "Publier l'annonce"}</button>
        </div>
      </form>
    </Section>
  );
}
