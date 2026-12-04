"use client";

import clsx from "clsx";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { Reorder } from "motion/react";
import { useMemo, useState } from "react";
import { play } from "@/lib/client/sound";
import { Markdown } from "@/components/Markdown";

interface Item {
  id: number;
  text: string;
}

function shuffled(items: string[]): Item[] {
  const list = items.map((text, id) => ({ id, text }));
  for (let attempt = 0; attempt < 10; attempt++) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    if (list.some((item, i) => item.id !== i)) break;
  }
  return list;
}

export function OrderGame({ prompt, items, explanation, onFinish }: { prompt: string; items: string[]; explanation: string; onFinish: (score: number, max: number, perfect: boolean) => void }) {
  const initial = useMemo(() => shuffled(items), [items]);
  const [order, setOrder] = useState<Item[]>(initial);
  const [checked, setChecked] = useState(false);

  const correctCount = order.filter((item, i) => item.id === i).length;

  function move(index: number, delta: number) {
    const target = index + delta;
    if (checked || target < 0 || target >= order.length) return;
    play("click");
    const next = [...order];
    [next[index], next[target]] = [next[target], next[index]];
    setOrder(next);
  }

  function check() {
    setChecked(true);
    play(correctCount === items.length ? "correct" : "wrong");
  }

  return (
    <div>
      <p className="mb-4 text-center font-display text-xl font-bold">{prompt}</p>
      <Reorder.Group axis="y" values={order} onReorder={checked ? () => undefined : setOrder} className="space-y-2.5">
        {order.map((item, i) => (
          <Reorder.Item
            key={item.id}
            value={item}
            dragListener={!checked}
            className={clsx(
              "flex items-center gap-3 rounded-2xl border-2 bg-ink-800/80 px-3 py-3 select-none",
              !checked && "cursor-grab border-white/10 active:cursor-grabbing active:border-violet-400",
              checked && item.id === i && "border-emerald-400 bg-emerald-500/10",
              checked && item.id !== i && "border-rose-400 bg-rose-500/10",
            )}
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/10 font-bold">{i + 1}</span>
            <span className="flex-1 font-medium">{item.text}</span>
            {checked ? (
              <span className="text-xs font-semibold text-white/60">{item.id === i ? "✅" : `→ position ${item.id + 1}`}</span>
            ) : (
              <span className="flex items-center gap-1">
                <button type="button" onClick={() => move(i, -1)} className="rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white" aria-label="Monter">
                  <ArrowUp size={16} />
                </button>
                <button type="button" onClick={() => move(i, 1)} className="rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white" aria-label="Descendre">
                  <ArrowDown size={16} />
                </button>
                <GripVertical size={18} className="text-white/30" />
              </span>
            )}
          </Reorder.Item>
        ))}
      </Reorder.Group>

      {!checked ? (
        <button className="btn-primary mt-6 w-full" onClick={check}>
          Vérifier mon ordre
        </button>
      ) : (
        <div className="mt-6 space-y-4">
          <div className={clsx("rounded-2xl p-4", correctCount === items.length ? "bg-emerald-500/10" : "bg-amber-500/10")}>
            <p className="font-display text-lg font-bold">
              {correctCount === items.length ? "Ordre parfait ! 🎯" : `${correctCount}/${items.length} bien placés`}
            </p>
            {correctCount < items.length && (
              <ol className="mt-2 list-decimal pl-5 text-sm text-white/75">
                {items.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ol>
            )}
            <Markdown className="mt-2 text-sm">{explanation}</Markdown>
          </div>
          <button className="btn-primary w-full" onClick={() => onFinish(correctCount, items.length, correctCount === items.length)}>
            Continuer
          </button>
        </div>
      )}
    </div>
  );
}
