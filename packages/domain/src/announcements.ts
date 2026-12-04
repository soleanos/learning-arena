import { z } from "zod";

export const AnnouncementInputSchema = z.object({
  title: z.string().trim().min(1).max(100),
  message: z.string().trim().min(1).max(1000),
});

export interface Announcement {
  id: string;
  title: string;
  message: string;
  publishedAt: string;
}
