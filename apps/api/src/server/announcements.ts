import { randomUUID } from "node:crypto";
import type { Store } from "@arena/db/types";
import type { Announcement } from "@arena/domain/announcements";
import { nowIso } from "@arena/domain/clock";

const COLLECTION = "announcements";
const ACTIVE = "active";

export async function getAnnouncement(store: Store) {
  return { announcement: (await store.docGet<Announcement>(COLLECTION, ACTIVE))?.data ?? null };
}

export async function publishAnnouncement(store: Store, input: { title: string; message: string }) {
  const announcement: Announcement = { ...input, id: randomUUID(), publishedAt: nowIso() };
  await store.docPut(COLLECTION, ACTIVE, announcement);
  return { announcement };
}

export async function removeAnnouncement(store: Store) {
  await store.docDelete(COLLECTION, ACTIVE);
  return { announcement: null };
}
