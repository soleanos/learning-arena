"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import clsx from "clsx";
import { ArrowUp, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { streamText } from "@/lib/client/api";
import type { ChatMessage } from "@arena/domain/schemas";
import { Markdown } from "@/components/Markdown";
import { Mascot } from "@/components/Mascot";
import { useApp } from "@/components/Providers";
import { useCompanion } from "@/components/companions/useCompanion";

const STARTERS = ["Explique-moi autrement 🤔", "Donne-moi un exemple concret", "Un indice, s'il te plaît 💡", "Pourquoi c'est important ?"];

export function TutorPanel({ stepId, courseId, docked = false, open: openProp, onOpenChange, headerTrigger = false }: {
  stepId?: string;
  courseId?: string;
  docked?: boolean;
  /** Ouverture contrôlée par le parent (ex. bouton dans l'en-tête de l'étape). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Sur téléphone, le parent affiche déjà un bouton dans son en-tête : le bouton flottant ne masque plus les actions du bas. */
  headerTrigger?: boolean;
}) {
  const { config, toast } = useApp();
  const { name } = useCompanion();
  const [openState, setOpenState] = useState(false);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : openState;
  const setOpen = (next: boolean | ((current: boolean) => boolean)) => {
    const value = typeof next === "function" ? next(open) : next;
    if (controlled) onOpenChange?.(value);
    else setOpenState(value);
  };
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const reducedMotion = useReducedMotion();
  const enabled = !config || config.features.tutor;

  useEffect(() => {
    onOpenChange?.(open && enabled);
  }, [open, enabled, onOpenChange]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: reducedMotion ? "instant" : "smooth" });
  }, [messages, reducedMotion]);

  useEffect(() => {
    setMessages([]);
    return () => abortRef.current?.abort();
  }, [stepId]);

  if (config && !config.features.tutor) return null;

  async function send(text: string) {
    const content = text.trim();
    if (!content || streaming) return;
    setInput("");
    const next: ChatMessage[] = [...messages, { role: "user", content }];
    setMessages([...next, { role: "assistant", content: "" }]);
    setStreaming(true);
    abortRef.current = new AbortController();
    try {
      await streamText("/api/tutor", { stepId, courseId, messages: next.slice(-12) }, (full) => setMessages([...next, { role: "assistant", content: full }]), abortRef.current.signal);
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        toast((error as Error).message, "error");
        setMessages(next);
      }
    } finally {
      setStreaming(false);
    }
  }

  return (
    <>
      <motion.button
        whileHover={reducedMotion ? undefined : { scale: 1.06 }}
        whileTap={reducedMotion ? undefined : { scale: 0.95 }}
        onClick={() => setOpen((o) => !o)}
        className={clsx("no-print fixed bottom-[max(1rem,env(safe-area-inset-bottom))] z-[60] items-center gap-2 rounded-full border border-violet-400/40 bg-ink-800/90 p-1 shadow-[0_10px_40px_-10px_rgb(139_92_246/0.8)] backdrop-blur-xl sm:bottom-5 sm:py-1.5 sm:pr-4 sm:pl-1.5", docked ? "right-4 sm:right-5" : "left-4 sm:left-5", headerTrigger && !docked ? "hidden sm:flex" : "flex")}
        aria-expanded={open}
        aria-label={`Demander de l'aide à ${name}`}
        title={`Demander de l'aide à ${name}`}
      >
        <Mascot size={40} />
        <span className="hidden text-sm font-semibold sm:inline">{open ? "Fermer" : "Une question ?"}</span>
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.aside
            initial={reducedMotion ? false : { opacity: 0, y: 30, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 30, scale: 0.96 }}
            className={clsx(
              "glass-strong fixed z-[60] flex h-[min(640px,calc(100dvh-7rem))] w-[calc(100vw-1rem)] flex-col overflow-hidden sm:bottom-20 sm:h-[min(640px,calc(100dvh-6rem))] sm:w-[min(420px,calc(100vw-2rem))]",
              headerTrigger && !docked ? "bottom-[max(0.5rem,env(safe-area-inset-bottom))]" : "bottom-[calc(max(1rem,env(safe-area-inset-bottom))+3.75rem)]",
              docked ? "right-2 sm:right-4 lg:w-[min(520px,calc(100vw-2rem))] xl:top-4 xl:h-auto xl:w-[clamp(420px,32vw,560px)]" : "left-2 sm:left-4 lg:w-[min(520px,calc(100vw-2rem))] 2xl:w-[min(600px,calc(100vw-2rem))]",
            )}
            aria-label={`Tuteur ${name}`}
          >
            <div className="flex items-center gap-3 border-b border-white/5 bg-gradient-to-r from-violet-500/20 to-fuchsia-500/10 px-4 py-3">
              <Mascot size={36} />
              <div className="min-w-0 flex-1">
                <p className="font-display font-bold">{name}, ton tuteur</p>
                <p className="text-xs text-white/55">Je connais l&apos;étape en cours, demande-moi tout !</p>
              </div>
              <button className="btn-ghost h-11 w-11 p-0" onClick={() => setOpen(false)} aria-label="Fermer">
                <X size={18} />
              </button>
            </div>
            <div ref={scrollRef} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
              {messages.length === 0 && (
                <div className="space-y-2">
                  <p className="text-sm text-white/60">Bloqué·e ? Curieux·se ? Choisis une question ou écris la tienne :</p>
                  {STARTERS.map((s) => (
                    <button key={s} onClick={() => send(s)} className="block w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left text-sm transition hover:border-violet-400/40 hover:bg-violet-500/10">
                      {s}
                    </button>
                  ))}
                </div>
              )}
              {messages.map((m, i) =>
                m.role === "user" ? (
                  <div key={i} className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-gradient-to-br from-violet-500 to-fuchsia-500 px-3 py-2 text-sm [overflow-wrap:anywhere]">
                    {m.content}
                  </div>
                ) : (
                  <div key={i} className="min-w-0 max-w-[92%] rounded-2xl rounded-tl-md border border-white/10 bg-white/5 px-3 py-2 text-sm [overflow-wrap:anywhere]">
                    {m.content ? <Markdown className="text-sm">{m.content}</Markdown> : <span className="animate-pulse text-white/50">{name} réfléchit…</span>}
                  </div>
                ),
              )}
            </div>
            <form
              className="flex shrink-0 gap-2 border-t border-white/5 p-3"
              onSubmit={(e) => {
                e.preventDefault();
                void send(input);
              }}
            >
              <input value={input} onChange={(e) => setInput(e.target.value)} maxLength={2000} placeholder="Pose ta question…" className="input min-w-0 py-2.5 text-sm" aria-label="Question au tuteur" />
              <button type="submit" className="btn-primary h-11 w-11 shrink-0 rounded-xl p-0" disabled={!input.trim() || streaming} aria-label="Envoyer">
                <ArrowUp size={18} />
              </button>
            </form>
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
