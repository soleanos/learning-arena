"use client";

import clsx from "clsx";
import { Gem, Gift, Lock, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/Providers";
import { PageHeader } from "@/components/ui/Page";
import { RewardRays } from "@/components/ui/RewardSpotlight";
import { v1 } from "@/lib/client/api";
import { celebrate } from "@/lib/client/confetti";
import { play } from "@/lib/client/sound";
import type { RewardNotice } from "@arena/domain/views";
import type { AdventView } from "@arena/domain/views";

const SNOW = Array.from({ length: 28 }, (_, i) => ({ left: (i * 37) % 100, delay: (i * 0.73) % 9, size: 4 + ((i * 5) % 8), duration: 9 + ((i * 3) % 8) }));
const isEmoji = (s: string) => /\p{Extended_Pictographic}/u.test(s);

function Door({ day, onOpen, busy }: { day: AdventView["days"][number]; onOpen: () => void; busy: boolean }) {
  const isToday = day.state === "today";
  return (
    <motion.button
      type="button"
      disabled={!isToday || busy}
      onClick={onOpen}
      whileHover={isToday ? { scale: 1.06, rotate: -1.5 } : undefined}
      whileTap={isToday ? { scale: 0.95 } : undefined}
      className={clsx(
        "relative flex aspect-square flex-col items-center justify-center overflow-hidden rounded-2xl border p-2 text-center transition-colors",
        day.state === "claimed" && "border-emerald-400/40 bg-emerald-500/10",
        isToday && "advent-today border-amber-300/80 bg-gradient-to-br from-red-500/40 via-rose-500/25 to-amber-400/30",
        day.state === "missed" && "border-white/10 bg-white/[0.02] opacity-50 grayscale",
        day.state === "locked" && "border-red-300/20 bg-gradient-to-br from-red-900/30 to-emerald-900/30",
      )}
      title={day.state === "locked" ? "Patience…" : day.label}
    >
      <span className={clsx("absolute top-1.5 left-2 font-display text-lg font-black", isToday ? "text-amber-100" : "text-white/70")}>{day.day}</span>
      {day.state === "claimed" || day.state === "missed" ? (
        <>
          <span className="text-3xl sm:text-4xl">{day.emoji}</span>
          <span className="mt-1 line-clamp-2 text-[10px] leading-tight text-white/75 sm:text-xs">{day.state === "missed" ? "Case manquée" : day.label}</span>
        </>
      ) : isToday ? (
        <>
          <motion.span animate={{ rotate: [0, -8, 8, -4, 0] }} transition={{ repeat: Infinity, duration: 1.6, repeatDelay: 0.8 }} className="text-4xl sm:text-5xl">
            🎁
          </motion.span>
          <span className="mt-1 text-xs font-bold text-amber-100">Ouvrir !</span>
        </>
      ) : (
        <>
          <span className="text-3xl opacity-80 sm:text-4xl">🎁</span>
          <Lock size={12} className="mt-1 text-white/35" />
        </>
      )}
    </motion.button>
  );
}

export default function EventsPage() {
  const { toast, refreshUser } = useApp();
  const [advent, setAdvent] = useState<AdventView | null>(null);
  const [busy, setBusy] = useState(false);
  const [reveal, setReveal] = useState<RewardNotice | null>(null);

  const load = useCallback(() => {
    v1<{ advent: AdventView }>("/events")
      .then((r) => setAdvent(r.advent))
      .catch((e: Error) => toast(e.message, "error"));
  }, [toast]);
  useEffect(load, [load]);

  const claim = async () => {
    setBusy(true);
    try {
      const res = await v1<{ notice: RewardNotice; advent: AdventView }>("/events/advent/claim", { method: "POST" });
      setAdvent(res.advent);
      setReveal(res.notice);
      play("win");
      celebrate("epic");
      void refreshUser();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const progress = advent ? Math.round((advent.claimedCount / advent.days.length) * 100) : 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <PageHeader eyebrow="Rendez-vous limités" emoji="🎉" title="Événements" subtitle="Des événements éphémères, avec des récompenses introuvables ailleurs." />

      <section className="glass-strong relative mt-8 overflow-hidden border-red-400/30 p-6 sm:p-8">
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          {SNOW.map((f, i) => (
            <span key={i} className="advent-flake" style={{ left: `${f.left}%`, width: f.size, height: f.size, animationDelay: `${f.delay}s`, animationDuration: `${f.duration}s` }} />
          ))}
          <div className="absolute -top-20 -left-20 h-64 w-64 rounded-full bg-red-500/20 blur-3xl" />
          <div className="absolute -right-16 -bottom-24 h-72 w-72 rounded-full bg-emerald-500/20 blur-3xl" />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="chip border-red-400/50 bg-red-500/20 text-red-100">🎄 {advent?.window ?? "Du 1er au 25 décembre"}</p>
            <h2 className="mt-3 font-display text-3xl font-black sm:text-4xl">{advent?.name ?? "Calendrier des fêtes de fin d'année"}</h2>
            <p className="mt-2 text-white/70">{advent?.description}</p>
          </div>
          <div className="glass flex items-center gap-4 px-5 py-4">
            <Gift size={30} className="text-amber-300" />
            <div>
              <p className="font-display text-3xl font-bold tabular-nums">
                {advent?.claimedCount ?? 0}
                <span className="text-lg text-white/40">/{advent?.days.length ?? 25}</span>
              </p>
              <p className="text-xs text-white/50">cases ouvertes</p>
            </div>
          </div>
        </div>

        <div className="relative mt-5 h-2 overflow-hidden rounded-full bg-white/10">
          <motion.div className="h-full rounded-full bg-gradient-to-r from-red-400 via-amber-300 to-emerald-400" initial={{ width: 0 }} animate={{ width: `${progress}%` }} transition={{ duration: 0.8 }} />
        </div>

        {advent && !advent.open && (
          <p className="relative mt-5 rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-sm text-white/75">
            ❄️ Le calendrier est fermé pour l&apos;instant : rendez-vous le 1er décembre pour ouvrir la première case. Les articles 🎄 Noël de la{" "}
            <Link href="/shop" className="font-semibold text-red-200 underline">
              boutique
            </Link>{" "}
            seront disponibles en même temps.
          </p>
        )}

        <div className="relative mt-6 grid grid-cols-3 gap-2.5 sm:grid-cols-5 sm:gap-3">
          {!advent && Array.from({ length: 25 }, (_, i) => <div key={i} className="skeleton aspect-square" />)}
          {advent?.days.map((d) => <Door key={d.day} day={d} busy={busy} onOpen={claim} />)}
        </div>

        <p className="relative mt-5 flex items-center gap-2 text-xs text-white/55">
          <Sparkles size={14} className="text-amber-300" /> Le 25 décembre : cadre exclusif « Étoile du Berger ». Une nouvelle case se débloque chaque jour à minuit (heure de Paris).
        </p>
      </section>

      <AnimatePresence>
        {reveal && (
          <motion.div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setReveal(null)}>
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Cadeau du jour"
              className="glass-strong w-full max-w-md border-amber-300/50 p-7 text-center"
              initial={{ scale: 0.6, rotate: -6, opacity: 0 }}
              animate={{ scale: 1, rotate: 0, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              transition={{ type: "spring", stiffness: 220, damping: 16 }}
              onClick={(e) => e.stopPropagation()}
            >
              <span className="relative mx-auto grid h-24 w-24 place-items-center">
                <RewardRays tone="gold" className="-inset-16" />
                <motion.span className="relative text-7xl" initial={{ y: 30, scale: 0.4 }} animate={{ y: 0, scale: 1 }} transition={{ delay: 0.15, type: "spring" }}>
                  🎁
                </motion.span>
              </span>
              <p className="mt-3 text-xs font-bold tracking-[0.2em] text-amber-200 uppercase">{reveal.title}</p>
              <p className="mt-2 font-display text-xl font-bold">{reveal.detail}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {reveal.gems > 0 && (
                  <span className="chip border-cyan-400/40 bg-cyan-500/15 px-3 py-1.5 text-sm text-cyan-100">
                    <Gem size={14} /> +{reveal.gems}
                  </span>
                )}
                {reveal.items.map((it) => (
                  <span key={it.id} className="chip border-amber-300/40 bg-amber-500/15 px-3 py-1.5 text-sm text-amber-50">
                    {isEmoji(it.preview) ? it.preview : "✨"} {it.name}
                    {it.qty > 1 && ` ×${it.qty}`}
                  </span>
                ))}
              </div>
              <button type="button" className="btn-primary mt-6 w-full" onClick={() => setReveal(null)}>
                Merci ! À demain 🎄
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
