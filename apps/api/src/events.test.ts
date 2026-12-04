import { describe, expect, it } from "vitest";
import { getConfig, openAiBaseUrl } from "./config";
import { subjectMatch } from "./courses/publication";
import { isEventOpen, ITEMS_BY_ID, SHOP_ITEMS } from "@arena/domain/economy/catalog";
import { credit, equip, getInventory, getProfile, purchase } from "./economy/wallet";
import { ADVENT_GIFTS, claimAdvent, eventNow, getAdvent } from "./events/advent";
import { hasAdminRole } from "./server/admin";
import { MemoryStore } from "@arena/db/memory";

const at = (iso: string) => new Date(`${iso}T12:00:00Z`);
const statusOf = async (p: Promise<unknown>) => p.then(() => 0, (e: { status?: number }) => e.status ?? -1);

describe("configuration IA et RBAC", () => {
  it("compose l'URL OpenAI et lit le modèle depuis l'environnement", () => {
    expect(openAiBaseUrl("https://llm.example.com/", "v1")).toBe("https://llm.example.com/v1");
    const config = getConfig({ NODE_ENV: "test", LLM_OPENAI_BASE_URL: "https://llm.example.com", LLM_OPENAI_VERSION: "v1", LLM_MODEL: "m", LLM_MAX_TOKENS: "16384" });
    expect(config.llmProvider).toBe("openai");
    expect(config.litellm).toMatchObject({ baseUrl: "https://llm.example.com/v1", model: "m", maxTokens: 16384 });
  });

  it("désigne les administrateurs par e-mail, sans tenir compte de la casse", () => {
    const config = getConfig({ NODE_ENV: "test", ADMIN_EMAILS: "Anna.Admin@corp.com, bob@corp.com" });
    expect(hasAdminRole({ user: { id: "u1" } as never, email: "anna.admin@corp.com" }, config)).toBe(true);
    expect(hasAdminRole({ user: { id: "u2" } as never, email: "eve@corp.com" }, config)).toBe(false);
    expect(hasAdminRole({ user: { id: "u3" } as never, email: null }, config)).toBe(false);
  });
});

describe("similarité de sujet", () => {
  it("reconnaît le même sujet et distingue les sujets voisins", () => {
    expect(subjectMatch("Apprendre Kubernetes", { topic: "Kubernetes", title: "Kubernetes en pratique" }).same).toBe(true);
    expect(subjectMatch("Java", { topic: "JavaScript", title: "JavaScript moderne" }).same).toBe(false);
    expect(subjectMatch("Python pour la data science", { topic: "Python", title: "Python" }).same).toBe(false);
  });
});

describe("compagnons", () => {
  it("se choisissent gratuitement, sans achat ni inventaire, et ne se retirent pas", async () => {
    const store = new MemoryStore();
    expect((await getProfile(store, "u")).companion).toBeNull();
    await equip(store, "u", { slot: "companion", itemId: "companion-tilio" });
    expect((await getProfile(store, "u")).companion).toBe("companion-tilio");
    await equip(store, "u", { slot: "companion", itemId: "companion-pip" });
    expect((await getProfile(store, "u")).companion).toBe("companion-pip");
    expect(await statusOf(equip(store, "u", { slot: "companion", itemId: null }))).toBe(400);
    expect(await statusOf(equip(store, "u", { slot: "companion", itemId: "mascot-cap" }))).toBe(400);
    expect(await statusOf(purchase(store, "u", 1, "companion-folio", 1, null))).toBe(409);
  });
});

describe("événement Noël", () => {
  it("n'ouvre la boutique Noël que du 1er au 25 décembre", () => {
    expect(isEventOpen("christmas", at("2025-12-01"))).toBe(true);
    expect(isEventOpen("christmas", at("2025-12-25"))).toBe(true);
    expect(isEventOpen("christmas", at("2025-11-30"))).toBe(false);
    expect(isEventOpen("christmas", at("2025-12-26"))).toBe(false);
  });

  it("refuse l'achat d'un article Noël hors période", async () => {
    const store = new MemoryStore();
    const item = SHOP_ITEMS.find((i) => i.event === "christmas" && !i.consumable)!;
    await credit(store, "u", 5000, "test");
    expect(await statusOf(purchase(store, "u", 99, item.id, 1, null, { now: at("2025-11-15") }))).toBe(403);
    expect(await statusOf(purchase(store, "u", 99, item.id, 1, null, { now: at("2025-12-15") }))).toBe(0);
    expect((await getInventory(store, "u")).items[item.id]).toBe(1);
  });

  it("propose 25 cadeaux distincts qui référencent des objets existants", () => {
    expect(ADVENT_GIFTS.map((g) => g.day)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
    expect(new Set(ADVENT_GIFTS.map((g) => g.label)).size).toBe(25);
    for (const g of ADVENT_GIFTS) for (const { id } of g.bundle.items ?? []) expect(ITEMS_BY_ID.has(id), id).toBe(true);
  });

  it("ne délivre qu'un cadeau par jour, uniquement pendant le calendrier", async () => {
    const store = new MemoryStore();
    expect(await statusOf(claimAdvent(store, "u", at("2025-11-30")))).toBe(403);
    await claimAdvent(store, "u", at("2025-12-03"));
    expect(await statusOf(claimAdvent(store, "u", at("2025-12-03")))).toBe(409);
    const view = await getAdvent(store, "u", at("2025-12-04"));
    expect(view.days.slice(0, 4).map((d) => d.state)).toEqual(["missed", "missed", "claimed", "today"]);
    expect(view.days[4].state).toBe("locked");
  });

  it("permet de simuler la date des événements", () => {
    expect(eventNow({ EVENTS_PREVIEW_DATE: "2025-12-10" } as unknown as NodeJS.ProcessEnv).toISOString().slice(0, 10)).toBe("2025-12-10");
  });
});
