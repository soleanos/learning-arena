"use client";

type Sfx = "correct" | "wrong" | "click" | "flip" | "levelup" | "win" | "tick";

let ctx: AudioContext | null = null;

export function isMuted(): boolean {
  if (typeof window === "undefined") return true;
  return localStorage.getItem("arena_muted") === "1";
}

export function setMuted(muted: boolean) {
  localStorage.setItem("arena_muted", muted ? "1" : "0");
}

function tone(freq: number, start: number, duration: number, type: OscillatorType = "sine", gain = 0.08) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0, ctx.currentTime + start);
  g.gain.linearRampToValueAtTime(gain, ctx.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + duration);
  osc.connect(g).connect(ctx.destination);
  osc.start(ctx.currentTime + start);
  osc.stop(ctx.currentTime + start + duration + 0.05);
}

/** Petits effets sonores synthétisés (aucun fichier audio à charger). */
export function play(sfx: Sfx) {
  if (typeof window === "undefined" || isMuted()) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    switch (sfx) {
      case "correct":
        tone(660, 0, 0.12, "triangle");
        tone(990, 0.08, 0.2, "triangle");
        break;
      case "wrong":
        tone(220, 0, 0.18, "sawtooth", 0.04);
        tone(165, 0.1, 0.25, "sawtooth", 0.04);
        break;
      case "click":
        tone(880, 0, 0.05, "square", 0.02);
        break;
      case "flip":
        tone(520, 0, 0.08, "sine", 0.05);
        break;
      case "tick":
        tone(1200, 0, 0.03, "square", 0.015);
        break;
      case "levelup":
        [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.25, "triangle"));
        break;
      case "win":
        [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.07, 0.3, "triangle", 0.07));
        break;
    }
  } catch {
    // Audio indisponible : silence.
  }
}
