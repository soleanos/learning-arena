import { getConfig } from "../../../config";
import { getContext, isUuid } from "../../../server/context";
import { handler, HttpError, json } from "../../../server/http";
import { getStepView, prefetchStep } from "../../../server/learning";

export const maxDuration = 300;

type Params = { params: Promise<{ id: string }> };

export const GET = handler(async (request: Request, { params }: Params) => {
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, "Étape introuvable");
  const ctx = await getContext();
  if (new URL(request.url).searchParams.get("prefetch") === "1") {
    if (getConfig().features.prefetch) await prefetchStep(ctx, id);
    return new Response(null, { status: 204 });
  }
  return json(await getStepView(ctx, id));
});
