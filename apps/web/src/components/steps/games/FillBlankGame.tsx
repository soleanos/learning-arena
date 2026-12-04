"use client";

import clsx from "clsx";
import { motion } from "motion/react";
import { useMemo, useState } from "react";
import { play } from "@/lib/client/sound";
import { Markdown } from "@/components/Markdown";

type Segment = { type: "text"; value: string } | { type: "blank"; index: number; answer: string };

function parse(text: string): Segment[] {
  const segments: Segment[] = [];
  let last = 0;
  let blank = 0;
  for (const m of text.matchAll(/\[\[([^\]]+)\]\]/g)) {
    if (m.index! > last) segments.push({ type: "text", value: text.slice(last, m.index) });
    segments.push({ type: "blank", index: blank++, answer: m[1].trim() });
    last = m.index! + m[0].length;
  }
  if (last < text.length) segments.push({ type: "text", value: text.slice(last) });
  return segments;
}

const normalize = (s: string) => s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function FillBlankGame({ text, distractors, explanation, onFinish }: { text: string; distractors: string[]; explanation: string; onFinish: (score: number, max: number, perfect: boolean) => void }) {
  const segments = useMemo(() => parse(text), [text]);
  const blanks = segments.filter((s): s is Extract<Segment, { type: "blank" }> => s.type === "blank");
  const bank = useMemo(() => {
    const words = [...blanks.map((b) => b.answer), ...distractors].map((w, id) => ({ id, w }));
    for (let i = words.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [words[i], words[j]] = [words[j], words[i]];
    }
    return words;
  }, [text, distractors]);

  const [filled, setFilled] = useState<(number | null)[]>(() => blanks.map(() => null));
  const [active, setActive] = useState(0);
  const [checked, setChecked] = useState(false);

  const used = new Set(filled.filter((x): x is number => x !== null));
  const wordOf = (id: number | null) => (id === null ? null : bank.find((b) => b.id === id)!.w);
  const correct = blanks.filter((b, i) => filled[i] !== null && normalize(wordOf(filled[i])!) === normalize(b.answer)).length;

  function pick(id: number) {
    if (checked || used.has(id)) return;
    play("click");
    const target = filled[active] === null ? active : filled.findIndex((f) => f === null);
    if (target === -1) return;
    const next = [...filled];
    next[target] = id;
    setFilled(next);
    const nextEmpty = next.findIndex((f) => f === null);
    setActive(nextEmpty === -1 ? target : nextEmpty);
  }

  function clear(i: number) {
    if (checked) return;
    setActive(i);
    if (filled[i] !== null) {
      play("flip");
      const next = [...filled];
      next[i] = null;
      setFilled(next);
    }
  }

  return (
    <div>
      <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 text-lg leading-[2.6]">
        {segments.map((s, si) =>
          s.type === "text" ? (
            <span key={si}>{s.value}</span>
          ) : (
            <button
              key={si}
              onClick={() => clear(s.index)}
              className={clsx(
                "mx-1 inline-flex min-w-[6rem] items-center justify-center rounded-xl border-2 border-dashed px-3 py-0.5 align-middle text-base leading-normal font-semibold transition",
                !checked && active === s.index && "border-violet-400 bg-violet-500/15",
                !checked && active !== s.index && "border-white/25 bg-white/5",
                checked && filled[s.index] !== null && normalize(wordOf(filled[s.index])!) === normalize(s.answer) && "border-solid border-emerald-400 bg-emerald-500/15",
                checked && (filled[s.index] === null || normalize(wordOf(filled[s.index])!) !== normalize(s.answer)) && "border-solid border-rose-400 bg-rose-500/15",
              )}
              aria-label={`Trou ${s.index + 1}`}
            >
              {wordOf(filled[s.index]) ?? "\u00a0"}
              {checked && (filled[s.index] === null || normalize(wordOf(filled[s.index])!) !== normalize(s.answer)) && (
                <span className="ml-2 text-sm text-emerald-300">→ {s.answer}</span>
              )}
            </button>
          ),
        )}
      </div>

      {!checked && (
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {bank.map((b) => (
            <motion.button
              key={b.id}
              layout
              onClick={() => pick(b.id)}
              disabled={used.has(b.id)}
              className={clsx("rounded-xl border px-4 py-2 font-semibold transition", used.has(b.id) ? "border-white/5 bg-white/[0.02] text-white/20" : "border-violet-400/40 bg-violet-500/15 hover:-translate-y-0.5 hover:bg-violet-500/25")}
            >
              {b.w}
            </motion.button>
          ))}
        </div>
      )}

      {!checked ? (
        <button
          className="btn-primary mt-6 w-full"
          disabled={filled.some((f) => f === null)}
          onClick={() => {
            setChecked(true);
            play(correct === blanks.length ? "correct" : "wrong");
          }}
        >
          Vérifier
        </button>
      ) : (
        <div className="mt-6 space-y-4">
          <div className={clsx("rounded-2xl p-4", correct === blanks.length ? "bg-emerald-500/10" : "bg-amber-500/10")}>
            <p className="font-display text-lg font-bold">{correct === blanks.length ? "Texte complété à la perfection ! ✍️" : `${correct}/${blanks.length} mots justes`}</p>
            <Markdown className="mt-1 text-sm">{explanation}</Markdown>
          </div>
          <button className="btn-primary w-full" onClick={() => onFinish(correct, blanks.length, correct === blanks.length)}>
            Continuer
          </button>
        </div>
      )}
    </div>
  );
}
