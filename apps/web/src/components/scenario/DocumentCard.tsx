"use client";

import clsx from "clsx";
import { motion } from "motion/react";
import { Markdown } from "@/components/Markdown";
import type { ScenarioDocument } from "@arena/domain/practice-schemas";

const KIND_META: Record<ScenarioDocument["kind"], { label: string; emoji: string }> = {
  email: { label: "E-mail", emoji: "✉️" },
  ticket: { label: "Ticket", emoji: "🎫" },
  log: { label: "Journal", emoji: "📜" },
  metric: { label: "Indicateurs", emoji: "📈" },
  chat: { label: "Messagerie", emoji: "💬" },
  spec: { label: "Spécification", emoji: "📐" },
  code: { label: "Code", emoji: "🧩" },
  note: { label: "Note", emoji: "🗒️" },
};

function Email({ doc }: { doc: ScenarioDocument }) {
  const lines = doc.content.split("\n");
  const headers: [string, string][] = [];
  let i = 0;
  for (; i < lines.length; i++) {
    const m = /^(De|À|A|Cc|Objet|From|To|Subject)\s*:\s*(.+)$/i.exec(lines[i]);
    if (!m) break;
    headers.push([m[1], m[2]]);
  }
  const body = lines.slice(i).join("\n").trim();
  return (
    <div className="overflow-hidden rounded-2xl border border-white/10 bg-ink-800">
      <div className="border-b border-white/10 bg-white/[0.04] px-4 py-3">
        <p className="font-semibold">{doc.title}</p>
        {headers.map(([k, v]) => (
          <p key={k} className="text-xs text-white/55">
            <span className="font-semibold text-white/70">{k} :</span> {v}
          </p>
        ))}
      </div>
      <Markdown className="px-4 py-3 text-sm">{body || doc.content}</Markdown>
    </div>
  );
}

function Ticket({ doc }: { doc: ScenarioDocument }) {
  const key = /\b[A-Z]{2,8}-\d{1,5}\b/.exec(`${doc.title} ${doc.content}`)?.[0];
  return (
    <div className="overflow-hidden rounded-2xl border border-sky-400/25 bg-ink-800">
      <div className="flex items-center gap-2 border-b border-white/10 bg-sky-500/10 px-4 py-2.5">
        <span className="grid h-6 w-6 place-items-center rounded-md bg-sky-500 text-xs text-white">✓</span>
        {key && <span className="font-mono text-xs font-semibold text-sky-200">{key}</span>}
        <span className="truncate font-semibold">{doc.title.replace(key ?? "", "").replace(/^\s*[-:–]\s*/, "")}</span>
      </div>
      <Markdown className="px-4 py-3 text-sm">{doc.content}</Markdown>
    </div>
  );
}

function Log({ doc }: { doc: ScenarioDocument }) {
  return (
    <div className="code-surface overflow-hidden rounded-2xl border border-white/10">
      <div className="flex items-center gap-1.5 border-b border-[#30363d] bg-[#161b22] px-4 py-2">
        <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
        <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
        <span className="code-muted ml-2 text-xs">{doc.title}</span>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap">
        {doc.content.split("\n").map((line, i) => (
          <span key={i} className={clsx("block", /\b(ERROR|FATAL|Exception|5\d\d)\b/.test(line) ? "text-[#ff7b72]" : /\bWARN/.test(line) ? "text-[#d29922]" : "")}>
            {line}
          </span>
        ))}
      </pre>
    </div>
  );
}

