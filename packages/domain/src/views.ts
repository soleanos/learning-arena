import type { CourseColor, Level } from "./schemas";

/*
 * Vues échangées entre l'API et le front (contrat de réponse JSON).
 * Elles vivent ici pour que le front ne dépende jamais du code serveur.
 */

export type PublicationStatus = "private" | "pending" | "public" | "rejected" | "withdrawn";

export interface PublicCourseView {
  id: string;
  topic: string;
  title: string;
  tagline: string;
  description: string;
  emoji: string;
  color: CourseColor;
  level: Level;
  skills: string[];
  estimatedMinutes: number;
  moduleCount: number;
  stepCount: number;
  author: { name: string; avatar: string };
  publishedAt: string | null;
  uses: number;
  modules: { title: string; emoji: string; steps: number }[];
}

export interface SimilarCourse {
  kind: "public" | "mine";
  id: string;
  title: string;
  topic: string;
  emoji: string;
  level: Level;
  score: number;
  author: string | null;
  uses: number;
  stepCount: number;
}

export interface AdminCourseRow {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerAvatar: string;
  title: string;
  topic: string;
  emoji: string;
  level: Level;
  createdAt: string;
  status: PublicationStatus;
  message: string | null;
  note: string | null;
  requestedAt: string | null;
  reviewedAt: string | null;
  uses: number;
  adopted: boolean;
}

export type RewardSource = "season" | "throne-daily" | "throne-season" | "advent";

export interface RewardNotice {
  source: RewardSource;
  title: string;
  detail: string;
  gems: number;
  items: { id: string; name: string; preview: string; qty: number }[];
  at: string;
}

export interface AdventDayView {
  day: number;
  emoji: string;
  label: string;
  state: "claimed" | "today" | "missed" | "locked";
  /** Contenu révélé seulement une fois la case ouverte ou passée, pour garder la surprise. */
  items: { id: string; name: string; preview: string; qty: number }[];
  gems: number;
}

export interface AdventView {
  id: "advent";
  name: string;
  description: string;
  year: number;
  open: boolean;
  today: number | null;
  claimedCount: number;
  days: AdventDayView[];
  window: string;
}
