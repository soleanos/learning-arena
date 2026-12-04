import { CompleteStepRequestSchema } from "@arena/domain/schemas";
import { getContext, isUuid } from "../../../../server/context";
import { handler, HttpError, json, parseBody } from "../../../../server/http";
import { completeStep } from "../../../../server/learning";

type Params = { params: Promise<{ id: string }> };

export const POST = handler(async (request: Request, { params }: Params) => {
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, "Étape introuvable");
  const ctx = await getContext();
  const body = await parseBody(request, CompleteStepRequestSchema);
  return json(await completeStep(ctx, id, body));
});
