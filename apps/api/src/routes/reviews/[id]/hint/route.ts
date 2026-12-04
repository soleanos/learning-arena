import { HintRequestSchema } from "@arena/domain/practice-schemas";
import { getContext, isUuid } from "../../../../server/context";
import { handler, HttpError, json, parseBody } from "../../../../server/http";
import { reviewHint } from "../../../../server/practice";

type Params = { params: Promise<{ id: string }> };

export const POST = handler(async (request: Request, { params }: Params) => {
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, "Revue introuvable");
  const ctx = await getContext();
  const { comments } = await parseBody(request, HintRequestSchema);
  return json(await reviewHint(ctx, id, comments));
});
