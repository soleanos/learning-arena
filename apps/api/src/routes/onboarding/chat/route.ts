import { getAi } from "../../../ai";
import { guardMessages } from "../../../ai/guardrails";
import { ChatRequestSchema } from "@arena/domain/schemas";
import { companionPersona } from "../../../economy/wallet";
import { getContext } from "../../../server/context";
import { handler, parseBody, textStream } from "../../../server/http";
import { rateLimit } from "../../../server/rate-limit";

export const maxDuration = 120;

export const POST = handler(async (request: Request) => {
  const ctx = await getContext();
  rateLimit(`chat:${ctx.user.id}`, 20);
  const { messages } = await parseBody(request, ChatRequestSchema);
  const persona = await companionPersona(ctx.store, ctx.user.id);
  return textStream(getAi(ctx.llmMode).onboardingStream(guardMessages(messages), request.signal, persona));
});
