import { describe, expect, it } from "vitest";
import { DAILY_THRONE_TABLE, deliverReward, drawReward, listRewardNotices, seasonRankReward } from "./economy/rewards";
import { adjustBalance, getInventory, getWallet, purchase } from "./economy/wallet";
import { deleteChatMessage, getSeasonChat, postSeasonChat } from "./seasons/chat";
import { invalidateBans } from "./server/bans";
import type { RequestContext } from "./server/context";
import { nowIso } from "@arena/domain/clock";
import { adjustSeasonXp, createSeason, listSeasonViews, playerSeasonStanding, seasonStandings, seasonStatus, stopSeason, updateSeason, validateSeasonWindow } from "./seasons/service";
import { MemoryStore } from "@arena/db/memory";

const H = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const status = (fn: () => unknown) => {
  try {
    fn();
    return 0;
  } catch (e) {
    return (e as { status?: number }).status ?? -1;
  }
};

describe("saisons", () => {
  const now = Date.parse("2025-06-01T12:00:00Z");

  it("dérive le statut, y compris l'annulation d'une saison arrêtée avant son début", () => {
    const s = { startsAt: iso(now - H), endsAt: iso(now + H), stoppedAt: null };
    expect(seasonStatus(s, now)).toBe("active");
    expect(seasonStatus(s, now - 2 * H)).toBe("scheduled");
    expect(seasonStatus(s, now + 2 * H)).toBe("ended");
    expect(seasonStatus({ ...s, stoppedAt: iso(now - 30 * 60_000) }, now)).toBe("ended");
    expect(seasonStatus({ ...s, stoppedAt: iso(now - 2 * H) }, now)).toBe("cancelled");
  });

  it("refuse les fenêtres incohérentes ou qui chevauchent une saison non terminée", () => {
    const ok = { startsAt: iso(now), endsAt: iso(now + 24 * H) };
    expect(status(() => validateSeasonWindow(ok, [], now))).toBe(0);
    expect(status(() => validateSeasonWindow({ startsAt: ok.endsAt, endsAt: ok.startsAt }, [], now))).toBe(400);
    expect(status(() => validateSeasonWindow({ startsAt: iso(now - 48 * H), endsAt: iso(now - H) }, [], now))).toBe(400);
    const running = { id: "a", data: { startsAt: iso(now - H), endsAt: iso(now + 2 * H), stoppedAt: null } };
    expect(status(() => validateSeasonWindow(ok, [running], now))).toBe(409);
    expect(status(() => validateSeasonWindow({ startsAt: iso(now + 2 * H), endsAt: iso(now + 30 * H) }, [running], now))).toBe(0);
    const finished = { id: "b", data: { ...running.data, stoppedAt: iso(now - 30 * 60_000) } };
    expect(status(() => validateSeasonWindow(ok, [finished], now))).toBe(0);
  });

  it("récompense chaque rang selon les paliers", () => {
    expect(seasonRankReward(1).items.map((i) => i.id)).toEqual(expect.arrayContaining(["title-season-champion", "frame-season-laurel"]));
    expect(seasonRankReward(3).items.map((i) => i.id)).toContain("title-season-podium");
    expect(seasonRankReward(7)).toEqual({ gems: 120, items: [] });
    expect(seasonRankReward(40).gems).toBe(50);
    expect(seasonRankReward(400).gems).toBe(20);
  });

  it("se crée, se modifie, s'arrête et verrouille ses objets de saison", async () => {
    const store = new MemoryStore();
    const created = await createSeason(store, { name: "Saison test", emoji: "🧪", description: "", startsAt: iso(Date.now() - H), endsAt: iso(Date.now() + 24 * H) }, "admin");
    expect(created.status).toBe("active");
    await expect(createSeason(store, { name: "Doublon", emoji: "x", description: "", startsAt: iso(Date.now()), endsAt: iso(Date.now() + 2 * H) }, "admin")).rejects.toMatchObject({ status: 409 });
    await expect(updateSeason(store, created.id, { startsAt: iso(Date.now()) })).rejects.toMatchObject({ status: 409 });
    const newEnd = iso(Date.now() + 48 * H);
    expect((await updateSeason(store, created.id, { endsAt: newEnd })).endsAt).toBe(newEnd);

    const userId = crypto.randomUUID();
    await expect(purchase(store, userId, 50, "title-season-champion", 1, "k1", { seasonActive: true })).rejects.toMatchObject({ status: 403 });
    await expect(purchase(store, userId, 50, "title-season-pioneer", 1, "k2", { seasonActive: false })).rejects.toMatchObject({ status: 403 });

    await stopSeason(store, created.id);
    const views = await listSeasonViews(store);
    expect(views.current).toBeNull();
    expect(views.past[0]).toMatchObject({ id: created.id, status: "ended", finalized: true });
    await expect(updateSeason(store, created.id, { name: "Renommée" })).rejects.toMatchObject({ status: 409 });
  });
});

