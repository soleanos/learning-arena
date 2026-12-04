import { getContext, isUuid } from "../../../server/context";
import { handler, HttpError, json } from "../../../server/http";
import { getReviewView } from "../../../server/practice";

type Params = { params: Promise<{ id: string }> };

export const GET = handler(async (_request: Request, { params }: Params) => {
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, "Revue introuvable");
  const ctx = await getContext();
  return json({ review: await getReviewView(ctx, id) });
});
