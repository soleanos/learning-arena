"use client";

import clsx from "clsx";
import { Check, ChevronDown, MessageSquarePlus, Pencil, Trash2, WrapText, X } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { Markdown } from "@/components/Markdown";
import { CATEGORY_META, SEVERITY_META } from "@/lib/client/labels";
import type { ReviewCategory, ReviewCommentResult, ReviewIssueResult, ReviewSeverity, ReviewView } from "@arena/domain/practice-schemas";
import { CommentComposer, type CommentDraft } from "@/components/review/CommentComposer";
import { fileStats, highlight, lineNumbers } from "@/components/review/diff";

export interface DraftComment {
  id: string;
  path: string;
  lineIndex: number;
  endLineIndex?: number;
  category: ReviewCategory;
  severity: ReviewSeverity;
  text: string;
}

type ReviewFile = ReviewView["exercise"]["files"][number];

export const lineAnchor = (path: string, index: number) => `l-${path.replace(/[^\w-]/g, "_")}-${index}`;

const VERDICT_META: Record<ReviewCommentResult["verdict"], { label: string; tone: string }> = {
  detecte: { label: "✓ Problème détecté", tone: "border-emerald-400/50 bg-emerald-500/15 text-emerald-200" },
  pertinent: { label: "Remarque pertinente", tone: "border-sky-400/50 bg-sky-500/15 text-sky-200" },
  discutable: { label: "Discutable", tone: "border-amber-400/50 bg-amber-500/15 text-amber-200" },
  "faux-positif": { label: "Faux positif", tone: "border-rose-400/50 bg-rose-500/15 text-rose-200" },
};