describe("récompenses", () => {
  it("tire une entrée pondérée de façon déterministe", () => {
    expect(drawReward(DAILY_THRONE_TABLE, () => 0)).toEqual(DAILY_THRONE_TABLE[0].bundle);
    expect(drawReward(DAILY_THRONE_TABLE, () => 0.999999)).toEqual(DAILY_THRONE_TABLE.at(-1)!.bundle);
  });

  it("n'est livrée qu'une fois et convertit un objet unique déjà possédé en gemmes", async () => {
    const store = new MemoryStore();
    const userId = crypto.randomUUID();
    const bundle = { gems: 50, items: [{ id: "title-throne-daily", qty: 1 }] };
    const first = await deliverReward(store, userId, "daily-throne:2025-06-01", "throne-daily", "Trône du jour", "", bundle);
    expect(first).toMatchObject({ gems: 50, items: [{ id: "title-throne-daily", qty: 1 }] });
    expect(await deliverReward(store, userId, "daily-throne:2025-06-01", "throne-daily", "Trône du jour", "", bundle)).toBeNull();
    const second = await deliverReward(store, userId, "daily-throne:2025-06-02", "throne-daily", "Trône du jour", "", bundle);
    expect(second).toMatchObject({ gems: 150, items: [] });
    expect((await getWallet(store, userId)).balance).toBe(200);
    expect((await getInventory(store, userId)).items["title-throne-daily"]).toBe(1);
    expect(await listRewardNotices(store, userId)).toHaveLength(2);
  });
});

describe("modération des joueurs et chat de saison", () => {
  // Le MemoryStore est partagé entre tests : chaque scénario utilise une tranche d'XP distincte et supérieure aux précédentes.
  let round = 0;
  const setup = async () => {
    const base = ++round * 100_000;
    invalidateBans();
    const store = new MemoryStore();
    const running = (await listSeasonViews(store)).current;
    if (running) await stopSeason(store, running.id);
    const season = await createSeason(store, { name: "Saison modérée", emoji: "🛡️", description: "", startsAt: iso(Date.now() - H), endsAt: iso(Date.now() + 24 * H) }, "admin");
    const [alice, bob] = await Promise.all([store.ensureUser(crypto.randomUUID(), { displayName: "Alice", avatar: "🦊" }), store.ensureUser(crypto.randomUUID(), { displayName: "Bob", avatar: "🐻" })]);
    await store.addActivity(alice.id, "step", base + 2_000, {});
    await store.addActivity(bob.id, "step", base + 1_000, {});
    return { store, season, alice, bob, base };
  };

  it("débite sans jamais rendre le solde négatif, de façon idempotente", async () => {
    const { store, alice } = await setup();
    await adjustBalance(store, alice.id, 100, "Atelier", "key-credit-1");
    await adjustBalance(store, alice.id, 100, "Atelier", "key-credit-1");
    expect((await getWallet(store, alice.id)).balance).toBe(100);
    await expect(adjustBalance(store, alice.id, -150, "Correction")).rejects.toMatchObject({ status: 409 });
    expect((await adjustBalance(store, alice.id, -40, "Correction")).balance).toBe(60);
  });

  it("ajuste l'XP totale sans passer sous zéro", async () => {
    const { store, alice } = await setup();
    expect((await store.adjustXp(alice.id, 500)).xp).toBe(500);
    expect((await store.adjustXp(alice.id, -10_000)).xp).toBe(0);
  });

  it("intègre les ajustements de saison et retire les bannis du classement", async () => {
    const { store, season, alice, bob, base } = await setup();
    expect((await playerSeasonStanding(store, season.id, bob.id)).rank).toBe(2);
    expect(await adjustSeasonXp(store, season.id, bob.id, 3_000, "admin")).toMatchObject({ xp: base + 4_000, rank: 1 });
    await store.docPut("bans", bob.id, { reason: "triche", by: "admin", at: nowIso() });
    invalidateBans();
    const standings = await seasonStandings(store, season.id, alice.id);
    expect(standings.rows.map((r) => r.xp)).not.toContain(base + 4_000);
    expect(standings.me).toMatchObject({ rank: 1, name: "Alice" });
    await stopSeason(store, season.id);
    await expect(adjustSeasonXp(store, season.id, alice.id, 10, "admin")).rejects.toMatchObject({ status: 409 });
  });

  it("partage le chat de la saison en cours et le ferme ensuite", async () => {
    const { store, season, alice, bob } = await setup();
    const ctx = (user: typeof alice) => ({ user, store, llmMode: "mock" }) as unknown as RequestContext;
    const posted = await postSeasonChat(ctx(alice), "Bonne saison à tous !");
    const seen = await getSeasonChat(ctx(bob));
    expect(seen).toMatchObject({ open: true, messages: [{ name: "Alice", text: "Bonne saison à tous !", isMe: false }] });
    expect((await getSeasonChat(ctx(bob), undefined, posted.at)).messages).toHaveLength(0);
    await deleteChatMessage(store, season.id, posted.id);
    expect((await getSeasonChat(ctx(bob))).messages).toHaveLength(0);
    await stopSeason(store, season.id);
    await expect(postSeasonChat(ctx(alice), "Encore là ?")).rejects.toMatchObject({ status: 409 });
  });
});
