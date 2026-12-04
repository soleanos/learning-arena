"use client";

import { useEffect, useState } from "react";

function format(ms: number) {
  if (ms <= 0) return "terminé";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d} j ${h} h`;
  if (h > 0) return `${h} h ${String(m).padStart(2, "0")} min`;
  return `${m} min ${String(s % 60).padStart(2, "0")} s`;
}

/** Compte à rebours léger : rafraîchi chaque seconde sous l'heure, chaque minute au-delà. */
export function Countdown({ to, className }: { to: string; className?: string }) {
  const target = Date.parse(to);
  const [now, setNow] = useState(() => Date.now());
  const remaining = target - now;
  useEffect(() => {
    if (remaining <= 0) return;
    const id = setTimeout(() => setNow(Date.now()), remaining < 3_600_000 ? 1000 : 60_000);
    return () => clearTimeout(id);
  }, [now, remaining]);
  return (
    <time dateTime={to} className={className} suppressHydrationWarning>
      {format(remaining)}
    </time>
  );
}
