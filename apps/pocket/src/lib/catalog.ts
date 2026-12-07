import type { PocketCatalog, PocketCourseDetail } from "./types";

let catalogCache: PocketCatalog | null = null;
const courseCache = new Map<string, PocketCourseDetail>();

export async function fetchCatalog(): Promise<PocketCatalog> {
  if (catalogCache) return catalogCache;
  const res = await fetch("./data/catalog.json");
  if (!res.ok) throw new Error("Impossible de charger le catalogue hors-ligne.");
  const data = (await res.json()) as PocketCatalog;
  catalogCache = data;
  return data;
}

export async function fetchCourse(slug: string): Promise<PocketCourseDetail> {
  const hit = courseCache.get(slug);
  if (hit) return hit;
  const res = await fetch(`./data/courses/${encodeURIComponent(slug)}.json`);
  if (!res.ok) throw new Error("Parcours introuvable dans le catalogue.");
  const data = (await res.json()) as PocketCourseDetail;
  courseCache.set(slug, data);
  return data;
}
