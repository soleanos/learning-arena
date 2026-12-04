import { guardUserText } from "../../../../ai/guardrails";
import { SubmitReviewRequestSchema } from "@arena/domain/practice-schemas";
import { getContext, isUuid } from "../../../../server/context";
import { handler, HttpError, json, parseBody } from "../../../../server/http";
import { submitReview } from "../../../../server/practice";
import { rateLimit } from "../../../../server/rate-limit";

export const maxDuration = 180;

type Params = { params: Promise<{ id: string }> };

export const POST = handler(async (request: Request, { params }: Params) => {
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, "Revue introuvable");
  const ctx = await getContext();
  rateLimit(`review-submit:${ctx.user.id}`, 10);
  const body = await parseBody(request, SubmitReviewRequestSchema);
  const comments = body.comments.map((c) => ({ ...c, text: guardUserText(c.text, { maxLength: 2000 }) }));
  return json(await submitReview(ctx, id, { ...body, summary: guardUserText(body.summary, { maxLength: 2000 }), comments }));
});
