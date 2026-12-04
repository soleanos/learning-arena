export const QUESTION_MS = 20_000;
export const REVEAL_MS = 7_000;
export const COUNTDOWN_MS = 4_000;
/** Tolérance réseau accordée au-delà du temps imparti. */
export const LATENCY_GRACE_MS = 1_500;

export type RoomPhase = "lobby" | "countdown" | "question" | "reveal" | "finished";

/** Phase d'une salle déduite uniquement de l'horloge serveur : aucune tâche planifiée n'est nécessaire. */
export function roomPhase(startedAt: string | null, total: number, now: number): { phase: RoomPhase; index: number; endsAt: number | null } {
  if (!startedAt) return { phase: "lobby", index: 0, endsAt: null };
  const start = Date.parse(startedAt);
  if (now < start) return { phase: "countdown", index: 0, endsAt: start };
  const slot = QUESTION_MS + REVEAL_MS;
  const elapsed = now - start;
  const index = Math.floor(elapsed / slot);
  if (index >= total) return { phase: "finished", index: total - 1, endsAt: null };
  const within = elapsed - index * slot;
  return within < QUESTION_MS
    ? { phase: "question", index, endsAt: start + index * slot + QUESTION_MS }
    : { phase: "reveal", index, endsAt: start + (index + 1) * slot };
}

export function questionStart(startedAt: string, index: number) {
  return Date.parse(startedAt) + index * (QUESTION_MS + REVEAL_MS);
}

/** Barème : 500 points pour une bonne réponse + jusqu'à 500 de bonus de rapidité ; la dernière question compte double. */
export function pointsFor(correct: boolean, elapsedMs: number, isFinal: boolean): number {
  if (!correct) return 0;
  const speed = Math.max(0, 1 - Math.max(0, elapsedMs) / QUESTION_MS);
  return Math.round((500 + 500 * speed) * (isFinal ? 2 : 1));
}

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function roomCode(random: () => number = Math.random): string {
  return Array.from({ length: 6 }, () => CODE_ALPHABET[Math.floor(random() * CODE_ALPHABET.length)]).join("");
}

/* ------------------------------------------------------------------ */
/* Table du Savoir                                                     */
/* ------------------------------------------------------------------ */

export const WEDGE_TARGET = 2;
export const TABLE_LIVES = 3;

export function tableScore(state: { wedges: Record<string, number>; lives: number; turns: number; won: boolean }): number {
  const progress = Object.values(state.wedges).reduce((s, v) => s + Math.min(WEDGE_TARGET, v), 0) * 50;
  if (!state.won) return progress;
  return progress + 300 + state.lives * 100 + Math.max(0, 300 - state.turns * 15);
}
