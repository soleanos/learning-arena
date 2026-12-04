/**
 * Horloge métier : toutes les règles de jeu datées (série, défis et trônes du jour, saisons,
 * événements, boutique saisonnière) lisent cette horloge plutôt que Date.now().
 * Un administrateur peut la décaler pour simuler une autre date (voir server/clock.ts) ;
 * la sécurité (jetons, limites de débit, signatures) reste sur l'heure réelle.
 */
const globalForClock = globalThis as unknown as { __arenaClockOffsetMs?: number };

export function clockOffsetMs(): number {
  return globalForClock.__arenaClockOffsetMs ?? 0;
}

export function setClockOffsetMs(offsetMs: number) {
  globalForClock.__arenaClockOffsetMs = Number.isFinite(offsetMs) ? Math.round(offsetMs) : 0;
}

export const nowMs = (): number => Date.now() + clockOffsetMs();
export const now = (): Date => new Date(nowMs());
export const nowIso = (): string => now().toISOString();