function Metric({ doc }: { doc: ScenarioDocument }) {
  const rows = doc.content
    .split("\n")
    .map((l) => /^\s*[-•*]?\s*([^:]{2,60}):\s*(.+)$/.exec(l))
    .filter((m): m is RegExpExecArray => !!m);
  return (
    <div className="rounded-2xl border border-emerald-400/25 bg-ink-800 p-4">
      <p className="text-xs font-bold tracking-wider text-emerald-300 uppercase">📈 {doc.title}</p>
      {rows.length >= 2 ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {rows.map((m) => (
            <div key={m[1]} className="rounded-xl bg-white/5 p-3">
              <p className="text-[11px] text-white/50">{m[1].trim()}</p>
              <p className="mt-0.5 font-display text-lg font-bold">{m[2].trim()}</p>
            </div>
          ))}
        </div>
      ) : (
        <Markdown className="mt-2 text-sm">{doc.content}</Markdown>
      )}
    </div>
  );
}

function Chat({ doc }: { doc: ScenarioDocument }) {
  const lines = doc.content.split("\n").filter(Boolean);
  return (
    <div className="rounded-2xl border border-violet-400/25 bg-ink-800 p-4">
      <p className="text-xs font-bold tracking-wider text-violet-300 uppercase">💬 {doc.title}</p>
      <div className="mt-3 space-y-2">
        {lines.map((line, i) => {
          const m = /^\s*(?:\[[^\]]+\]\s*)?([^:]{2,40}):\s*(.+)$/.exec(line.replace(/\*\*|__/g, ""));
          const name = m?.[1].replace(/[*_]/g, "").trim();
          return m && name ? (
            <div key={i} className="flex gap-2">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-violet-500/25 text-xs font-bold">{name.slice(0, 1).toUpperCase()}</span>
              <div className="rounded-2xl rounded-tl-sm bg-white/[0.06] px-3 py-2 text-sm">
                <p className="text-xs font-semibold text-violet-200">{name}</p>
                <p>{m[2]}</p>
              </div>
            </div>
          ) : (
            <p key={i} className="text-sm text-white/70">
              {line}
            </p>
          );
        })}
      </div>
    </div>
  );
}

function Note({ doc }: { doc: ScenarioDocument }) {
  return (
    <div className="-rotate-[0.6deg] rounded-xl bg-gradient-to-br from-amber-200 to-amber-300 p-4 text-[#3b2f0b] shadow-lg shadow-amber-900/20">
      <p className="font-bold">🗒️ {doc.title}</p>
      <p className="mt-1.5 text-sm whitespace-pre-line">{doc.content}</p>
    </div>
  );
}

function Generic({ doc }: { doc: ScenarioDocument }) {
  const isCode = doc.kind === "code";
  return (
    <div className={clsx("overflow-hidden rounded-2xl border border-white/10", isCode ? "code-surface" : "bg-ink-800")}>
      <p className={clsx("border-b px-4 py-2.5 text-sm font-semibold", isCode ? "border-[#30363d] bg-[#161b22]" : "border-white/10 bg-white/[0.04]")}>
        {KIND_META[doc.kind].emoji} {doc.title}
      </p>
      {isCode ? (
        <pre className="overflow-x-auto p-4 font-mono text-[12.5px] whitespace-pre">{doc.content.replace(/^```\w*\n?|```$/g, "")}</pre>
      ) : (
        <Markdown className="px-4 py-3 text-sm">{doc.content}</Markdown>
      )}
    </div>
  );
}

export function DocumentCard({ doc, delay = 0 }: { doc: ScenarioDocument; delay?: number }) {
  const body =
    doc.kind === "email" ? <Email doc={doc} /> : doc.kind === "ticket" ? <Ticket doc={doc} /> : doc.kind === "log" ? <Log doc={doc} /> : doc.kind === "metric" ? <Metric doc={doc} /> : doc.kind === "chat" ? <Chat doc={doc} /> : doc.kind === "note" ? <Note doc={doc} /> : <Generic doc={doc} />;
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay }}>
      <p className="mb-1.5 text-[11px] font-bold tracking-widest text-white/40 uppercase">
        {KIND_META[doc.kind].emoji} Pièce jointe · {KIND_META[doc.kind].label}
      </p>
      {body}
    </motion.div>
  );
}
