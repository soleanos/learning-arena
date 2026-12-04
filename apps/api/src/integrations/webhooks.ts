import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { z } from "zod";
import { getConfig } from "../config";
import { HttpError } from "../server/http";
import { getStore } from "../store";

export const EVENT_TYPES = [
  "badge.earned",
  "level.up",
  "course.completed",
  "throne.taken",
  "room.finished",
  "daily.podium",
  "leaderboard.digest",
  "card.legendary",
  "review.excellent",
  "season.started",
  "season.ended",
  "throne.reward",
  "course.publish_requested",
  "course.published",
  "test",
] as const;
export type EventType = (typeof EVENT_TYPES)[number];

export interface DomainEvent {
  id: string;
  type: EventType;
  at: string;
  title: string;
  text: string;
  facts?: { title: string; value: string }[];
  link?: string;
  data: Record<string, unknown>;
}

export const WebhookInputSchema = z.object({
  name: z.string().trim().min(2).max(60),
  url: z.string().trim().url().max(500),
  kind: z.enum(["teams", "generic"]),
  events: z.array(z.union([z.enum(EVENT_TYPES), z.literal("*")])).min(1).max(EVENT_TYPES.length + 1),
  enabled: z.boolean().catch(true),
});

export interface WebhookDoc extends z.infer<typeof WebhookInputSchema> {
  secret: string;
  createdAt: string;
  lastDelivery: { at: string; status: number | null; ok: boolean; error?: string } | null;
}

const TEAMS_HOST_SUFFIXES = [".webhook.office.com", ".logic.azure.com", ".powerplatform.com", ".powerautomate.com"];

function isPrivateAddress(ip: string): boolean {
  if (ip.includes(":")) {
    const v6 = ip.toLowerCase();
    return v6 === "::1" || v6 === "::" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80") || v6.startsWith("::ffff:127.") || v6.startsWith("::ffff:10.") || v6.startsWith("::ffff:192.168.");
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

/** Protection SSRF : HTTPS obligatoire, hôtes Teams en liste blanche, adresses internes refusées. */
export async function assertSafeWebhookUrl(rawUrl: string, kind: "teams" | "generic") {
  const config = getConfig();
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new HttpError(400, "URL de webhook invalide");
  }
  if (url.protocol !== "https:" && !(config.webhookAllowPrivate && url.protocol === "http:")) throw new HttpError(400, "Le webhook doit utiliser HTTPS.");
  if (url.username || url.password) throw new HttpError(400, "Les identifiants dans l'URL sont interdits.");
  const host = url.hostname.toLowerCase();
  const extraHosts = (process.env.WEBHOOK_ALLOWED_HOSTS || "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
  if (kind === "teams" && !TEAMS_HOST_SUFFIXES.some((s) => host.endsWith(s)) && !extraHosts.some((h) => host === h || host.endsWith(`.${h}`))) {
    throw new HttpError(400, "Hôte non reconnu pour un webhook Teams (attendu : *.webhook.office.com, *.logic.azure.com ou Power Automate).");
  }
  if (config.webhookAllowPrivate) return;
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (addresses.length === 0) throw new HttpError(400, "Impossible de résoudre l'hôte du webhook.");
  if (addresses.some((a) => isPrivateAddress(a.address))) throw new HttpError(400, "Les webhooks vers des adresses internes sont interdits.");
}

function teamsPayload(event: DomainEvent) {
  const config = getConfig();
  return {
    type: "message",
    attachments: [
      {
        contentType: "application/vnd.microsoft.card.adaptive",
        content: {
          $schema: "http://adaptivecards.io/schemas/adaptive-card.json",
          type: "AdaptiveCard",
          version: "1.4",
          body: [
            { type: "TextBlock", text: config.brandName, size: "Small", weight: "Bolder", color: "Accent", isSubtle: true },
            { type: "TextBlock", text: event.title, size: "Large", weight: "Bolder", wrap: true },
            { type: "TextBlock", text: event.text, wrap: true },
            ...(event.facts?.length ? [{ type: "FactSet", facts: event.facts }] : []),
          ],
          actions: [{ type: "Action.OpenUrl", title: "Ouvrir la plateforme", url: event.link ?? config.publicUrl }],
        },
      },
    ],
  };
}

async function deliver(hook: { id: string; doc: WebhookDoc }, event: DomainEvent) {
  const body = JSON.stringify(hook.doc.kind === "teams" ? teamsPayload(event) : event);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const headers: Record<string, string> = { "Content-Type": "application/json", "User-Agent": "Arena-Webhooks/1.0" };
  if (hook.doc.kind === "generic") {
    headers["X-Arena-Event"] = event.type;
    headers["X-Arena-Delivery"] = event.id;
    headers["X-Arena-Timestamp"] = timestamp;
    headers["X-Arena-Signature"] = `sha256=${createHmac("sha256", hook.doc.secret).update(`${timestamp}.${body}`).digest("hex")}`;
  }
  let status: number | null = null;
  let error: string | undefined;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await assertSafeWebhookUrl(hook.doc.url, hook.doc.kind);
      const res = await fetch(hook.doc.url, { method: "POST", headers, body, redirect: "error", signal: AbortSignal.timeout(5000) });
      status = res.status;
      if (res.ok) {
        error = undefined;
        break;
      }
      error = `HTTP ${res.status}`;
      if (res.status < 500 && res.status !== 429) break;
    } catch (e) {
      error = (e as Error).message;
    }
    await new Promise((r) => setTimeout(r, 1000 * 3 ** attempt));
  }
  const store = getStore();
  const current = await store.docGet<WebhookDoc>("webhooks", hook.id);
  if (current) {
    await store.docPut("webhooks", hook.id, { ...current.data, lastDelivery: { at: new Date().toISOString(), status, ok: !error, ...(error ? { error } : {}) } });
  }
  if (error) console.warn(`[arena] webhook « ${hook.doc.name} » en échec : ${error}`);
}

