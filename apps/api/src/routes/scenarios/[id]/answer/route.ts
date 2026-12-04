import { guardUserText } from "../../../../ai/guardrails";
import { ScenarioAnswerRequestSchema } from "@arena/domain/practice-schemas";
import { getContext, isUuid } from "../../../../server/context";
import { handler, HttpError, json, parseBody } from "../../../../server/http";
import { answerScenario } from "../../../../server/practice";
import { rateLimit } from "../../../../server/rate-limit";

export const maxDuration = 180;

type Params = { params: Promise<{ id: string }> };

export const POST = handler(async (request: Request, { params }: Params) => {
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, "Mise en situation introuvable");
  const ctx = await getContext();
  rateLimit(`scenario-answer:${ctx.user.id}`, 15);
  const body = await parseBody(request, ScenarioAnswerRequestSchema);
  const text = body.text ? guardUserText(body.text, { moderate: true, maxLength: 2000 }) : null;
  return json(await answerScenario(ctx, id, { choiceId: body.choiceId, text }));
});
