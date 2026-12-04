"use client";

import clsx from "clsx";
import { Lightbulb } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CATEGORY_META, SEVERITY_META } from "@/lib/client/labels";
import { REVIEW_CATEGORIES, REVIEW_SEVERITIES, type ReviewCategory, type ReviewSeverity } from "@arena/domain/practice-schemas";

export interface CommentDraft {
  category: ReviewCategory;
  severity: ReviewSeverity;
  text: string;
}

export function CommentComposer({
  initial,
  rangeLabel,
  codeSample,
  onSave,
  onCancel,
}: {
  initial?: CommentDraft;
  rangeLabel: string;
  codeSample: string;
  onSave: (draft: CommentDraft) => void;
  onCancel: () => void;
}) {
  const [category, setCategory] = useState<ReviewCategory>(initial?.category ?? "bug");
  const [severity, setSeverity] = useState<ReviewSeverity>(initial?.severity ?? "major");
  const [text, setText] = useState(initial?.text ?? "");
  const ref = useRef<HTMLTextAreaElement>(null);
  const valid = text.trim().length >= 3;

  useEffect(() => ref.current?.focus(), []);

  const save = () => valid && onSave({ category, severity, text: text.trim() });
  const addSuggestion = () => {
    const block = `\n\`\`\`suggestion\n${codeSample}\n\`\`\`\n`;
    setText((t) => `${t.trimEnd()}${block}`);
    ref.current?.focus();
  };

  return (
    <div className="m-2 rounded-2xl border border-white/10 bg-ink-800 p-4 font-sans text-white shadow-xl sm:ml-24" onClick={(e) => e.stopPropagation()}>
      <p className="text-xs font-semibold text-white/50">Commentaire sur {rangeLabel}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {REVIEW_CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            className={clsx("chip transition", category === c ? CATEGORY_META[c].tone : "border-white/10 bg-white/5 text-white/60 hover:text-white")}
          >
            {CATEGORY_META[c].emoji} {CATEGORY_META[c].label}
          </button>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs text-white/45">Sévérité</span>
        {REVIEW_SEVERITIES.map((s) => (
          <button key={s} type="button" onClick={() => setSeverity(s)} className={clsx("chip transition", severity === s ? SEVERITY_META[s].tone : "border-white/10 bg-white/5 text-white/60 hover:text-white")}>
            <span className={clsx("h-2 w-2 rounded-full", SEVERITY_META[s].dot)} /> {SEVERITY_META[s].label}
          </button>
        ))}
      </div>
      <textarea
        ref={ref}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) save();
          if (e.key === "Escape") onCancel();
        }}
        rows={4}
        maxLength={2000}
        placeholder="Décrivez le problème, son impact et la correction attendue…"
        className="input mt-3 resize-y font-sans text-sm"
      />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={addSuggestion} className="btn-ghost text-xs" title="Insérer un bloc de suggestion de code">
          <Lightbulb size={14} /> Suggestion de code
        </button>
        <span className="ml-auto hidden text-xs text-white/35 sm:inline">Ctrl + Entrée pour enregistrer</span>
        <button type="button" onClick={onCancel} className="btn-secondary px-4 py-2 text-sm">
          Annuler
        </button>
        <button type="button" onClick={save} disabled={!valid} className="btn-primary px-4 py-2 text-sm">
          {initial ? "Mettre à jour" : "Ajouter le commentaire"}
        </button>
      </div>
    </div>
  );
}
