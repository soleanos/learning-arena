import { randomUUID } from "node:crypto";
import type { Store } from "@arena/db/types";
import { ITEMS_BY_ID } from "@arena/domain/economy/catalog";
import { nowIso } from "@arena/domain/clock";
import { getProfiles } from "../economy/wallet";
import { HttpError } from "../server/http";
import type { RequestContext } from "../server/context";
import { getActiveSeason, getSeason, seasonStatus } from "./service";

/** Nombre de messages conservés par saison (tampon circulaire dans un seul document). */
const KEPT_MESSAGES = 100;

interface ChatMessage {
  id: string;
  userId: string;
  name: string;
  avatar: string;
  text: string;
  at: string;
}

interface ChatDoc {
  seasonId: string;
  messages: ChatMessage[];
}

/** Chat de la saison en cours (ou de la saison demandée) ; la carte du profil (cadre, titre) est résolue à la lecture pour rester à jour. */
export async function getSeasonChat(ctx: RequestContext, seasonId?: string, since?: string) {
  const season = seasonId ? { id: seasonId, data: (await getSeason(ctx.store, seasonId)).data } : await getActiveSeason(ctx.store);
  if (!season) return { season: null, open: false, messages: [] };
  const doc = await ctx.store.docGet<ChatDoc>("season_chat", season.id);
  const all = doc?.data.messages ?? [];
  const messages = since ? all.filter((m) => m.at > since) : all;
  const profiles = await getProfiles(ctx.store, [...new Set(messages.map((m) => m.userId))]);
  return {
    season: { id: season.id, name: season.data.name, emoji: season.data.emoji },
    open: seasonStatus(season.data) === "active",
    messages: messages.map((m) => {
      const p = profiles.get(m.userId);
      return {
        id: m.id,
        name: m.name,
        avatar: m.avatar,
        text: m.text,
        at: m.at,
        frame: p?.frame ? (ITEMS_BY_ID.get(p.frame)?.preview ?? null) : null,
        title: p?.title ? (ITEMS_BY_ID.get(p.title)?.name ?? null) : null,
        isMe: m.userId === ctx.user.id,
      };
    }),
  };
}

export async function postSeasonChat(ctx: RequestContext, text: string) {
  const season = await getActiveSeason(ctx.store);
  if (!season) throw new HttpError(409, "Aucune saison en cours : le chat rouvrira avec la prochaine saison.");
  const message: ChatMessage = { id: randomUUID(), userId: ctx.user.id, name: ctx.user.displayName, avatar: ctx.user.avatar, text, at: nowIso() };
  await ctx.store.atomic(async (tx) => {
    const current = (await tx.get<ChatDoc>("season_chat", season.id))?.data.messages ?? [];
    await tx.put<ChatDoc>("season_chat", season.id, { seasonId: season.id, messages: [...current, message].slice(-KEPT_MESSAGES) });
  });
  return { id: message.id, at: message.at };
}

export async function deleteChatMessage(store: Store, seasonId: string, messageId: string): Promise<ChatMessage | null> {
  return store.atomic(async (tx) => {
    const doc = (await tx.get<ChatDoc>("season_chat", seasonId))?.data;
    const removed = doc?.messages.find((m) => m.id === messageId) ?? null;
    if (!doc || !removed) throw new HttpError(404, "Message introuvable");
    await tx.put<ChatDoc>("season_chat", seasonId, { ...doc, messages: doc.messages.filter((m) => m.id !== messageId) });
    return removed;
  });
}
