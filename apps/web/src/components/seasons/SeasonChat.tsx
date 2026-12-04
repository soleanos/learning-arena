"use client";

import clsx from "clsx";
import { MessageCircle, Send, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useApp } from "@/components/Providers";
import { Avatar } from "@/components/ui/Avatar";
import { v1 } from "@/lib/client/api";

interface ChatMessage {
  id: string;
  name: string;
  avatar: string;
  text: string;
  at: string;
  frame: string | null;
  title: string | null;
  isMe: boolean;
}
interface ChatResponse {
  season: { id: string; name: string; emoji: string } | null;
  open: boolean;
  messages: ChatMessage[];
}

const POLL_MS = 5000;
const MAX_LENGTH = 280;
const time = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/** Chat partagé de la saison en cours : rafraîchi toutes les 5 s (uniquement les nouveaux messages), en pause si l'onglet est masqué. */
export function SeasonChat() {
  const { toast, economy } = useApp();
  const [chat, setChat] = useState<ChatResponse | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLUListElement>(null);
  const lastAt = useRef<string | null>(null);
  const stickToBottom = useRef(true);

  const merge = useCallback((incoming: ChatResponse, replace: boolean) => {
    setChat((current) => {
      const base = replace || !current || current.season?.id !== incoming.season?.id ? [] : current.messages;
      const known = new Set(base.map((m) => m.id));
      const messages = [...base, ...incoming.messages.filter((m) => !known.has(m.id))].slice(-100);
      lastAt.current = messages.at(-1)?.at ?? lastAt.current;
      return { ...incoming, messages };
    });
  }, []);

  const poll = useCallback(
    async (full = false) => {
      try {
        const since = !full && lastAt.current ? `?since=${encodeURIComponent(lastAt.current)}` : "";
        merge(await v1<ChatResponse>(`/seasons/current/chat${since}`), full);
      } catch {
        // une erreur ponctuelle de rafraîchissement ne doit pas interrompre la lecture
      }
    },
    [merge],
  );

  useEffect(() => {
    void poll(true);
    let tick = 0;
    const id = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      // resynchronisation complète toutes les minutes pour refléter les messages modérés
      void poll(++tick % 12 === 0);
    }, POLL_MS);
    return () => clearInterval(id);
  }, [poll]);

  useEffect(() => {
    const el = listRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [chat?.messages.length]);

  const send = async () => {
    const value = text.trim();
    if (!value) return;
    setSending(true);
    try {
      await v1("/seasons/current/chat", { method: "POST", json: { text: value } });
      setText("");
      stickToBottom.current = true;
      await poll();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setSending(false);
    }
  };

  const remove = async (m: ChatMessage) => {
    if (!chat?.season || !window.confirm(`Supprimer le message de ${m.name} ?`)) return;
    try {
      await v1(`/admin/seasons/${chat.season.id}/chat/${m.id}`, { method: "DELETE" });
      setChat((c) => (c ? { ...c, messages: c.messages.filter((x) => x.id !== m.id) } : c));
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  if (chat && !chat.season) return null;

  return (
    <section className="glass flex h-[26rem] flex-col p-4" aria-label="Chat de la saison">
      <p className="flex items-center gap-2 font-display font-bold">
        <MessageCircle size={16} className="text-cyan-300" /> Chat de la saison
      </p>
      <ul
        ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        className="mt-3 -mx-1 flex-1 space-y-2.5 overflow-y-auto px-1"
        aria-live="polite"
      >
        {!chat && <li className="skeleton h-12" />}
        {chat?.messages.length === 0 && <li className="py-6 text-center text-sm text-white/45">Soyez le premier à encourager les autres ! 💬</li>}
        {chat?.messages.map((m) => (
          <li key={m.id} className={clsx("group flex gap-2", m.isMe && "flex-row-reverse")}>
            <Avatar emoji={m.avatar} frame={m.frame ? `frame-${m.frame}` : null} size={30} />
            <div className={clsx("max-w-[80%] rounded-2xl px-3 py-1.5 text-sm", m.isMe ? "bg-violet-500/25" : "bg-white/[0.06]")}>
              <p className="flex items-baseline gap-1.5 text-[11px] text-white/50">
                <span className="truncate font-semibold text-white/80">{m.isMe ? "Vous" : m.name}</span>
                {m.title && <span className="truncate">· {m.title}</span>}
                <span className="shrink-0">{time(m.at)}</span>
                {economy?.isAdmin && (
                  <button type="button" onClick={() => void remove(m)} className="ml-auto opacity-0 transition group-hover:opacity-100 focus:opacity-100 hover:text-rose-300" aria-label={`Supprimer le message de ${m.name}`}>
                    <Trash2 size={12} />
                  </button>
                )}
              </p>
              <p className="break-words whitespace-pre-wrap">{m.text}</p>
            </div>
          </li>
        ))}
      </ul>
      {chat?.open ? (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_LENGTH} className="input py-2 text-sm" placeholder="Votre message…" aria-label="Message" disabled={sending} />
          <button type="submit" className="btn-primary shrink-0 px-3" disabled={sending || !text.trim()} aria-label="Envoyer">
            <Send size={15} />
          </button>
        </form>
      ) : (
        chat && <p className="mt-3 text-center text-xs text-white/45">Le chat est fermé : la saison est terminée.</p>
      )}
    </section>
  );
}
