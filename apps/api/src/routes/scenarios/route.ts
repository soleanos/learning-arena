import { guardUserText } from "../../ai/guardrails";
import { CreateScenarioRequestSchema } from "@arena/domain/practice-schemas";
import { getContext } from "../../server/context";
import { handler, json, parseBody } from "../../server/http";
import { createScenario, listScenarios } from "../../server/practice";
import { rateLimit } from "../../server/rate-limit";

export const maxDuration = 300;

export const GET = handler(async () => {
  const ctx = await getContext();
  return json({ scenarios: await listScenarios(ctx) });
});

export const POST = handler(async (request: Request) => {
  const ctx = await getContext();
  rateLimit(`scenario-create:${ctx.user.id}`, 6);
  const body = await parseBody(request, CreateScenarioRequestSchema);
  const theme = body.theme ? guardUserText(body.theme, { moderate: true, maxLength: 200 }) : null;
  return json({ id: await createScenario(ctx, { ...body, theme }) }, 201);
});
