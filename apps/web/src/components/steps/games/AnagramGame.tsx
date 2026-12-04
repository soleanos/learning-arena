"use client";

import clsx from "clsx";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { play } from "@/lib/client/sound";

interface Word {
  word: string;
  clue: string;
}
interface Tile {
  id: number;
  letter: string;
}
type Status = "play" | "solved" | "skipped";

const MAX_POINTS = 3;

function scramble(word: string): Tile[] {
  const tiles = word.split("").map((letter, id) => ({ id, letter }));
  for (let attempt = 0; attempt < 12; attempt++) {
    for (let i = tiles.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
    }
    if (tiles.map((t) => t.letter).join("") !== word) break;
  }
  return tiles;
}

function WordRound({ entry, onDone }: { entry: Word; onDone: (points: number, status: Status) => void }) {
  const word = entry.word;
  const tiles = useMemo(() => scramble(word), [word]);
  const [order, setOrder] = useState(tiles.map((t) => t.id));
  const [slots, setSlots] = useState<(number | null)[]>(() => Array(word.length).fill(null));
  const [locked, setLocked] = useState<number[]>([]);
  const [status, setStatus] = useState<Status>("play");
  const [shake, setShake] = useState(0);
  const byId = useMemo(() => new Map(tiles.map((t) => [t.id, t])), [tiles]);
  const used = new Set(slots.filter((s): s is number => s !== null));
  const points = Math.max(1, MAX_POINTS - locked.length);

  const check = useCallback(
    (next: (number | null)[]) => {
      if (next.some((s) => s === null)) return;
      const guess = next.map((id) => byId.get(id!)!.letter).join("");
      if (guess === word) {
        setStatus("solved");
        play("correct");
      } else {
        setShake((s) => s + 1);
        play("wrong");
      }
    },
    [byId, word],
  );

  const place = useCallback(
    (tileId: number) => {
      if (status !== "play" || used.has(tileId)) return;
      const free = slots.findIndex((s) => s === null);
      if (free < 0) return;
      const next = [...slots];
      next[free] = tileId;
      setSlots(next);
      play("click");
      check(next);
    },
    [status, used, slots, check],
  );

  const remove = useCallback(
    (slot: number) => {
      if (status !== "play" || locked.includes(slot) || slots[slot] === null) return;
      const next = [...slots];
      next[slot] = null;
      setSlots(next);
    },
    [status, locked, slots],
  );

  const hint = () => {
    if (status !== "play") return;
    const slot = word.split("").findIndex((letter, i) => !locked.includes(i) && (slots[i] === null || byId.get(slots[i]!)!.letter !== letter));
    if (slot < 0) return;
    const letter = word[slot];
    const next = [...slots];
    // Prend de préférence une tuile libre portant la bonne lettre, sinon la retire d'un emplacement non verrouillé.
    let tileId = tiles.find((t) => t.letter === letter && !next.includes(t.id))?.id;
    if (tileId === undefined) {
      const from = next.findIndex((id, i) => id !== null && !locked.includes(i) && byId.get(id)!.letter === letter);
      tileId = next[from]!;
      next[from] = null;
    }
    if (next[slot] !== null) next[slot] = null;
    next[slot] = tileId;
    setSlots(next);
    setLocked((l) => [...l, slot]);
    play("flip");
    check(next);
  };

  const skip = () => {
    const pool = [...tiles];
    setSlots(
      word.split("").map((letter) => {
        const [tile] = pool.splice(
          pool.findIndex((t) => t.letter === letter),
          1,
        );
        return tile.id;
      }),
    );
    setStatus("skipped");
    play("wrong");
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (status !== "play") {
        if (e.key === "Enter") onDone(status === "solved" ? points : 0, status);
        return;
      }
      if (e.key === "Backspace") {
        const last = [...slots.keys()].reverse().find((i) => slots[i] !== null && !locked.includes(i));
        if (last !== undefined) remove(last);
        return;
      }
      const letter = e.key.length === 1 ? e.key.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase() : "";
      if (!/^[A-Z]$/.test(letter)) return;
      const tile = order.map((id) => byId.get(id)!).find((t) => t.letter === letter && !used.has(t.id));
      if (tile) place(tile.id);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [status, slots, locked, order, byId, used, place, remove, onDone, points]);

  const big = word.length <= 9;
  const tileBox = big ? "h-12 w-11 text-2xl sm:h-14 sm:w-12" : "h-10 w-9 text-xl sm:h-12 sm:w-10";

  return (
    <LayoutGroup>
      <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-white/10 to-white/[0.02] p-5 text-center">
        <p className="text-xs font-bold tracking-widest text-cyan-300 uppercase">Définition</p>
        <p className="mt-2 font-display text-xl leading-snug font-bold">{entry.clue}</p>
        <p className="mt-2 text-xs text-white/45">{word.length} lettres</p>
      </div>

      <motion.div key={shake} animate={shake ? { x: [0, -12, 12, -8, 8, 0] } : {}} transition={{ duration: 0.4 }} className="mt-6 flex flex-wrap justify-center gap-1.5 sm:gap-2">
        {slots.map((tileId, i) => {
          const tile = tileId !== null ? byId.get(tileId) : null;
          const isLocked = locked.includes(i);
          return (
            <button
              key={i}
              type="button"
              onClick={() => remove(i)}
              className={clsx(
                "relative flex items-center justify-center rounded-xl border-2 font-display font-bold transition-colors",
                tileBox,
                status === "solved" ? "border-emerald-400/70 bg-emerald-500/20" : status === "skipped" ? "border-amber-400/60 bg-amber-500/10" : tile ? "border-white/25 bg-white/5" : "border-dashed border-white/20 bg-black/10",
              )}
            >
              {tile && (
                <motion.span layoutId={`tile-${tile.id}`} className={clsx("flex h-full w-full items-center justify-center rounded-[10px]", isLocked ? "bg-cyan-500/25 text-cyan-100" : "text-white")}>
                  {tile.letter}
                </motion.span>
              )}
            </button>
          );
        })}
      </motion.div>

      <div className="mt-6 flex min-h-14 flex-wrap justify-center gap-2">
        {order.map((id) => {
          const tile = byId.get(id)!;
          if (used.has(id)) return <span key={id} className={clsx("rounded-xl border border-white/5 bg-white/[0.02]", tileBox)} />;
          return (
            <motion.button
              key={id}
              layoutId={`tile-${id}`}
              type="button"
              whileHover={{ y: -3 }}
              whileTap={{ scale: 0.92 }}
              disabled={status !== "play"}
              onClick={() => place(id)}
              className={clsx("on-accent rounded-xl bg-gradient-to-b from-violet-400 to-fuchsia-600 font-display font-bold text-white shadow-lg shadow-fuchsia-900/40", tileBox)}
            >
              {tile.letter}
            </motion.button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {status === "play" ? (
          <motion.div key="actions" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-6 flex flex-wrap justify-center gap-2">
            <button type="button" className="btn-ghost" onClick={() => setOrder((o) => [...o].sort(() => Math.random() - 0.5))}>
              🔀 Mélanger
            </button>
            <button type="button" className="btn-ghost" onClick={hint} disabled={locked.length >= word.length - 1}>
              💡 Révéler une lettre <span className="text-white/45">(−1 pt)</span>
            </button>
            <button type="button" className="btn-ghost" onClick={skip}>
              ⏭️ Passer
            </button>
          </motion.div>
        ) : (
          <motion.div key="done" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-6 text-center">
            <p className="font-display text-lg font-bold">
              {status === "solved" ? `✨ Trouvé ! +${points} point${points > 1 ? "s" : ""}` : `La réponse était « ${word} ».`}
            </p>
            <button type="button" className="btn-primary mt-3 px-8" onClick={() => onDone(status === "solved" ? points : 0, status)}>
              Continuer (Entrée)
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </LayoutGroup>
  );
}

export function AnagramGame({ words, onFinish }: { words: Word[]; onFinish: (score: number, max: number, perfect: boolean) => void }) {
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<number[]>([]);
  const total = results.reduce((s, p) => s + p, 0);
  const max = words.length * MAX_POINTS;

  const done = useCallback(
    (points: number) => {
      const next = [...results, points];
      setResults(next);
      if (index + 1 >= words.length) {
        const score = next.reduce((s, p) => s + p, 0);
        onFinish(score, max, score === max);
      } else {
        setIndex((i) => i + 1);
      }
    },
    [results, index, words.length, max, onFinish],
  );

  return (
    <div>
      <div className="mb-5 flex items-center justify-between text-sm">
        <div className="flex gap-1.5">
          {words.map((_, i) => (
            <span
              key={i}
              className={clsx(
                "h-2.5 w-8 rounded-full transition-colors",
                i < results.length ? (results[i] === MAX_POINTS ? "bg-emerald-400" : results[i] > 0 ? "bg-amber-400" : "bg-rose-400") : i === index ? "bg-white/50" : "bg-white/10",
              )}
            />
          ))}
        </div>
        <span className="chip border-white/10 bg-white/5">
          🏆 {total}/{max} pts
        </span>
      </div>
      <WordRound key={index} entry={words[index]} onDone={done} />
      <p className="mt-5 text-center text-xs text-white/40">Astuce : tapez les lettres au clavier, Retour arrière pour effacer.</p>
    </div>
  );
}
