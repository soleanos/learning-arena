"use client";

import confetti from "canvas-confetti";

const COLORS = ["#a78bfa", "#f472b6", "#22d3ee", "#facc15", "#34d399"];
const GOLD = ["#fde68a", "#fbbf24", "#f59e0b", "#fff7d6"];

let fire: confetti.CreateTypes | null = null;

/** Canevas unique dont le rendu est délégué à un worker : le fil principal reste libre pendant l'animation. */
function launcher(): confetti.CreateTypes {
  if (fire) return fire;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:96";
  document.body.appendChild(canvas);
  fire = confetti.create(canvas, { resize: true, useWorker: true });
  return fire;
}

export function celebrate(intensity: "small" | "big" | "epic" = "small") {
  if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const shoot = launcher();
  if (intensity === "small") {
    void shoot({ particleCount: 70, spread: 70, origin: { y: 0.7 }, colors: COLORS });
    return;
  }
  if (intensity === "epic") {
    const stars = { shapes: ["star" as const], colors: GOLD, ticks: 160, gravity: 0.6, decay: 0.93, scalar: 1.3 };
    void shoot({ ...stars, particleCount: 50, spread: 360, startVelocity: 32, origin: { x: 0.5, y: 0.45 } });
    setTimeout(() => void shoot({ ...stars, particleCount: 30, spread: 360, startVelocity: 22, origin: { x: 0.5, y: 0.45 }, scalar: 0.8 }), 180);
  }
  // Deux salves latérales espacées plutôt qu'une émission à chaque frame.
  for (const [delay, count] of [[0, 40], [250, 30], [500, 20]] as const) {
    setTimeout(() => {
      void shoot({ particleCount: count, angle: 60, spread: 60, origin: { x: 0, y: 0.75 }, colors: COLORS });
      void shoot({ particleCount: count, angle: 120, spread: 60, origin: { x: 1, y: 0.75 }, colors: COLORS });
    }, delay);
  }
  void shoot({ particleCount: 120, spread: 100, startVelocity: 45, origin: { y: 0.6 }, colors: COLORS });
}
