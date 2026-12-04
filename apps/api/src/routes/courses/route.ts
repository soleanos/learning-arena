import { guardUserText } from "../../ai/guardrails";
import { CreateCourseRequestSchema } from "@arena/domain/schemas";
import { getContext } from "../../server/context";
import { isAdminUser } from "../../server/admin";
import { handler, HttpError, json, parseBody } from "../../server/http";
import { createCourse } from "../../server/learning";
import { rateLimit } from "../../server/rate-limit";

export const maxDuration = 300;

export const GET = handler(async () => {
  const ctx = await getContext();
  return json({ courses: await ctx.store.listCourses(ctx.user.id) });
});

export const POST = handler(async (request: Request) => {
  const ctx = await getContext();
  rateLimit(`course:${ctx.user.id}`, 5);
  const { brief, generateAll } = await parseBody(request, CreateCourseRequestSchema);
  if (generateAll && !(await isAdminUser(ctx))) throw new HttpError(403, "Génération complète réservée aux administrateurs");
  const safeBrief = {
    ...brief,
    topic: guardUserText(brief.topic, { moderate: true, maxLength: 200 }),
    goal: guardUserText(brief.goal, { moderate: true, maxLength: 400 }),
    interests: brief.interests ? guardUserText(brief.interests, { moderate: true, maxLength: 300 }) : null,
  };
  return json(await createCourse(ctx, safeBrief, { generateAll }), 201);
});
