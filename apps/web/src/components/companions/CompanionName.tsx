"use client";

import { useCompanion } from "@/components/companions/useCompanion";

/** Nom du compagnon du joueur, utilisable depuis une page serveur. */
export function CompanionName() {
  return <>{useCompanion().name}</>;
}
