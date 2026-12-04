"use client";

import clsx from "clsx";
import { BookOpenCheck, Check, Download, Eye, Globe2, Play, Trash2, Undo2, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useApp } from "@/components/Providers";
import { Section } from "@/components/ui/Page";
import type { AdminCourseRow, PublicationStatus } from "@arena/domain/views";

type Call = <T>(path: string, init?: RequestInit & { json?: unknown }) => Promise<T>;
type Filter = "all" | PublicationStatus;
interface Detail {
  id: string;
  title: string;
  tagline: string;
  description: string;
  emoji: string;
  topic: string;
  goal: string;
  skills: string[];
  message: string | null;
  modules: { title: string; emoji: string; description: string; steps: { type: string; title: string; summary: string }[] }[];
}

const STATUS: Record<PublicationStatus, { label: string; cls: string }> = {
  pending: { label: "À relire", cls: "border-amber-400/50 bg-amber-500/15 text-amber-100" },
  public: { label: "Public", cls: "border-emerald-400/50 bg-emerald-500/15 text-emerald-100" },
  private: { label: "Privé", cls: "border-white/15 bg-white/5 text-white/70" },
  rejected: { label: "Refusé", cls: "border-rose-400/40 bg-rose-500/10 text-rose-100" },
  withdrawn: { label: "Retiré", cls: "border-white/20 bg-white/5 text-white/60" },
};
const FILTERS: [Filter, string][] = [
  ["pending", "À relire"],
  ["public", "Publics"],
  ["private", "Privés"],
  ["all", "Tous"],
];

