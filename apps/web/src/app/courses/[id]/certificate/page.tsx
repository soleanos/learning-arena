"use client";

import { Printer } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Mascot } from "@/components/Mascot";
import { useApp } from "@/components/Providers";
import { useCompanion } from "@/components/companions/useCompanion";
import { api } from "@/lib/client/api";
import { LEVEL_LABELS, type CourseView } from "@arena/domain/schemas";
import { COLOR_STYLES } from "@arena/domain/theme";

export default function CertificatePage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useApp();
  const companion = useCompanion();
  const [course, setCourse] = useState<CourseView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ course: CourseView }>(`/api/courses/${id}`)
      .then((d) => setCourse(d.course))
      .catch((e: Error) => setError(e.message));
  }, [id]);

  if (error) return <p className="p-10 text-center text-rose-200">⚠️ {error}</p>;
  if (!course) return <div className="mx-auto mt-10 skeleton h-[32rem] max-w-4xl rounded-3xl" />;

  if (!course.completedAt) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-24 text-center">
        <Mascot size={110} mood="thinking" />
        <h1 className="mt-4 font-display text-2xl font-bold">Pas encore de certificat…</h1>
        <p className="mt-2 text-white/55">
          Encore {course.progress.total - course.progress.completed} étape(s) avant de décrocher ton diplôme « {course.title} » !
        </p>
        <Link href={`/courses/${course.id}`} className="btn-primary mt-6">
          Reprendre le parcours
        </Link>
      </div>
    );
  }

  const c = COLOR_STYLES[course.color];
  const steps = course.modules.flatMap((m) => m.steps);
  const scored = steps.filter((s) => s.maxScore);
  const average = scored.length ? Math.round((scored.reduce((sum, s) => sum + (s.score ?? 0) / (s.maxScore ?? 1), 0) / scored.length) * 100) : 100;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <div className="no-print mb-6 flex justify-between">
        <Link href={`/courses/${course.id}`} className="btn-ghost">
          ← Retour au parcours
        </Link>
        <button className="btn-primary" onClick={() => window.print()}>
          <Printer size={18} /> Imprimer / PDF
        </button>
      </div>

      <div className={`rounded-[2rem] bg-gradient-to-br ${c.gradient} p-[3px] shadow-2xl`}>
        <div className="relative overflow-hidden rounded-[calc(2rem-3px)] bg-[#fdfcf8] px-8 py-14 text-center text-ink-900 sm:px-16">
          <div className="pointer-events-none absolute inset-4 rounded-[1.5rem] border-2 border-dashed border-ink-900/10" />
          <div className="absolute -top-20 -left-20 h-56 w-56 rounded-full opacity-20 blur-3xl" style={{ background: c.hex }} />
          <div className="absolute -right-20 -bottom-20 h-56 w-56 rounded-full opacity-20 blur-3xl" style={{ background: c.hex2 }} />
          <Mascot size={90} mood="joy" className="relative mx-auto" />
          <p className="relative mt-4 text-sm font-bold tracking-[0.4em] text-ink-900/50 uppercase">Certificat de réussite</p>
          <p className="relative mt-8 text-ink-900/60">Arena certifie avec fierté que</p>
          <p className="relative mt-3 font-display text-4xl font-bold sm:text-5xl" style={{ color: c.hex }}>
            {user?.avatar} {user?.displayName ?? "Apprenant·e"}
          </p>
          <p className="relative mt-6 text-ink-900/60">a terminé avec brio le parcours</p>
          <p className="relative mt-2 font-display text-2xl font-bold sm:text-3xl">
            {course.emoji} {course.title}
          </p>
          <p className="relative mt-1 text-ink-900/50">
            Niveau {LEVEL_LABELS[course.level]} · {steps.length} étapes · score moyen {average} %
          </p>
          {course.skills.length > 0 && (
            <div className="relative mx-auto mt-8 max-w-xl">
              <p className="text-xs font-bold tracking-widest text-ink-900/40 uppercase">Compétences acquises</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {course.skills.map((s) => (
                  <span key={s} className="rounded-full border border-ink-900/10 bg-ink-900/[0.04] px-3 py-1 text-sm">
                    ✓ {s}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="relative mt-12 flex items-end justify-between text-left text-sm">
            <div>
              <p className="text-ink-900/40">Délivré le</p>
              <p className="font-semibold">{new Date(course.completedAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}</p>
            </div>
            <div className="grid h-24 w-24 rotate-[-8deg] place-items-center rounded-full border-4 border-double text-center text-[10px] leading-tight font-bold uppercase" style={{ borderColor: c.hex, color: c.hex }}>
              Arena
              <br />
              ★ Validé ★
              <br />
              par {companion.name}
            </div>
            <div className="text-right">
              <p className="text-ink-900/40">Signature</p>
              <p className="font-display text-xl italic" style={{ color: c.hex2 }}>
                {companion.name} {companion.info.emoji}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
