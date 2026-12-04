import type { PublicQuestion } from "./questions";

export const MILLION_LADDER = [100, 200, 300, 500, 1_000, 2_000, 4_000, 8_000, 16_000, 32_000, 64_000, 125_000, 250_000, 500_000, 1_000_000] as const;
export const MILLION_JOKERS = ["fifty", "audience", "expert"] as const;
export type MillionJoker = (typeof MILLION_JOKERS)[number];
export type MillionStatus = "preparing" | "playing" | "lost" | "stopped" | "won" | "error";
export type MillionView = {
  id: string;
  status: MillionStatus;
  mode: "ia" | "demo";
  total: number;
  index: number;
  correctCount: number;
  gain: number;
  guaranteed: number;
  question: PublicQuestion | null;
  removed: number[];
  jokers: Record<MillionJoker, boolean>;
  audience: { label: string; percentages: number[] } | null;
  expert: { label: string; choice: number } | null;
  last: { index: number; choice: number; correct: boolean; answer: number; explanation: string; question: string; options: string[] } | null;
  error: string | null;
};
