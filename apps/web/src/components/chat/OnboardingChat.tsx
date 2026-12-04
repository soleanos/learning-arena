"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, Library, RotateCcw, Wand2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { parseAssistantMessage } from "@arena/domain/chat-markers";
import { api, streamText } from "@/lib/client/api";
import { isHandheld } from "@/lib/client/device";
import { play } from "@/lib/client/sound";
import type { SimilarCourse } from "@arena/domain/views";
import type { BadgeView, Brief, ChatMessage } from "@arena/domain/schemas";
import { Markdown } from "@/components/Markdown";
import { Mascot } from "@/components/Mascot";
import { useApp } from "@/components/Providers";
import { useCompanion } from "@/components/companions/useCompanion";
import { BriefCard } from "@/components/chat/BriefCard";
import { GenerationOverlay } from "@/components/chat/GenerationOverlay";

const SUGGESTIONS = [
  { emoji: "🐍", label: "Python pour débuter" },
  { emoji: "☸️", label: "Kubernetes" },
  { emoji: "🏛️", label: "L'histoire de l'informatique" },
  { emoji: "🌟", label: "Améliorer sa confiance en soi" },
  { emoji: "📸", label: "La photographie" },
  { emoji: "🧠", label: "Les biais cognitifs" },
  { emoji: "🗄️", label: "SQL et les bases de données" },
  { emoji: "🎸", label: "La théorie musicale" },
];

/** Depuis un téléphone, le parcours est proposé par défaut sans éditeur de code (modifiable dans la fiche). */
function withDevice(brief: Brief): Brief {
  return brief.codeExercises === "editor" && isHandheld() ? { ...brief, codeExercises: "none" } : brief;
}

