import { getAi } from "../../../ai";
import { CodeRequestSchema } from "@arena/domain/schemas";
import { getContext } from "../../../server/context";
import { handler, json, parseBody } from "../../../server/http";
import { getCodeExercise } from "../../../server/learning";
import { rateLimit } from "../../../server/rate-limit";

export const maxDuration = 120;

/** Exécution simulée par l'IA pour les langages non exécutables dans le navigateur. */
export const POST = handler(async (request: Request) => {
  const ctx = await getContext();
  rateLimit(`run:${ctx.user.id}`, 20);
  const body = await parseBody(request, CodeRequestSchema);
  const { exercise } = await getCodeExercise(ctx, body.stepId);
  const result = await getAi(ctx.llmMode).simulateRun({ language: exercise.language, files: body.files, mission: exercise.mission });
  return json({ result });
});
