"use client";

import { useCallback, useState } from "react";
import { COMPANIONS, companionFromItem, companionStage, DEFAULT_COMPANION, nextEvolutionLevel, type CompanionId, type CompanionStage } from "@arena/domain/companions";
import { useApp, useOptionalApp, type ProfileView } from "@/components/Providers";
import { v1 } from "@/lib/client/api";
import { play } from "@/lib/client/sound";

/** Compagnon courant du joueur (Lumi tant qu'aucun choix n'a été fait) et son stade d'évolution. */
export function useCompanion() {
  const app = useOptionalApp();
  const chosen = companionFromItem(app?.economy?.profile.companion);
  const id: CompanionId = chosen ?? DEFAULT_COMPANION;
  const level = app?.user?.level ?? 1;
  const stage: CompanionStage = companionStage(level);
  const info = COMPANIONS[id];
  return { id, chosen, info, name: info.name, level, stage, stageInfo: info.stages[stage], nextLevel: nextEvolutionLevel(level) };
}

/** Choisit (ou change) le compagnon : gratuit, enregistré dans le profil. */
export function useChooseCompanion() {
  const { setEconomy, toast } = useApp();
  const [busy, setBusy] = useState<CompanionId | null>(null);
  const choose = useCallback(
    async (id: CompanionId) => {
      setBusy(id);
      try {
        const { profile } = await v1<{ profile: ProfileView }>("/me/equip", { method: "POST", json: { slot: "companion", itemId: COMPANIONS[id].itemId } });
        setEconomy((current) => ({ ...current, profile }));
        play("win");
        return true;
      } catch (e) {
        toast((e as Error).message, "error");
        return false;
      } finally {
        setBusy(null);
      }
    },
    [setEconomy, toast],
  );
  return { choose, busy };
}
