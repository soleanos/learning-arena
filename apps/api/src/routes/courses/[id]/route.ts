import { getContext, isUuid } from "../../../server/context";
import { handler, HttpError, json } from "../../../server/http";

type Params = { params: Promise<{ id: string }> };

export const GET = handler(async (_request: Request, { params }: Params) => {
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, "Parcours introuvable");
  const ctx = await getContext();
  const course = await ctx.store.getCourse(ctx.user.id, id);
  if (!course) throw new HttpError(404, "Parcours introuvable");
  return json({ course });
});

export const DELETE = handler(async (_request: Request, { params }: Params) => {
  const { id } = await params;
  if (!isUuid(id)) throw new HttpError(404, "Parcours introuvable");
  const ctx = await getContext();
  if (!(await ctx.store.deleteCourse(ctx.user.id, id))) throw new HttpError(404, "Parcours introuvable");
  return json({ ok: true });
});
