import { getAi } from "../../ai";
import { guardMessages } from "../../ai/guardrails";
import { getConfig } from "../../config";
import { TutorRequestSchema } from "@arena/domain/schemas";
import { companionPersona } from "../../economy/wallet";
import { getContext } from "../../server/context";
import { handler, HttpError, parseBody, textStream } from "../../server/http";
import { buildTutorContext, recordTutorQuestion } from "../../server/learning";
import { rateLimit } from "../../server/rate-limit";

export const maxDuration = 120;

export const POST = handler(async (request: Request) => {
  if (!getConfig().features.tutor) throw new HttpError(403, "Le tuteur est désactivé (FEATURE_TUTOR=false)");
  const ctx = await getContext();
  rateLimit(`tutor:${ctx.user.id}`, 20);
  const body = await parseBody(request, TutorRequestSchema);
  const messages = guardMessages(body.messages);
  const { context, language } = await buildTutorContext(ctx, body);
  const persona = await companionPersona(ctx.store, ctx.user.id);
  await recordTutorQuestion(ctx);
  return textStream(getAi(ctx.llmMode).tutorStream({ messages, context, language, persona }, request.signal));
});
