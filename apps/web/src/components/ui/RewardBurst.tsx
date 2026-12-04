"use client";

import { Gem, Sparkles, TrendingUp } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef } from "react";
import { celebrate } from "@/lib/client/confetti";
import { play } from "@/lib/client/sound";
import { spotlight } from "@/lib/client/spotlight";
import type { PracticeReward } from "@arena/domain/schemas";
import { useApp } from "@/components/Providers";

/** Récompense inline (XP, gemmes, niveau, badges) pour les entraînements, l'arène et les cartes. */
export function RewardBurst({ reward, compact = false }: { reward: PracticeReward; compact?: boolean }) {
  const { refreshUser } = useApp();
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    void refreshUser();
    if (reward.levelUp) {
      play("levelup");
      celebrate("epic");
      spotlight({ icon: "🚀", eyebrow: "Niveau supérieur", title: `Niveau ${reward.user.level}`, subtitle: reward.user.levelTitle, tone: "violet" });
    } else if (reward.xpGained > 0) {
      play("win");
      celebrate();
    }
    for (const b of reward.newBadges) spotlight({ icon: b.emoji, eyebrow: "Nouveau badge", title: b.name, subtitle: b.description, tone: "gold" });
  }, [reward, refreshUser]);

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className={compact ? "flex flex-wrap items-center gap-2" : "glass p-5"}>
      {!compact && <p className="mb-3 text-xs font-bold tracking-widest text-amber-200 uppercase">Récompenses</p>}
      <div className="flex flex-wrap items-center gap-2">
        <span className="chip border-amber-400/40 bg-amber-500/15 py-1.5 text-sm text-amber-200">
          <Sparkles size={15} /> +{reward.xpGained} XP
        </span>
        {reward.coinsGained > 0 && (
          <span className="chip border-cyan-400/40 bg-cyan-500/15 py-1.5 text-sm text-cyan-200">
            <Gem size={15} /> +{reward.coinsGained} gemmes
          </span>
        )}
        {reward.levelUp && (
          <span className="chip border-fuchsia-400/40 bg-fuchsia-500/15 py-1.5 text-sm text-fuchsia-200">
            <TrendingUp size={15} /> Niveau {reward.user.level} · {reward.user.levelTitle}
          </span>
        )}
      </div>
      {reward.newBadges.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {reward.newBadges.map((b, i) => (
            <motion.span
              key={b.id}
              initial={{ scale: 0, rotate: -12 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: 0.3 + i * 0.15, type: "spring" }}
              className="fx-pop flex items-center gap-2 rounded-2xl border border-fuchsia-400/30 bg-fuchsia-500/10 px-3 py-1.5 text-sm"
              title={b.description}
            >
              <span className="text-xl">{b.emoji}</span>
              <span className="font-semibold">Badge « {b.name} »</span>
            </motion.span>
          ))}
        </div>
      )}
    </motion.div>
  );
}
