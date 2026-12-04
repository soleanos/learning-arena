import { HttpError } from "./http";

const globalForRate = globalThis as unknown as { __arenaRate?: Map<string, number[]> };
const hits = (globalForRate.__arenaRate ??= new Map());

/** Limiteur à fenêtre glissante en mémoire, pour protéger la passerelle LLM des abus. */
export function rateLimit(key: string, limit: number, windowMs = 60_000): void {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t: number) => now - t < windowMs);
  if (recent.length >= limit) {
    throw new HttpError(429, "Doucement, champion·ne ! Trop de requêtes d'un coup, réessaie dans quelques secondes.");
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 10_000) {
    for (const [k, v] of hits) if (v.every((t: number) => now - t >= windowMs)) hits.delete(k);
  }
}
