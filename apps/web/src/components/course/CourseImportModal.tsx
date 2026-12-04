"use client";

import { AlertTriangle, Check, CheckCircle2, ClipboardCopy, FileJson, Sparkles, Upload, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CHATGPT_COURSE_PROMPT } from "@arena/domain/chatgpt-prompt";
import {
  formatFixPromptForChatGPT,
  parseCourseJsonText,
  validateCourseImport,
  type CourseImportValidation,
} from "@arena/domain/course-import";
import { useApp } from "@/components/Providers";
import { v1 } from "@/lib/client/api";
import { play } from "@/lib/client/sound";

interface ImportResult {
  id: string;
  title: string;
  steps: number;
  contents: number;
}

export function CourseImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { toast } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [rawText, setRawText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [strict, setStrict] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedFix, setCopiedFix] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, busy, onClose]);

  const analysis = useMemo<{ parseError: string | null; validation: CourseImportValidation | null }>(() => {
    if (!rawText.trim()) return { parseError: null, validation: null };
    const parsed = parseCourseJsonText(rawText);
    if (!parsed.ok) return { parseError: parsed.error, validation: null };
    return { parseError: null, validation: validateCourseImport(parsed.value) };
  }, [rawText]);

  const validation = analysis.validation;
  const isComplete = validation?.ok === true && validation.missing.length === 0 && validation.invalid.length === 0;
  const canImport = validation?.ok === true && (!strict || isComplete) && !busy;

  async function readFile(file: File | undefined) {
    if (!file) return;
    try {
      const text = await file.text();
      setFileName(file.name);
      setRawText(text);
    } catch {
      toast("Impossible de lire ce fichier.", "error");
    }
  }

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(CHATGPT_COURSE_PROMPT);
      setCopiedPrompt(true);
      toast("Prompt ChatGPT copié ! Colle-le dans un Projet ChatGPT ou une nouvelle conversation.", "success");
      setTimeout(() => setCopiedPrompt(false), 2500);
    } catch {
      toast("Copie impossible : autorise le presse-papiers dans ton navigateur.", "error");
    }
  }

  async function copyFix() {
    if (!validation) return;
    try {
      await navigator.clipboard.writeText(formatFixPromptForChatGPT(validation));
      setCopiedFix(true);
      toast("Message de correction copié : colle-le directement dans ChatGPT.", "success");
      setTimeout(() => setCopiedFix(false), 2500);
    } catch {
      toast("Copie impossible.", "error");
    }
  }

  async function submit() {
    if (!validation?.ok) return;
    setBusy(true);
    try {
      const result = await v1<ImportResult>(`/courses/import?strict=${strict ? "true" : "false"}`, {
        method: "POST",
        json: validation.data,
      });
      play("win");
      toast(`« ${result.title} » importé (${result.contents}/${result.steps} étapes prêtes).`, "success");
      onClose();
      router.push(`/courses/${result.id}`);
    } catch (error) {
      toast((error as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[90] overflow-y-auto bg-ink-950/80 backdrop-blur-xl"
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-course-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) onClose();
          }}
        >
          <div className="flex min-h-full items-center justify-center p-3 sm:p-6">
            <motion.div
              initial={{ y: 20, scale: 0.98 }}
              animate={{ y: 0, scale: 1 }}
              exit={{ y: 12, scale: 0.98 }}
              transition={{ duration: 0.25 }}
              className="glass-strong w-full max-w-2xl p-5 sm:p-7"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 id="import-course-title" className="font-display text-2xl font-bold">
                    Importer un parcours pré-fait
                  </h2>
                  <p className="mt-1 text-sm text-white/60">
                    Crée ton parcours sur ChatGPT (ou importe un fichier de <code className="text-white/80">parcours/</code>) : zéro appel IA ensuite.
                  </p>
                </div>
                <button type="button" onClick={onClose} disabled={busy} className="btn-ghost p-2" aria-label="Fermer">
                  <X size={18} />
                </button>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-400/25 bg-violet-500/10 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-violet-100">
                    <Sparkles size={15} aria-hidden /> Créer avec ChatGPT en 1 clic
                  </p>
                  <p className="mt-0.5 text-xs text-white/65">
                    Colle ce prompt dans un Projet ChatGPT (une seule fois) puis donne ton sujet : il te génère le fichier <code className="text-white/85">.json</code> complet.
                  </p>
                </div>
                <button type="button" onClick={copyPrompt} className="btn-secondary shrink-0 px-3.5 py-2 text-xs">
                  {copiedPrompt ? <Check size={14} /> : <ClipboardCopy size={14} />}
                  {copiedPrompt ? "Prompt copié !" : "Copier le prompt ChatGPT"}
                </button>
              </div>

              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  void readFile(e.dataTransfer.files?.[0]);
                }}
                onClick={() => fileRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileRef.current?.click();
                  }
                }}
                className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-6 text-center transition ${
                  dragging ? "border-violet-400 bg-violet-500/15" : "border-white/15 bg-white/[0.03] hover:border-violet-400/50 hover:bg-white/[0.06]"
                }`}
              >
                <input
                  ref={fileRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    void readFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
                <FileJson size={28} className="text-violet-300" aria-hidden />
                <p className="mt-2 text-sm font-semibold">
                  {fileName ? `Fichier chargé : ${fileName}` : "Glisse-dépose un fichier .json ici, ou clique pour choisir"}
                </p>
                <p className="mt-0.5 text-xs text-white/50">Format arena-course v1 (ex. généré par ChatGPT ou exporté d&apos;Arena)</p>
              </div>

              <label className="mt-4 block">
                <span className="mb-1.5 flex items-center justify-between text-xs font-semibold text-white/60">
                  <span>Ou colle directement le JSON</span>
                  {rawText && (
                    <button
                      type="button"
                      onClick={() => {
                        setRawText("");
                        setFileName(null);
                      }}
                      className="text-white/50 hover:text-white"
                    >
                      Effacer
                    </button>
                  )}
                </span>
                <textarea
                  value={rawText}
                  onChange={(e) => {
                    setRawText(e.target.value);
                    setFileName(null);
                  }}
                  rows={4}
                  placeholder='{"format": "arena-course", "version": 1, ...}'
                  className="input font-mono text-xs"
                />
              </label>

              {analysis.parseError && (
                <div className="mt-4 rounded-2xl border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-100">
                  <p className="flex items-center gap-2 font-semibold">
                    <AlertTriangle size={16} /> {analysis.parseError}
                  </p>
                </div>
              )}

              {validation && !validation.ok && (
                <div className="mt-4 rounded-2xl border border-rose-400/30 bg-rose-500/10 p-4 text-sm text-rose-100">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="flex items-center gap-2 font-semibold">
                      <AlertTriangle size={16} /> Structure JSON invalide
                    </p>
                    <button type="button" onClick={copyFix} className="btn-secondary px-3 py-1.5 text-xs">
                      {copiedFix ? <Check size={13} /> : <ClipboardCopy size={13} />}
                      {copiedFix ? "Copié !" : "Copier les erreurs pour ChatGPT"}
                    </button>
                  </div>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-rose-100/90">
                    {validation.structureErrors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {validation?.ok && (
                <div
                  className={`mt-4 rounded-2xl border p-4 text-sm ${
                    isComplete
                      ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-100"
                      : "border-amber-400/35 bg-amber-500/10 text-amber-100"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 font-semibold">
                        {isComplete ? <CheckCircle2 size={17} /> : <AlertTriangle size={17} />}
                        <span>
                          {validation.data.plan.emoji} {validation.data.plan.title}
                        </span>
                      </p>
                      <p className="mt-1 text-xs opacity-85">
                        {validation.data.plan.modules.length} modules · {validation.readySteps}/{validation.totalSteps} étapes prêtes
                        {isComplete ? " — 0 appel IA requis !" : ""}
                      </p>
                    </div>
                    {!isComplete && (
                      <button type="button" onClick={copyFix} className="btn-secondary shrink-0 px-3 py-1.5 text-xs">
                        {copiedFix ? <Check size={13} /> : <ClipboardCopy size={13} />}
                        {copiedFix ? "Copié !" : "Copier les erreurs pour ChatGPT"}
                      </button>
                    )}
                  </div>

                  {validation.invalid.length > 0 && (
                    <div className="mt-3 max-h-40 space-y-2 overflow-y-auto rounded-xl bg-black/20 p-3 text-xs">
                      <p className="font-semibold">Contenus invalides ({validation.invalid.length}) :</p>
                      {validation.invalid.map((step) => (
                        <div key={`inv-${step.moduleIndex}-${step.stepIndex}`}>
                          <p className="font-medium">
                            Module {step.moduleIndex}, étape {step.stepIndex} — {step.stepTitle} ({step.type})
                          </p>
                          <ul className="list-disc pl-4 opacity-85">
                            {step.issues.map((issue, idx) => (
                              <li key={idx}>{issue}</li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  )}

                  {validation.missing.length > 0 && (
                    <div className="mt-3 max-h-32 overflow-y-auto rounded-xl bg-black/20 p-3 text-xs">
                      <p className="font-semibold">Étapes sans contenu ({validation.missing.length}) :</p>
                      <ul className="mt-1 list-disc pl-4 opacity-85">
                        {validation.missing.map((step) => (
                          <li key={`miss-${step.moduleIndex}-${step.stepIndex}`}>
                            Module {step.moduleIndex}, étape {step.stepIndex} — {step.stepTitle} ({step.type})
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              <label className="mt-4 flex items-center gap-2 text-xs text-white/70">
                <input
                  type="checkbox"
                  checked={strict}
                  onChange={(e) => setStrict(e.target.checked)}
                  className="h-4 w-4 rounded"
                />
                Exiger 100 % des contenus prêts (garantit zéro génération IA à l&apos;ouverture des étapes)
              </label>

              <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
                <button type="button" onClick={onClose} disabled={busy} className="btn-ghost">
                  Annuler
                </button>
                <button type="button" onClick={submit} disabled={!canImport} className="btn-primary">
                  <Upload size={16} /> {busy ? "Import en cours…" : "Importer et ouvrir"}
                </button>
              </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
