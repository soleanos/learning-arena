"use client";

import { useSyncExternalStore } from "react";

/** Téléphone, ou petite tablette tactile : on y privilégie les formats courts (leçons, quiz, jeux) plutôt que l'éditeur de code. */
export const HANDHELD_QUERY = "(max-width: 767px), (pointer: coarse) and (max-width: 1023px)";

export function isHandheld(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(HANDHELD_QUERY).matches;
}

function subscribe(onChange: () => void) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => undefined;
  const mql = window.matchMedia(HANDHELD_QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

/** `false` au rendu serveur, puis la valeur réelle dès l'hydratation. */
export function useHandheld(): boolean {
  return useSyncExternalStore(subscribe, isHandheld, () => false);
}
