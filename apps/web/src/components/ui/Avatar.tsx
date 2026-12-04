import clsx from "clsx";
import { ITEMS_BY_ID } from "@arena/domain/economy/catalog";

/** Avatar emoji avec cadre cosmétique éventuel (classes `frame-*` définies dans globals.css, dont les cadres animés). Accepte l'identifiant d'article ou son visuel. */
export function Avatar({ emoji, frame, size = 40, className, rounded = "rounded-2xl" }: { emoji: string; frame?: string | null; size?: number; className?: string; rounded?: string }) {
  const f = frame ? (ITEMS_BY_ID.get(frame)?.preview ?? frame.replace(/^frame-/, "")) : null;
  return (
    <span
      className={clsx("relative inline-grid shrink-0 place-items-center bg-gradient-to-br from-violet-500/30 to-fuchsia-500/30 leading-none", rounded, f && `frame-${f}`, className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.55) }}
    >
      {emoji}
    </span>
  );
}
