import { Printer } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { LEVEL_LABELS } from "@arena/domain/schemas";
import { COLOR_STYLES } from "@arena/domain/theme";
import { Mascot } from "@/components/Mascot";
import { useCompanion } from "@/components/companions/useCompanion";
import { fetchCourse } from "@pocket/lib/catalog";
import { usePocket } from "@pocket/lib/providers-bridge";
import { courseHref } from "@pocket/lib/router";
import { buildCourseRuntimeView } from "@pocket/lib/storage";
import type { PocketCourseDetail } from "@pocket/lib/types";

export function CertificatePage({ slug }: { slug: string }) {
  const { user, state } = usePocket();
  const companion = useCompanion();
  const [course, setCourse] = useState<PocketCourseDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchCourse(slug)
      .then(setCourse)
      .catch((e: Error) => setError(e.message));
  }, [slug]);

  const runtime = useMemo(() => (course ? buildCourseRuntimeView(course, state) : null), [course, state]);

  if (error) return <p className="p-10 text-center text-rose-200">⚠️ {error}</p>;
  if (!runtime) return <div className="mx-auto mt-10 skeleton h-[28rem] max-w-4xl rounded-3xl" />;

  if (!runtime.completedAt) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-20 text-center">
        <Mascot size={104} mood="thinking" />
        <h1 className="mt-4 font-display text-2xl font-bold">Pas encore de certificat…</h1>
        <p className="mt-2 text-sm text-white/55">
          Encore {runtime.progress.total - runtime.progress.completed} étape(s) avant de décrocher ton diplôme « {runtime.title} » !
        </p>
        <a href={courseHref(runtime.slug)} className="btn-primary mt-6">
          Reprendre le parcours
        </a>
      </div>
    );
  }

  const c = COLOR_STYLES[runtime.color];
  const steps = runtime.modules.flatMap((m) => m.steps);
  const scored = steps.filter((s) => s.maxScore);
  const average = scored.length
    ? Math.round((scored.reduce((sum, s) => sum + (s.score ?? 0) / (s.maxScore ?? 1), 0) / scored.length) * 100)
    : 100;

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:py-10">
      <div className="no-print mb-6 flex justify-between gap-3">
        <a href={courseHref(runtime.slug)} className="btn-ghost">
          ← Retour au parcours
        </a>
        <button type="button" className="btn-primary" onClick={() => window.print()}>
          <Printer size={18} /> Imprimer / PDF
        </button>
      </div>

      <div className={`rounded-[2rem] bg-gradient-to-br ${c.gradient} p-[3px] shadow-2xl`}>
        <div className="relative overflow-hidden rounded-[calc(2rem-3px)] bg-[#fdfcf8] px-6 py-10 text-center text-[#10241e] sm:px-14 sm:py-14">
          <div className="pointer-events-none absolute inset-4 rounded-[1.5rem] border-2 border-dashed border-[#10241e]/10" />
          <div className="absolute -top-20 -left-20 h-56 w-56 rounded-full opacity-20 blur-3xl" style={{ background: c.hex }} />
          <div className="absolute -right-20 -bottom-20 h-56 w-56 rounded-full opacity-20 blur-3xl" style={{ background: c.hex2 }} />
          <Mascot size={88} mood="joy" className="relative mx-auto" />
          <p className="relative mt-4 text-xs font-bold tracking-[0.35em] text-[#10241e]/50 uppercase sm:text-sm">Certificat de réussite</p>
          <p className="relative mt-6 text-[#10241e]/60 sm:mt-8">Arena Pocket certifie avec fierté que</p>
          <p className="relative mt-2 font-display text-3xl font-bold sm:text-5xl" style={{ color: c.hex }}>
            {user?.avatar} {user?.displayName ?? "Apprenant·e"}
          </p>
          <p className="relative mt-5 text-[#10241e]/60 sm:mt-6">a terminé avec brio le parcours</p>
          <p className="relative mt-2 font-display text-xl font-bold sm:text-3xl">
            {runtime.emoji} {runtime.title}
          </p>
          <p className="relative mt-1 text-sm text-[#10241e]/55">
            Niveau {LEVEL_LABELS[runtime.level]} · {steps.length} étapes · score moyen {average} %
          </p>
          {runtime.skills.length > 0 && (
            <div className="relative mx-auto mt-7 max-w-xl">
              <p className="text-xs font-bold tracking-widest text-[#10241e]/40 uppercase">Compétences acquises</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {runtime.skills.map((s) => (
                  <span key={s} className="rounded-full border border-[#10241e]/10 bg-[#10241e]/[0.04] px-3 py-1 text-xs sm:text-sm">
                    ✓ {s}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="relative mt-10 flex items-end justify-between gap-2 text-left text-xs sm:mt-12 sm:text-sm">
            <div>
              <p className="text-[#10241e]/45">Délivré le</p>
              <p className="font-semibold">
                {new Date(runtime.completedAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
              </p>
            </div>
            <div
              className="grid h-20 w-20 shrink-0 rotate-[-8deg] place-items-center rounded-full border-4 border-double text-center text-[9px] leading-tight font-bold uppercase sm:h-24 sm:w-24 sm:text-[10px]"
              style={{ borderColor: c.hex, color: c.hex }}
            >
              Arena
              <br />
              ★ Validé ★
              <br />
              par {companion.name}
            </div>
            <div className="text-right">
              <p className="text-[#10241e]/45">Signature</p>
              <p className="font-display text-lg italic sm:text-xl" style={{ color: c.hex2 }}>
                {companion.name} {companion.info.emoji}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
