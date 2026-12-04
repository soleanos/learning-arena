import { getConfig } from "../config";
import { clockOffsetMs, nowIso, setClockOffsetMs } from "@arena/domain/clock";
import { getStore } from "../store";
import type { Store } from "@arena/db/types";
import { HttpError } from "./http";

/** Réglage partagé par toutes les instances via le stockage, relu au plus toutes les SYNC_TTL_MS. */
const SETTINGS = "settings";
const CLOCK_ID = "clock";
const SYNC_TTL_MS = 3_000;
const MAX_SHIFT_MS = 5 * 366 * 86_400_000;

interface ClockDoc {
  offsetMs: number;
  setBy: string;
  setAt: string;
}

const globalForSync = globalThis as unknown as { __arenaClockSyncedAt?: number };

export function timeTravelAllowed() {
  return getConfig().timeTravel;
}

/** Aligne le décalage de l'horloge métier sur le réglage enregistré ; force zéro si la simulation est interdite. */
export async function syncClock(store: Store = getStore(), force = false) {
  if (!timeTravelAllowed()) {
    if (clockOffsetMs() !== 0) setClockOffsetMs(0);
    return;
  }
  if (!force && Date.now() - (globalForSync.__arenaClockSyncedAt ?? 0) < SYNC_TTL_MS) return;
  globalForSync.__arenaClockSyncedAt = Date.now();
  try {
    const doc = await store.docGet<ClockDoc>(SETTINGS, CLOCK_ID);
    setClockOffsetMs(doc?.data.offsetMs ?? 0);
  } catch (error) {
    console.warn("[arena] lecture de l'horloge simulée impossible, dernier réglage conservé", error);
  }
}

export async function clockView(store: Store = getStore()) {
  await syncClock(store, true);
  const doc = timeTravelAllowed() ? await store.docGet<ClockDoc>(SETTINGS, CLOCK_ID) : null;
  const offsetMs = clockOffsetMs();
  return {
    allowed: timeTravelAllowed(),
    simulated: offsetMs !== 0,
    now: nowIso(),
    realNow: new Date().toISOString(),
    offsetMs,
    setBy: doc?.data.setBy ?? null,
    setAt: doc?.data.setAt ?? null,
  };
}

/** Simule une date pour toute l'instance (null : retour à l'heure réelle). Le temps continue de s'écouler à partir de la date choisie. */
export async function setSimulatedDate(store: Store, at: string | null, setBy: string) {
  if (!timeTravelAllowed()) throw new HttpError(403, "La simulation de date est désactivée sur cette instance (ADMIN_TIME_TRAVEL=false).");
  if (at === null) {
    await store.docDelete(SETTINGS, CLOCK_ID);
    setClockOffsetMs(0);
  } else {
    const target = Date.parse(at);
    if (Number.isNaN(target)) throw new HttpError(400, "Date invalide.");
    const offsetMs = target - Date.now();
    if (Math.abs(offsetMs) > MAX_SHIFT_MS) throw new HttpError(400, "La date simulée doit rester à moins de 5 ans de la date réelle.");
    await store.docPut<ClockDoc>(SETTINGS, CLOCK_ID, { offsetMs, setBy, setAt: new Date().toISOString() });
    setClockOffsetMs(offsetMs);
  }
  globalForSync.__arenaClockSyncedAt = Date.now();
  console.info(`[arena] horloge métier ${at ? `simulée au ${at}` : "revenue à l'heure réelle"} par ${setBy}`);
  return clockView(store);
}