/** File de revue des parcours proposés et catalogue complet des parcours générés. */
export function CoursesAdmin({ call, onChange }: { call: Call; onChange?: () => void }) {
  const { toast } = useApp();
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [data, setData] = useState<{ courses: AdminCourseRow[]; pending: number } | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [before, setBefore] = useState("");
  const [preview, setPreview] = useState<{ before: string; count: number } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await call("/admin/courses?status=all"));
      setLoadError(null);
    } catch (e) {
      setLoadError((e as Error).message);
      toast((e as Error).message, "error");
    }
  }, [call, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function open(id: string) {
    try {
      setNote("");
      setDetail(await call<Detail>(`/admin/courses/${id}`));
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  async function review(id: string, decision: "approve" | "reject" | "withdraw") {
    setBusy(true);
    try {
      await call(`/admin/courses/${id}/review`, { method: "POST", json: { decision, note: note.trim() || undefined } });
      toast(decision === "approve" ? "Parcours publié 🎉" : decision === "reject" ? "Proposition refusée" : "Parcours retiré du catalogue", "success");
      setDetail(null);
      await load();
      onChange?.();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function launch(id: string) {
    setBusy(true);
    try {
      const result = await call<{ id: string }>(`/admin/courses/${id}/launch`, { method: "POST" });
      router.push(`/courses/${result.id}`);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string, title: string) {
    if (!window.confirm(`Supprimer définitivement « ${title} », sa progression et sa publication ? Les copies des autres utilisateurs seront conservées.`)) return;
    setBusy(true);
    try {
      await call(`/admin/courses/${id}`, { method: "DELETE" });
      setDetail(null);
      setPreview(null);
      toast("Parcours supprimé.", "success");
      await load();
      onChange?.();
    } catch (e) {
      toast((e as Error).message, "error");
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function exportCourse(id: string, title: string) {
    setBusy(true);
    try {
      const data = await call<unknown>(`/admin/courses/${id}/export`);
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `parcours-${title.toLocaleLowerCase("fr-FR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "export"}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function importFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      const result = await call<{ title: string; steps: number; contents: number }>("/admin/courses/import", { method: "POST", json: JSON.parse(await file.text()) });
      toast(`« ${result.title} » importé (${result.contents}/${result.steps} contenus).`, "success");
      await load();
      onChange?.();
    } catch (e) {
      toast(e instanceof SyntaxError ? "Fichier JSON invalide." : (e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function previewPurge() {
    setBusy(true);
    try {
      const result = await call<{ count: number }>(`/admin/courses/purge?before=${before}`);
      setPreview({ before, count: result.count });
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function purge() {
    if (!preview || !window.confirm(`Supprimer définitivement tous les parcours créés avant le ${new Date(`${preview.before}T00:00:00Z`).toLocaleDateString("fr-FR", { timeZone: "UTC" })} à minuit UTC ? Aperçu : ${preview.count} parcours. Cette action est irréversible.`)) return;
    setBusy(true);
    try {
      const result = await call<{ deleted: number }>("/admin/courses/purge", { method: "POST", json: { before: preview.before } });
      setDetail(null);
      toast(`${result.deleted} parcours supprimé(s).`, "success");
      onChange?.();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setPreview(null);
      await load();
      setBusy(false);
    }
  }

  const current = detail && data?.courses.find((c) => c.id === detail.id);
  const query = search.trim().toLocaleLowerCase("fr-FR");
  const courses = data?.courses.filter((c) => (filter === "all" || c.status === filter) && `${c.title} ${c.topic} ${c.ownerName}`.toLocaleLowerCase("fr-FR").includes(query)) ?? [];
  const pages = Math.max(1, Math.ceil(courses.length / 25));
  const currentPage = Math.min(page, pages - 1);

  return (
    <Section
      title={
        <span className="flex items-center gap-2">
          <BookOpenCheck size={20} className="text-violet-300" /> Parcours générés
          {!!data?.pending && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-xs font-bold text-black">{data.pending} à relire</span>}
        </span>
      }
      subtitle="Tous les parcours de l'instance. Consultez, publiez, testez une copie personnelle ou supprimez un parcours sans modifier les copies des autres apprenants."
    >
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className={clsx("btn-secondary cursor-pointer text-sm", busy && "pointer-events-none opacity-50")}>
          <Upload size={16} /> Importer un parcours (JSON)
          <input type="file" accept="application/json,.json" className="sr-only" disabled={busy} onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map(([id, label]) => (
          <button
            key={id}
            onClick={() => { setFilter(id); setPage(0); }}
            aria-pressed={filter === id}
            className={clsx("rounded-full border px-3 py-1 text-sm transition", filter === id ? "border-violet-400 bg-violet-500/25 text-white" : "border-white/10 text-white/70 hover:text-white")}
          >
            {label}
          </button>
        ))}
      </div>
      <input className="input mb-4" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} placeholder="Rechercher un titre, un sujet ou un auteur" aria-label="Rechercher un parcours" />

      {loadError && <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 text-sm text-rose-200"><p>{loadError}</p><button className="btn-secondary" onClick={() => void load()}>Réessayer</button></div>}
      {!data && !loadError && <div className="skeleton h-32" />}
      {data && courses.length === 0 && <p className="glass p-6 text-white/70">{query ? "Aucun parcours ne correspond à cette recherche." : filter === "pending" ? "Aucune proposition en attente. 🎉" : "Aucun parcours."}</p>}
      {data && courses.length > 0 && (
        <ul className="glass divide-y divide-white/5 overflow-hidden">
          {courses.slice(currentPage * 25, (currentPage + 1) * 25).map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 p-4">
              <span className="text-2xl" aria-hidden>{c.emoji}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-white">{c.title}</span>
                <span className="block text-xs text-white/60">
                  {c.ownerAvatar} {c.ownerName} · {c.topic} · {new Date(c.requestedAt ?? c.createdAt).toLocaleDateString("fr-FR")}
                  {c.uses > 0 && ` · suivi ${c.uses} fois`}
                  {c.adopted && " · copie d'un parcours existant"}
                </span>
                {c.message && <span className="mt-1 block text-xs italic text-amber-100/80">« {c.message} »</span>}
              </span>
              <span className={clsx("rounded-full border px-2 py-0.5 text-xs", STATUS[c.status].cls)}>{STATUS[c.status].label}</span>
              <button className="btn-ghost text-sm" onClick={() => open(c.id)} aria-label={`Voir le parcours ${c.title}`}>
                <Eye size={16} /> Consulter
              </button>
              <button className="btn-secondary text-sm" disabled={busy} onClick={() => launch(c.id)} aria-label={`Lancer le parcours ${c.title}`}>
                <Play size={16} /> Lancer
              </button>
              <button className="btn-ghost text-sm" disabled={busy} onClick={() => exportCourse(c.id, c.title)} aria-label={`Exporter le parcours ${c.title}`}>
                <Download size={16} /> Exporter
              </button>
              <button className="btn-ghost text-sm text-rose-200" disabled={busy} onClick={() => remove(c.id, c.title)} aria-label={`Supprimer le parcours ${c.title}`}>
                <Trash2 size={16} /> Supprimer
              </button>
            </li>
          ))}
        </ul>
      )}
      {data && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="text-white/70">{courses.length} parcours · page {currentPage + 1}/{pages}</p>
          {pages > 1 && <div className="flex gap-2">
            <button className="btn-ghost" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Précédente</button>
            <button className="btn-ghost" disabled={currentPage === pages - 1} onClick={() => setPage(currentPage + 1)}>Suivante</button>
          </div>}
        </div>
      )}

      <div className="mt-6 rounded-2xl border border-rose-400/30 p-4">
        <h3 className="flex items-center gap-2 font-semibold"><Trash2 size={18} className="text-rose-300" /> Nettoyer les anciens parcours</h3>
        <p className="mt-1 text-sm text-white/70">Supprime les parcours créés strictement avant la date choisie (minuit UTC), tous auteurs et statuts confondus. Action irréversible.</p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="text-sm">Créés avant le
            <input type="date" className="input mt-1" value={before} disabled={busy} onChange={(e) => { setBefore(e.target.value); setPreview(null); }} />
          </label>
          <button className="btn-secondary text-sm" disabled={busy || !before} onClick={previewPurge}>Compter les parcours</button>
          {preview && <button className="btn-secondary text-sm text-rose-200" disabled={busy || preview.count === 0} onClick={purge}><Trash2 size={16} /> Supprimer les {preview.count} parcours</button>}
        </div>
        {preview && <p className="mt-3 text-sm" role="status">{preview.count} parcours concerné(s). Le nombre peut évoluer si d’autres administrateurs interviennent.</p>}
      </div>

      {detail && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={`Revue : ${detail.title}`} onClick={() => setDetail(null)}>
          <div className="glass-strong max-h-[90vh] w-full max-w-3xl overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start gap-3">
              <span className="text-5xl" aria-hidden>{detail.emoji}</span>
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-2xl font-bold">{detail.title}</h3>
                <p className="text-white/75">{detail.tagline}</p>
                <p className="mt-1 text-xs text-white/55">Sujet : {detail.topic} · Objectif : {detail.goal}</p>
              </div>
              <button className="btn-ghost" onClick={() => setDetail(null)} aria-label="Fermer">
                <X size={18} />
              </button>
            </div>
            {detail.message && <p className="mt-3 rounded-xl bg-amber-400/10 p-3 text-sm text-amber-50">Message de l&apos;auteur : « {detail.message} »</p>}
            <p className="mt-3 text-sm text-white/80">{detail.description}</p>
            <ol className="mt-4 space-y-3">
              {detail.modules.map((m, i) => (
                <li key={`${i}-${m.title}`} className="rounded-2xl border border-white/10 p-3">
                  <p className="font-semibold text-white">
                    {m.emoji} {i + 1}. {m.title}
                  </p>
                  <ul className="mt-1 space-y-0.5 text-sm text-white/70">
                    {m.steps.map((s, j) => (
                      <li key={`${j}-${s.title}`}>
                        <span className="text-white/45">{s.type === "lesson" ? "📖" : s.type === "quiz" ? "❓" : s.type === "game" ? "🎮" : s.type === "code" ? "💻" : "•"}</span> {s.title}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={400}
              placeholder="Note pour l'auteur (facultatif)"
              className="mt-5 w-full rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-sm text-white outline-none focus:border-violet-400/50"
              aria-label="Note pour l'auteur"
            />
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              <button className="btn-ghost text-sm text-rose-200" disabled={busy} onClick={() => remove(detail.id, detail.title)}><Trash2 size={16} /> Supprimer</button>
              <button className="btn-secondary text-sm" disabled={busy} onClick={() => launch(detail.id)}><Play size={16} /> Lancer</button>
              {current?.status === "pending" && (
                <button className="btn-ghost text-sm text-rose-200" disabled={busy} onClick={() => review(detail.id, "reject")}>
                  <X size={16} /> Refuser
                </button>
              )}
              {current?.status === "public" ? (
                <button className="btn-secondary text-sm" disabled={busy} onClick={() => review(detail.id, "withdraw")}>
                  <Undo2 size={16} /> Retirer du catalogue
                </button>
              ) : (
                !current?.adopted && (
                  <button className="btn-success text-sm" disabled={busy} onClick={() => review(detail.id, "approve")}>
                    {current?.status === "pending" ? <Check size={16} /> : <Globe2 size={16} />} Publier pour tous
                  </button>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </Section>
  );
}
