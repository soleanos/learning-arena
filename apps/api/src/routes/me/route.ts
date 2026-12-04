import { UpdateMeRequestSchema } from "@arena/domain/schemas";
import { getContext } from "../../server/context";
import { handler, json, parseBody } from "../../server/http";
import { getMe, toUserView } from "../../server/learning";

export const GET = handler(async (request: Request) => {
  const ctx = await getContext();
  if (new URL(request.url).searchParams.get("lite") === "1") return json({ user: toUserView(ctx.user) });
  return json(await getMe(ctx));
});

export const PATCH = handler(async (request: Request) => {
  const ctx = await getContext();
  const patch = await parseBody(request, UpdateMeRequestSchema);
  const user = await ctx.store.updateUser(ctx.user.id, patch);
  return json({ user: toUserView(user) });
});
