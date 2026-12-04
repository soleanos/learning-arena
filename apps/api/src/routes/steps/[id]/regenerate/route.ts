import { getContext, isUuid } from "../../../../server/context";
import { handler, HttpError, json } from "../../../../server/http";
import { getStepView } from "../../../../server/learning";
import { rateLimit } from "../../../../server/rate-limit";

export const maxDuration = 300;

type Params = { params: Promise<{ id: string }> };

export const POST = handler(async (_request: Request, { params }: Params) => {
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, "Étape introuvable");
  const ctx = await getContext();
  rateLimit(`regen:${ctx.user.id}`, 6);
  return json(await getStepView(ctx, id, { regenerate: true }));
});
