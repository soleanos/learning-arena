import { guardUserText } from "../../ai/guardrails";
import { CreateReviewRequestSchema } from "@arena/domain/practice-schemas";
import { getContext } from "../../server/context";
import { handler, json, parseBody } from "../../server/http";
import { createReview, listReviews } from "../../server/practice";
import { rateLimit } from "../../server/rate-limit";

export const maxDuration = 300;

export const GET = handler(async () => {
  const ctx = await getContext();
  return json(await listReviews(ctx));
});

export const POST = handler(async (request: Request) => {
  const ctx = await getContext();
  rateLimit(`review-create:${ctx.user.id}`, 6);
  const body = await parseBody(request, CreateReviewRequestSchema);
  const topic = body.topic ? guardUserText(body.topic, { moderate: true, maxLength: 200 }) : null;
  return json({ id: await createReview(ctx, { ...body, topic }) }, 201);
});