export function OnboardingChat() {
  const router = useRouter();
  const { toast, refreshUser, economy } = useApp();
  const { name: companionName } = useCompanion();
  const [generateAll, setGenerateAll] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [creating, setCreating] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [similar, setSimilar] = useState<{ brief: Brief; matches: SimilarCourse[] } | null>(null);
  const [adopting, setAdopting] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, brief]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const parsedLast = lastAssistant ? parseAssistantMessage(lastAssistant.content) : null;

  async function send(text: string) {
    const content = text.trim();
    if (!content || streaming || creating) return;
    play("click");
    setInput("");
    setBrief(null);
    const next: ChatMessage[] = [...messages, { role: "user", content }];
    setMessages([...next, { role: "assistant", content: "" }]);
    setStreaming(true);
    abortRef.current = new AbortController();
    try {
      const full = await streamText(
        "/api/onboarding/chat",
        { messages: next },
        (partial) => setMessages([...next, { role: "assistant", content: partial }]),
        abortRef.current.signal,
      );
      const parsed = parseAssistantMessage(full);
      if (parsed.brief) {
        setBrief(withDevice(parsed.brief));
        play("correct");
      }
    } catch (error) {
      if ((error as Error).name !== "AbortError") {
        toast((error as Error).message, "error");
        setMessages(next);
      }
    } finally {
      setStreaming(false);
      inputRef.current?.focus();
    }
  }

  async function skipToBrief() {
    if (messages.length === 0) return;
    setExtracting(true);
    try {
      const data = await api<{ brief: Brief }>("/api/onboarding/brief", { method: "POST", json: { messages } });
      setBrief(withDevice(data.brief));
    } catch (error) {
      toast((error as Error).message, "error");
    } finally {
      setExtracting(false);
    }
  }

  async function createCourse(finalBrief: Brief, force = false) {
    if (!force) {
      setChecking(true);
      try {
        const { matches } = await api<{ matches: SimilarCourse[] }>("/api/v1/courses/similar", { method: "POST", json: { topic: finalBrief.topic } });
        if (matches.length) {
          setSimilar({ brief: finalBrief, matches });
          play("correct");
          return;
        }
      } catch {
        // La suggestion est un confort : en cas d'échec on génère normalement.
      } finally {
        setChecking(false);
      }
    }
    setSimilar(null);
    setCreating(finalBrief.topic);
    try {
      const data = await api<{ id: string; newBadges: BadgeView[] }>("/api/courses", { method: "POST", json: { brief: finalBrief, generateAll: economy?.isAdmin && generateAll ? true : undefined } });
      play("win");
      data.newBadges.forEach((b) => toast(`Badge débloqué : ${b.emoji} ${b.name}`, "success"));
      void refreshUser();
      router.push(`/courses/${data.id}`);
    } catch (error) {
      setCreating(null);
      toast((error as Error).message, "error");
    }
  }

  async function pickExisting(match: SimilarCourse) {
    if (match.kind === "mine") return router.push(`/courses/${match.id}`);
    setAdopting(match.id);
    try {
      const data = await api<{ id: string }>(`/api/v1/catalog/courses/${match.id}/adopt`, { method: "POST" });
      play("win");
      toast(`Parcours « ${match.title} » ajouté à vos parcours`, "success");
      void refreshUser();
      router.push(`/courses/${data.id}`);
    } catch (error) {
      setAdopting(null);
      toast((error as Error).message, "error");
    }
  }

  function reset() {
    abortRef.current?.abort();
    setMessages([]);
    setBrief(null);
    setSimilar(null);
    setInput("");
  }

  const started = messages.length > 0;

  return (
    <div className="w-full">
      <AnimatePresence>{creating && <GenerationOverlay topic={creating} />}</AnimatePresence>

      <motion.div layout className="glass-strong overflow-hidden">
        {started && (
          <div className="flex items-center justify-between border-b border-white/5 px-5 py-3">
            <div className="flex items-center gap-2 text-sm text-white/70">
              <Mascot size={28} />
              <span className="font-semibold text-white">{companionName}</span>
              <span className="flex items-center gap-1 text-xs text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> en ligne
              </span>
            </div>
            <div className="flex items-center gap-1">
              {!brief && messages.some((m) => m.role === "user") && (
                <button className="btn-ghost text-xs" onClick={skipToBrief} disabled={streaming || extracting}>
                  <Wand2 size={14} /> {extracting ? "Préparation…" : "Générer maintenant"}
                </button>
              )}
              <button className="btn-ghost text-xs" onClick={reset} aria-label="Recommencer la conversation">
                <RotateCcw size={14} /> Recommencer
              </button>
            </div>
          </div>
        )}

        {started && (
          <div ref={scrollRef} className="max-h-[55vh] space-y-4 overflow-y-auto px-4 py-5 sm:px-6">
            {messages.map((m, i) => {
              const isLast = i === messages.length - 1;
              if (m.role === "user") {
                return (
                  <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-end">
                    <div className="max-w-[85%] rounded-3xl rounded-br-lg bg-gradient-to-br from-violet-500 to-fuchsia-500 px-4 py-2.5 text-white shadow-lg">{m.content}</div>
                  </motion.div>
                );
              }
              const parsed = parseAssistantMessage(m.content);
              return (
                <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-3">
                  <Mascot size={36} className="mt-1 shrink-0" mood={parsed.brief ? "joy" : "happy"} />
                  <div className="max-w-[85%] rounded-3xl rounded-tl-lg border border-white/10 bg-white/[0.06] px-4 py-3">
                    {parsed.visible ? (
                      <Markdown>{parsed.visible}</Markdown>
                    ) : (
                      <span className="flex gap-1 py-2" aria-label={`${companionName} écrit`}>
                        {[0, 1, 2].map((d) => (
                          <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-violet-300" style={{ animationDelay: `${d * 0.15}s` }} />
                        ))}
                      </span>
                    )}
                    {isLast && !streaming && parsed.chips.length > 0 && !brief && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {parsed.chips.map((c) => (
                          <button key={c} onClick={() => send(c)} className="rounded-full border border-violet-400/40 bg-violet-500/10 px-3 py-1.5 text-sm text-violet-100 transition hover:-translate-y-0.5 hover:bg-violet-500/25">
                            {c}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}
            {brief && (
              <>
                {economy?.isAdmin && (
                  <label className="flex items-center gap-2 rounded-2xl border border-cyan-400/30 bg-cyan-500/10 px-4 py-2 text-sm text-cyan-100">
                    <input type="checkbox" checked={generateAll} onChange={(e) => setGenerateAll(e.target.checked)} disabled={!!creating || checking} />
                    Générer tout le parcours d&apos;un coup avec l&apos;IA (admin)
                  </label>
                )}
                <BriefCard key={JSON.stringify(brief)} brief={brief} onConfirm={(b) => createCourse(b)} busy={!!creating || checking} />
              </>
            )}
            {similar && (
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-3xl border border-amber-300/30 bg-amber-400/[0.07] p-4 sm:p-5">
                <p className="flex items-center gap-2 font-display font-bold text-amber-100">
                  <Library size={18} /> Des parcours existent déjà sur ce sujet
                </p>
                <p className="mt-1 text-sm text-white/70">Gagnez du temps : reprenez un parcours existant, ou générez-en un nouveau rien que pour vous.</p>
                <ul className="mt-4 space-y-2">
                  {similar.matches.map((m) => (
                    <li key={`${m.kind}-${m.id}`} className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-black/20 p-3">
                      <span className="text-2xl" aria-hidden>{m.emoji}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-white">{m.title}</span>
                        <span className="block text-xs text-white/60">
                          {m.kind === "mine" ? "Votre parcours" : `Parcours public · par ${m.author}`} · {m.stepCount} étapes
                          {m.kind === "public" && m.uses > 0 ? ` · suivi ${m.uses} fois` : ""}
                        </span>
                      </span>
                      <button className="btn-primary px-3 py-2 text-sm" onClick={() => pickExisting(m)} disabled={!!adopting}>
                        {m.kind === "mine" ? "Reprendre" : adopting === m.id ? "Ajout…" : "Suivre ce parcours"}
                      </button>
                    </li>
                  ))}
                </ul>
                <button className="btn-ghost mt-3 text-sm" onClick={() => createCourse(similar.brief, true)} disabled={!!adopting}>
                  <Wand2 size={14} /> Non merci, générer un nouveau parcours
                </button>
              </motion.div>
            )}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
          className={started ? "border-t border-white/5 p-3" : "p-3 sm:p-4"}
        >
          <div className="flex items-end gap-2 rounded-2xl border border-white/10 bg-white/5 p-2 transition focus-within:border-violet-400/50 focus-within:ring-4 focus-within:ring-violet-500/15">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send(input);
                }
              }}
              rows={started ? 1 : 2}
              maxLength={2000}
              placeholder={started ? (parsedLast?.brief ? "Une précision à ajouter ?" : "Votre réponse…") : "Que souhaitez-vous apprendre aujourd'hui ? Ex. « Je souhaite comprendre Docker dans un contexte professionnel »"}
              className={`max-h-40 min-h-[44px] flex-1 resize-none bg-transparent px-3 py-2.5 text-base text-white outline-none placeholder:text-white/35 ${started ? "" : "max-sm:min-h-[6.25rem]"}`}
              aria-label="Message"
            />
            <button type="submit" disabled={!input.trim() || streaming || !!creating} className="btn-primary h-11 w-11 shrink-0 rounded-xl p-0" aria-label="Envoyer">
              <ArrowUp size={20} />
            </button>
          </div>
        </form>
      </motion.div>

      {!started && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.3 }} className="mt-5 flex flex-wrap justify-center gap-2">
          {SUGGESTIONS.map((s, i) => (
            <motion.button
              key={s.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35 + i * 0.05 }}
              onClick={() => send(`Je veux apprendre : ${s.label}`)}
              className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-white/80 backdrop-blur transition hover:-translate-y-0.5 hover:border-violet-400/40 hover:bg-violet-500/10 hover:text-white"
            >
              <span className="mr-1.5">{s.emoji}</span>
              {s.label}
            </motion.button>
          ))}
        </motion.div>
      )}
    </div>
  );
}