async function subscriptions(): Promise<{ id: string; doc: WebhookDoc }[]> {
  const config = getConfig();
  const docs = (await getStore().docList<WebhookDoc>("webhooks", { limit: 50 })).map((d) => ({ id: d.id, doc: d.data }));
  if (config.teamsWebhookUrl && !docs.some((d) => d.id === "env-teams")) {
    const envDoc: WebhookDoc = { name: "Teams (configuration)", url: config.teamsWebhookUrl, kind: "teams", events: ["*"], enabled: true, secret: "", createdAt: new Date(0).toISOString(), lastDelivery: null };
    await getStore().docPut("webhooks", "env-teams", envDoc);
    docs.push({ id: "env-teams", doc: envDoc });
  }
  return docs;
}

/** Publie un événement métier vers les webhooks abonnés, en arrière-plan et sans jamais bloquer la requête. */
export function emitEvent(input: Omit<DomainEvent, "id" | "at">) {
  const config = getConfig();
  if (!config.features.teams) return;
  const event: DomainEvent = { ...input, id: randomUUID(), at: new Date().toISOString(), link: input.link ?? config.publicUrl };
  void (async () => {
    try {
      const hooks = (await subscriptions()).filter((h) => h.doc.enabled && (h.doc.events.includes("*") || h.doc.events.includes(event.type)));
      await Promise.allSettled(hooks.map((h) => deliver(h, event)));
    } catch (error) {
      console.warn("[arena] diffusion d'événement impossible", error);
    }
  })();
}

export async function listWebhooks() {
  return (await subscriptions()).map(({ id, doc }) => ({ id, name: doc.name, url: doc.url.replace(/(sig|signature|code)=[^&]+/gi, "$1=***"), kind: doc.kind, events: doc.events, enabled: doc.enabled, lastDelivery: doc.lastDelivery, createdAt: doc.createdAt }));
}

export async function createWebhook(input: z.infer<typeof WebhookInputSchema>) {
  await assertSafeWebhookUrl(input.url, input.kind);
  const id = randomUUID();
  const secret = randomBytes(24).toString("hex");
  await getStore().docPut("webhooks", id, { ...input, secret, createdAt: new Date().toISOString(), lastDelivery: null } satisfies WebhookDoc);
  return { id, secret };
}

export async function deleteWebhook(id: string) {
  await getStore().docDelete("webhooks", id);
}

export async function testWebhook(id: string) {
  const hook = await getStore().docGet<WebhookDoc>("webhooks", id);
  if (!hook) throw new HttpError(404, "Webhook introuvable");
  await deliver({ id, doc: hook.data }, { id: randomUUID(), type: "test", at: new Date().toISOString(), title: "✅ Connexion réussie", text: "Ce canal recevra désormais les temps forts de la plateforme d'apprentissage.", data: {}, link: getConfig().publicUrl });
  return (await getStore().docGet<WebhookDoc>("webhooks", id))?.data.lastDelivery ?? null;
}
