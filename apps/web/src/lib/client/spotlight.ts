"use client";

export type SpotlightTone = "gold" | "violet" | "cyan" | "rose" | "emerald";

export interface SpotlightReward {
  icon: string;
  title: string;
  subtitle?: string;
  eyebrow?: string;
  tone?: SpotlightTone;
  chips?: string[];
}

type Listener = (reward: SpotlightReward) => void;
const listeners = new Set<Listener>();

/** Met en scène une récompense (trophée, badge, objet) dans l'overlay global ; les appels successifs sont mis en file. */
export function spotlight(reward: SpotlightReward) {
  for (const l of listeners) l(reward);
}

export function onSpotlight(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
