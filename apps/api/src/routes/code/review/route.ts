import { getAi } from "../../../ai";
import { CodeRequestSchema } from "@arena/domain/schemas";
import { getContext } from "../../../server/context";
import { handler, HttpError, json, parseBody } from "../../../server/http";
import { getCodeExercise } from "../../../server/learning";
import { rateLimit } from "../../../server/rate-limit";

export const maxDuration = 120;

export const POST = handler(async (request: Request) => {
  const ctx = await getContext();
  rateLimit(`review:${ctx.user.id}`, 12);
  const body = await parseBody(request, CodeRequestSchema);
  const { exercise, brief } = await getCodeExercise(ctx, body.stepId);
  const names = body.files.map((f) => f.name);
  if (new Set(names).size !== names.length) throw new HttpError(400, "Fichiers en double dans la soumission");
  const submitted = new Set(names);
  if (!exercise.files.every((f) => submitted.has(f.name))) throw new HttpError(400, "Fichier de l'exercice manquant dans la soumission");
  const review = await getAi(ctx.llmMode).reviewCode({ exercise, files: body.files, testResults: body.testResults, language: brief.language });
  return json({ review });
});
