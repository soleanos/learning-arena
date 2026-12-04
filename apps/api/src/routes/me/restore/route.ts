import { cookies } from "../../../http/request-context";
import { z } from "zod";
import { getConfig } from "../../../config";
import { setUserCookie } from "../../../server/context";
import { getStore } from "../../../store";
import { handler, HttpError, json, parseBody } from "../../../server/http";
import { toUserView } from "../../../server/learning";
import { rateLimit } from "../../../server/rate-limit";

/** Restaure une progression sur un autre navigateur grâce au code de récupération (identifiant secret). */
export const POST = handler(async (request: Request) => {
  if (getConfig().auth.mode === "sso") throw new HttpError(403, "La restauration est désactivée : l'identité provient de l'authentification d'entreprise.");
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  rateLimit(`restore:${ip}`, 5);
  const { code } = await parseBody(request, z.object({ code: z.string().trim().uuid() }));
  const user = await getStore().getUser(code.toLowerCase());
  if (!user) throw new HttpError(404, "Aucune progression ne correspond à ce code");
  setUserCookie(await cookies(), user.id, getConfig().cookieSecure);
  return json({ user: toUserView(user) });
});
