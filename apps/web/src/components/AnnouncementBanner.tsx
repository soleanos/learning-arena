"use client";

import { Megaphone } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import type { Announcement } from "@arena/domain/announcements";
import { useApp } from "@/components/Providers";
import { v1 } from "@/lib/client/api";

export function AnnouncementCard({ announcement }: { announcement: Pick<Announcement, "title" | "message"> }) {
  return (
    <div className="flex gap-3 rounded-2xl border border-violet-400/40 bg-ink-800 px-4 py-4 shadow-lg sm:gap-4 sm:px-5">
      <Megaphone size={24} className="mt-0.5 shrink-0 text-violet-300" aria-hidden />
      <div className="min-w-0 max-w-[75ch]">
        <h2 className="break-words font-display text-base font-bold text-white sm:text-lg">{announcement.title}</h2>
        <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-white/85">{announcement.message}</p>
      </div>
    </div>
  );
}

export function AnnouncementBanner() {
  const { toast } = useApp();
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    let reported = false;
    const load = async () => {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const result = await v1<{ announcement: Announcement | null }>("/announcements", { signal: controller.signal });
        if (!controller.signal.aborted) setAnnouncement(result.announcement);
        reported = false;
      } catch (error) {
        if (!controller.signal.aborted && !reported) {
          console.error("[arena] actualisation des annonces", error);
          toast("Les annonces ne peuvent pas être actualisées. Nouvelle tentative automatique.", "error");
          reported = true;
        }
      } finally {
        pending = false;
      }
    };
    void load();
    const interval = window.setInterval(() => void load(), 5000);
    const refresh = () => void load();
    window.addEventListener("arena:announcement", refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener("arena:announcement", refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [toast]);

  return (
    <div className="no-print sticky top-[7.375rem] z-30 mx-auto max-w-6xl px-4 sm:px-6 md:top-[4.125rem]" role="status" aria-live="polite" aria-atomic="true">
      <AnimatePresence initial={false} mode="wait">
        {announcement && (
          <motion.div key={announcement.id} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }} className="max-h-[30vh] overflow-y-auto py-3" tabIndex={0} aria-label="Annonce de l'administration">
            <AnnouncementCard announcement={announcement} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
