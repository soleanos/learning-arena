import { useEffect, useState } from "react";

export type PocketRoute =
  | { name: "catalog" }
  | { name: "course"; slug: string }
  | { name: "learn"; slug: string; stepId: string }
  | { name: "certificate"; slug: string }
  | { name: "progress" }
  | { name: "settings" };

export function parseHash(hash: string): PocketRoute {
  const clean = hash.replace(/^#/, "").replace(/^\//, "");
  if (!clean) return { name: "catalog" };
  const parts = clean.split("/").map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
  if (parts[0] === "course" && parts[1]) return { name: "course", slug: parts[1] };
  if (parts[0] === "learn" && parts[1] && parts[2]) return { name: "learn", slug: parts[1], stepId: parts[2] };
  if (parts[0] === "certificate" && parts[1]) return { name: "certificate", slug: parts[1] };
  if (parts[0] === "progress") return { name: "progress" };
  if (parts[0] === "settings") return { name: "settings" };
  return { name: "catalog" };
}

export const catalogHref = () => "#/";
export const courseHref = (slug: string) => `#/course/${encodeURIComponent(slug)}`;
export const learnHref = (slug: string, stepId: string) => `#/learn/${encodeURIComponent(slug)}/${encodeURIComponent(stepId)}`;
export const certificateHref = (slug: string) => `#/certificate/${encodeURIComponent(slug)}`;
export const progressHref = () => "#/progress";
export const settingsHref = () => "#/settings";

export function navigate(href: string): void {
  if (typeof window === "undefined") return;
  const target = href.startsWith("#") ? href : `#${href.startsWith("/") ? href : `/${href}`}`;
  if (window.location.hash === target) {
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }
  window.location.hash = target;
}

export function useRoute(): PocketRoute {
  const [route, setRoute] = useState<PocketRoute>(() =>
    typeof window !== "undefined" ? parseHash(window.location.hash) : { name: "catalog" },
  );

  useEffect(() => {
    const onHash = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return route;
}
