import { getContext, isUuid } from "../../../../server/context";
import { handler, HttpError, json } from "../../../../server/http";
import { scenarioTip } from "../../../../server/practice";

type Params = { params: Promise<{ id: string }> };

export const POST = handler(async (_request: Request, { params }: Params) => {
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, "Mise en situation introuvable");
  const ctx = await getContext();
  return json({ scenario: await scenarioTip(ctx, id) });
});
