import { getConfig } from "../../config";
import { levelFromXp } from "@arena/domain/gamification";
import { getContext } from "../../server/context";
import { handler, HttpError, json } from "../../server/http";

export const GET = handler(async () => {
  if (!getConfig().features.leaderboard) throw new HttpError(403, "Classement désactivé (FEATURE_LEADERBOARD=false)");
  const ctx = await getContext();
  const rows = await ctx.store.leaderboard(20);
  return json({
    leaderboard: rows.map((r, i) => ({
      rank: i + 1,
      displayName: r.displayName,
      avatar: r.avatar,
      xp: r.xp,
      level: levelFromXp(r.xp).level,
      streak: r.streak,
      isMe: r.id === ctx.user.id,
    })),
  });
});