function CommentCard({
  comment,
  result,
  editable,
  onEdit,
  onDelete,
}: {
  comment: DraftComment;
  result?: ReviewCommentResult;
  editable: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
}) {
  const range = comment.endLineIndex !== undefined && comment.endLineIndex !== comment.lineIndex;
  return (
    <div className="m-2 rounded-2xl border border-white/10 bg-ink-800 p-4 font-sans text-white shadow-lg sm:ml-24">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-sm font-bold">Vous</span>
        {range && <span className="text-xs text-white/45">· plusieurs lignes</span>}
        <span className={clsx("chip", CATEGORY_META[comment.category].tone)}>
          {CATEGORY_META[comment.category].emoji} {CATEGORY_META[comment.category].label}
        </span>
        <span className={clsx("chip", SEVERITY_META[comment.severity].tone)}>
          <span className={clsx("h-2 w-2 rounded-full", SEVERITY_META[comment.severity].dot)} />
          {SEVERITY_META[comment.severity].label}
        </span>
        {result && <span className={clsx("chip", VERDICT_META[result.verdict].tone)}>{VERDICT_META[result.verdict].label}</span>}
        {editable && (
          <span className="ml-auto flex gap-1">
            <button type="button" className="btn-ghost p-1.5" onClick={onEdit} aria-label="Modifier le commentaire">
              <Pencil size={14} />
            </button>
            <button type="button" className="btn-ghost p-1.5 hover:text-rose-300" onClick={onDelete} aria-label="Supprimer le commentaire">
              <Trash2 size={14} />
            </button>
          </span>
        )}
      </div>
      <Markdown className="mt-2 text-sm">{comment.text.replace(/```suggestion/g, "```diff")}</Markdown>
      {result?.feedback && (
        <p className="mt-3 rounded-xl border-l-2 border-violet-400 bg-violet-500/10 px-3 py-2 text-sm text-white/80">
          <span className="font-semibold">Retour du correcteur : </span>
          {result.feedback}
        </p>
      )}
    </div>
  );
}

function IssueCard({ result }: { result: ReviewIssueResult }) {
  const { issue } = result;
  return (
    <div className={clsx("m-2 rounded-2xl border-2 bg-ink-800 p-4 font-sans text-white shadow-lg sm:ml-24", result.detected ? "border-emerald-400/50" : "border-amber-400/60")}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={clsx("chip", result.detected ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200" : "border-amber-400/50 bg-amber-500/15 text-amber-200")}>
          {result.detected ? <Check size={13} /> : <X size={13} />} {result.detected ? "Détecté" : "Manqué"}
        </span>
        <span className={clsx("chip", CATEGORY_META[issue.category].tone)}>
          {CATEGORY_META[issue.category].emoji} {CATEGORY_META[issue.category].label}
        </span>
        <span className={clsx("chip", SEVERITY_META[issue.severity].tone)}>{SEVERITY_META[issue.severity].label}</span>
        <span className="ml-auto text-xs font-semibold text-white/50 tabular-nums">
          {result.points}/{result.maxPoints} pts
        </span>
      </div>
      <p className="mt-2 font-display text-base font-bold">{issue.title}</p>
      <Markdown className="mt-1 text-sm">{issue.explanation}</Markdown>
      <details className="group mt-3 rounded-xl border border-white/10 bg-white/[0.03]" open={!result.detected}>
        <summary className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm font-semibold text-emerald-300">
          <ChevronDown size={15} className="transition group-open:rotate-180" /> Correction proposée
        </summary>
        <Markdown className="px-3 pb-3 text-sm">{issue.fix}</Markdown>
      </details>
      <p className="mt-3 text-sm text-white/75">
        <span className="font-semibold text-amber-200">💡 À retenir : </span>
        {issue.lesson}
      </p>
    </div>
  );
}

export function DiffView({
  files,
  comments,
  editable,
  onAdd,
  onUpdate,
  onDelete,
  issues,
  commentResults,
}: {
  files: ReviewFile[];
  comments: DraftComment[];
  editable: boolean;
  onAdd?: (comment: Omit<DraftComment, "id">) => void;
  onUpdate?: (id: string, draft: CommentDraft) => void;
  onDelete?: (id: string) => void;
  issues?: ReviewIssueResult[];
  commentResults?: ReviewCommentResult[];
}) {
  const [composer, setComposer] = useState<{ path: string; start: number; end: number } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [wrapLines, setWrapLines] = useState(true);

  const issueLines = useMemo(() => {
    const map = new Map<string, ReviewIssueResult[]>();
    for (const r of issues ?? []) {
      for (const idx of r.lineIndexes) {
        const key = `${r.path}:${idx}`;
        map.set(key, [...(map.get(key) ?? []), r]);
      }
    }
    return map;
  }, [issues]);

  const issueAfter = useMemo(() => {
    const map = new Map<string, ReviewIssueResult[]>();
    for (const r of issues ?? []) {
      const key = `${r.path}:${Math.max(...r.lineIndexes)}`;
      map.set(key, [...(map.get(key) ?? []), r]);
    }
    return map;
  }, [issues]);

  const openComposer = (path: string, index: number, extend: boolean) => {
    if (!editable) return;
    setEditing(null);
    if (extend && composer && composer.path === path) {
      setComposer({ path, start: Math.min(composer.start, index), end: Math.max(composer.start, index) });
    } else {
      setComposer({ path, start: index, end: index });
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setWrapLines((wrap) => !wrap)}
          aria-pressed={wrapLines}
          className={clsx(
            "inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400",
            wrapLines
              ? "border-violet-400/40 bg-violet-500/10 text-violet-200"
              : "border-white/10 bg-white/[0.03] text-white/60 hover:border-white/20 hover:text-white",
          )}
        >
          <WrapText size={15} aria-hidden="true" />
          Retour à la ligne
          <span className="text-[10px] font-medium opacity-70">{wrapLines ? "Activé" : "Désactivé"}</span>
        </button>
      </div>
      {files.map((file) => {
        const numbers = lineNumbers(file.lines, file.startLine);
        const stats = fileStats(file.lines);
        const isCollapsed = collapsed[file.path];
        const label = (start: number, end: number) => {
          const n = (i: number) => numbers[i].new ?? numbers[i].old;
          return start === end ? `la ligne ${n(start)}` : `les lignes ${n(start)} à ${n(end)}`;
        };
        return (
          <div key={file.path} className="overflow-hidden rounded-2xl border border-white/10" id={`file-${file.path.replace(/[^\w-]/g, "_")}`}>
            <div className="flex flex-wrap items-center gap-3 border-b border-white/10 bg-white/[0.04] px-4 py-2.5">
              <button type="button" onClick={() => setCollapsed((c) => ({ ...c, [file.path]: !c[file.path] }))} className="btn-ghost p-1" aria-label={isCollapsed ? "Déplier le fichier" : "Replier le fichier"}>
                <ChevronDown size={16} className={clsx("transition", isCollapsed && "-rotate-90")} />
              </button>
              <span className="font-mono text-sm font-semibold break-all">{file.path}</span>
              <span className="chip border-white/10 bg-white/5 text-white/60">{file.language}</span>
              <span className="ml-auto font-mono text-xs">
                <span className="text-emerald-400">+{stats.added}</span> <span className="text-rose-400">−{stats.removed}</span>
              </span>
            </div>
            {!isCollapsed && (
              <div className="code-surface overflow-x-auto">
                <table className={clsx("border-collapse font-mono text-[13px] leading-6", wrapLines ? "w-full table-fixed" : "w-max min-w-full table-auto")}>
                  <tbody>
                    {file.lines.map((line, i) => {
                      const key = `${file.path}:${i}`;
                      const selected = composer && composer.path === file.path && i >= composer.start && i <= composer.end;
                      const marked = issueLines.get(key);
                      const missed = marked?.some((r) => !r.detected);
                      const lineComments = comments.filter((c) => c.path === file.path && (c.endLineIndex ?? c.lineIndex) === i);
                      const commented = comments.some((c) => c.path === file.path && i >= c.lineIndex && i <= (c.endLineIndex ?? c.lineIndex));
                      return (
                        <Fragment key={i}>
                          <tr
                            id={lineAnchor(file.path, i)}
                            onClick={(e) => openComposer(file.path, i, e.shiftKey)}
                            className={clsx(
                              "group",
                              editable && "cursor-pointer",
                              selected ? "bg-[#1c2b4a]" : line.t === "add" ? "bg-[#12261e]" : line.t === "del" ? "bg-[#2d1517]" : "",
                              !selected && editable && "hover:brightness-125",
                            )}
                          >
                            <td
                              className={clsx(
                                "relative w-12 border-l-4 pr-2 pl-1 text-right align-top select-none",
                                marked ? (missed ? "border-amber-400" : "border-emerald-400") : commented ? "border-sky-400/70" : "border-transparent",
                              )}
                            >
                              {editable && (
                                <span className="absolute top-0.5 -left-0.5 hidden h-5 w-5 place-items-center rounded-md bg-sky-500 text-white group-hover:grid">
                                  <MessageSquarePlus size={13} />
                                </span>
                              )}
                              <span className="code-muted">{numbers[i].old ?? ""}</span>
                            </td>
                            <td className="code-muted w-12 pr-3 text-right align-top select-none">{numbers[i].new ?? ""}</td>
                            <td className={clsx("w-5 align-top select-none", line.t === "add" ? "text-emerald-400" : line.t === "del" ? "text-rose-400" : "code-muted")}>
                              {line.t === "add" ? "+" : line.t === "del" ? "−" : " "}
                            </td>
                            <td className="pr-4 align-top">
                              <code
                                className={clsx("hljs !bg-transparent !p-0", wrapLines ? "break-all whitespace-pre-wrap" : "whitespace-pre")}
                                dangerouslySetInnerHTML={{ __html: highlight(line.c, file.language) || "&nbsp;" }}
                              />
                            </td>
                          </tr>
                          {lineComments.map((c) =>
                            editing === c.id ? (
                              <tr key={c.id}>
                                <td colSpan={4}>
                                  <CommentComposer
                                    initial={c}
                                    rangeLabel={label(c.lineIndex, c.endLineIndex ?? c.lineIndex)}
                                    codeSample={file.lines.slice(c.lineIndex, (c.endLineIndex ?? c.lineIndex) + 1).map((l) => l.c).join("\n")}
                                    onSave={(draft) => {
                                      onUpdate?.(c.id, draft);
                                      setEditing(null);
                                    }}
                                    onCancel={() => setEditing(null)}
                                  />
                                </td>
                              </tr>
                            ) : (
                              <tr key={c.id}>
                                <td colSpan={4}>
                                  <CommentCard
                                    comment={c}
                                    result={commentResults?.find((r) => r.index === Number(c.id.replace(/^c/, "")))}
                                    editable={editable}
                                    onEdit={() => {
                                      setComposer(null);
                                      setEditing(c.id);
                                    }}
                                    onDelete={() => onDelete?.(c.id)}
                                  />
                                </td>
                              </tr>
                            ),
                          )}
                          {composer && composer.path === file.path && composer.end === i && (
                            <tr>
                              <td colSpan={4}>
                                <CommentComposer
                                  rangeLabel={label(composer.start, composer.end)}
                                  codeSample={file.lines.slice(composer.start, composer.end + 1).map((l) => l.c).join("\n")}
                                  onSave={(draft) => {
                                    onAdd?.({ path: file.path, lineIndex: composer.start, ...(composer.end !== composer.start ? { endLineIndex: composer.end } : {}), ...draft });
                                    setComposer(null);
                                  }}
                                  onCancel={() => setComposer(null)}
                                />
                              </td>
                            </tr>
                          )}
                          {issueAfter.get(key)?.map((r) => (
                            <tr key={r.issue.id}>
                              <td colSpan={4}>
                                <IssueCard result={r} />
                              </td>
                            </tr>
                          ))}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
