import type { Doc } from "./types";
import { nowIso } from "@arena/domain/clock";

export const PROGRESS_COLLECTIONS = ["wallets", "inventories", "profiles", "ledger", "idempotency", "collections", "card-quizzes", "attempts", "table_scores", "reward_notices", "course_adoptions", "million_games", "arena_question_history"];
export const SHARED_PROGRESS_COLLECTIONS = ["thrones", "rooms", "trades", "course_pubs"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** undefined : inchangé ; null : supprimer. Les données des autres joueurs sont conservées. */
export function resetProgressDocument(doc: Doc, userId: string): Record<string, unknown> | null | undefined {
  if (doc.owner === userId && PROGRESS_COLLECTIONS.includes(doc.collection)) return null;
  const value = doc.data;
  if (!isRecord(value)) return undefined;
  // Un parcours déjà public reste disponible pour les autres apprenants (son plan est figé dans la publication).
  if (doc.collection === "course_pubs" && doc.owner === userId) return value.status === "public" ? undefined : null;
  if (doc.collection === "thrones" && isRecord(value.holder) && value.holder.userId === userId) {
    return { ...value, holder: null, score: 0, defenses: 0, since: null };
  }
  if (doc.collection === "trades" && value.status === "open" && (value.fromUserId === userId || value.toUserId === userId)) {
    return { ...value, status: "cancelled", resolvedAt: nowIso() };
  }
  if (doc.collection === "rooms" && isRecord(value.players) && userId in value.players) {
    const players = { ...value.players };
    delete players[userId];
    const next = Object.entries(players)[0];
    if (!next) return null;
    return {
      ...value,
      players,
      ...(value.hostId === userId ? { hostId: next[0], hostName: isRecord(next[1]) ? next[1].name : value.hostName } : {}),
    };
  }
  return undefined;
}
