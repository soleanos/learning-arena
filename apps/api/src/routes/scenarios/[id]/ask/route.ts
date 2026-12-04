import { guardUserText } from "../../../../ai/guardrails";
import { ScenarioAskRequestSchema } from "@arena/domain/practice-schemas";
import { getContext, isUuid } from "../../../../server/context";
import { handler, HttpError, json, parseBody } from "../../../../server/http";
import { askCharacter } from "../../../../server/practice";
import { rateLimit } from "../../../../server/rate-limit";

export const maxDuration = 60;

type Params = { params: Promise<{ id: string }> };

export const POST = handler(async (request: Request, { params }: Params) => {
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, "Mise en situation introuvable");
  const ctx = await getContext();
  rateLimit(`scenario-ask:${ctx.user.id}`, 20);
  const body = await parseBody(request, ScenarioAskRequestSchema);
  return json({ scenario: await askCharacter(ctx, id, { characterId: body.characterId, question: guardUserText(body.question, { moderate: true, maxLength: 600 }) }) });
});
