import { getAi } from "../../../ai";
import { guardMessages } from "../../../ai/guardrails";
import { ChatRequestSchema } from "@arena/domain/schemas";
import { getContext } from "../../../server/context";
import { handler, json, parseBody } from "../../../server/http";
import { rateLimit } from "../../../server/rate-limit";

export const maxDuration = 120;

export const POST = handler(async (request: Request) => {
  const ctx = await getContext();
  rateLimit(`brief:${ctx.user.id}`, 10);
  const { messages } = await parseBody(request, ChatRequestSchema);
  const brief = await getAi(ctx.llmMode).extractBrief(guardMessages(messages));
  return json({ brief });
});
