"use client";

import { Plus, Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CourseCard } from "@/components/course/CourseCard";
import { CourseImportModal } from "@/components/course/CourseImportModal";
import { PublicCatalog } from "@/components/course/PublicCatalog";
import { Mascot } from "@/components/Mascot";
import { CompanionName } from "@/components/companions/CompanionName";
import { api } from "@/lib/client/api";
import type { CourseCardView } from "@arena/domain/schemas";

export default function CoursesPage() {
  const [tab, setTab] = useState<"mine" | "public">("mine");
  const [courses, setCourses] = useState<CourseCardView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("tab") === "public") setTab("public");
    api<{ courses: CourseCardView[] }>("/api/courses")
      .then((d) => setCourses(d.courses))
      .catch((e: Error) => setError(e.message));
  }, []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold">Parcours</h1>
          <p className="mt-1 text-white/55">Tes parcours, et ceux partagés par la communauté et validés par les administrateurs.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setImportOpen(true)} className="btn-secondary">
            <Upload size={17} /> Importer JSON
          </button>
          <Link href="/" className="btn-primary">
            <Plus size={18} /> Nouveau parcours
          </Link>
        </div>
      </div>

      <div role="tablist" className="mb-6 inline-flex rounded-2xl border border-white/10 bg-white/5 p-1">
        {(
          [
            ["mine", "Mes parcours"],
            ["public", "Parcours publics"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${tab === id ? "bg-violet-500 text-white shadow" : "text-white/70 hover:text-white"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "public" && <PublicCatalog />}
      {tab === "mine" && error && <p className="glass p-6 text-rose-200">⚠️ {error}</p>}

      {tab === "mine" && !courses && !error && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-36 rounded-3xl" />
          ))}
        </div>
      )}

      {tab === "mine" && courses && courses.length === 0 && (
        <div className="glass flex flex-col items-center p-12 text-center">
          <Mascot size={110} float />
          <h2 className="mt-4 font-display text-2xl font-bold">Aucun parcours pour l&apos;instant</h2>
          <p className="mt-2 max-w-md text-white/55">Dis à <CompanionName /> ce que tu veux apprendre, et ton premier parcours sera prêt en moins d&apos;une minute.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/" className="btn-primary">
              ✨ Créer mon premier parcours
            </Link>
            <button type="button" onClick={() => setImportOpen(true)} className="btn-secondary">
              <Upload size={16} /> Importer un parcours JSON
            </button>
          </div>
        </div>
      )}

      {tab === "mine" && courses && courses.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {courses.map((c, i) => (
            <CourseCard key={c.id} course={c} index={i} />
          ))}
          <Link href="/" className="group grid min-h-36 place-items-center rounded-3xl border-2 border-dashed border-white/10 p-6 text-white/40 transition hover:border-violet-400/40 hover:text-violet-200">
            <span className="flex flex-col items-center gap-2">
              <Plus size={28} className="transition group-hover:rotate-90" />
              Apprendre autre chose
            </span>
          </Link>
        </div>
      )}

      <CourseImportModal open={importOpen} onClose={() => setImportOpen(false)} />
    </div>
  );
}
