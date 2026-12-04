"use client";

import { motion } from "motion/react";
import { Check, Search, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/lib/client/api";
import { play } from "@/lib/client/sound";
import type { PublicCourseView } from "@arena/domain/views";
import { useApp } from "@/components/Providers";

const LEVELS: Record<string, string> = { debutant: "Débutant", intermediaire: "Intermédiaire", avance: "Avancé" };

export function PublicCatalog() {
  const router = useRouter();
  const { toast, refreshUser } = useApp();
  const [q, setQ] = useState("");
  const [data, setData] = useState<{ courses: PublicCourseView[]; adopted: Record<string, string> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      api<{ courses: PublicCourseView[]; adopted: Record<string, string> }>(`/api/v1/catalog/courses${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`, { signal: ctrl.signal })
        .then(setData)
        .catch((e: Error) => e.name !== "AbortError" && setError(e.message));
    }, q ? 250 : 0);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  async function adopt(course: PublicCourseView) {
    setBusy(course.id);
    try {
      const res = await api<{ id: string }>(`/api/v1/catalog/courses/${course.id}/adopt`, { method: "POST" });
      play("win");
      toast(`« ${course.title} » ajouté à vos parcours`, "success");
      void refreshUser();
      router.push(`/courses/${res.id}`);
    } catch (e) {
      setBusy(null);
      toast((e as Error).message, "error");
    }
  }

  return (
    <div>
      <label className="mb-6 flex items-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-3 focus-within:border-violet-400/50">
        <Search size={18} className="text-white/50" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un sujet : Docker, assurance vie, SQL…" className="flex-1 bg-transparent text-white outline-none placeholder:text-white/40" aria-label="Rechercher un parcours public" />
      </label>

      {error && <p className="glass p-6 text-rose-200">⚠️ {error}</p>}
      {!data && !error && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-44 rounded-3xl" />
          ))}
        </div>
      )}
      {data && data.courses.length === 0 && (
        <div className="glass p-10 text-center text-white/70">
          {q ? "Aucun parcours public ne correspond à cette recherche." : "Aucun parcours public pour l'instant. Proposez les vôtres à la publication depuis leur page !"}
        </div>
      )}
      {data && data.courses.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {data.courses.map((c, i) => {
            const mine = data.adopted[c.id];
            return (
              <motion.article
                key={c.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i, 8) * 0.04 }}
                className="glass flex flex-col p-5"
              >
                <div className="flex items-start gap-3">
                  <span className="text-4xl" aria-hidden>{c.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-lg font-bold leading-tight text-white">{c.title}</h3>
                    <p className="mt-1 line-clamp-2 text-sm text-white/70">{c.tagline}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-white/80">{LEVELS[c.level] ?? c.level}</span>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-white/80">{c.moduleCount} modules · {c.stepCount} étapes</span>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-white/80">~{c.estimatedMinutes} min</span>
                </div>
                <p className="mt-3 flex items-center gap-1.5 text-xs text-white/60">
                  <span aria-hidden>{c.author.avatar}</span> {c.author.name}
                  {c.uses > 0 && (
                    <span className="ml-auto flex items-center gap-1">
                      <Users size={12} /> {c.uses}
                    </span>
                  )}
                </p>
                <div className="mt-4 flex-1" />
                {mine ? (
                  <Link href={`/courses/${mine}`} className="btn-ghost justify-center text-sm">
                    <Check size={16} /> Déjà dans mes parcours
                  </Link>
                ) : (
                  <button className="btn-primary justify-center text-sm" onClick={() => adopt(c)} disabled={!!busy}>
                    {busy === c.id ? "Ajout…" : "Suivre ce parcours"}
                  </button>
                )}
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
