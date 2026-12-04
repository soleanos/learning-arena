import type { RequestContext } from "./context";
import { HttpError } from "./http";

export async function resetDemoProgress(ctx: RequestContext) {
  if (ctx.llmMode !== "mock") throw new HttpError(403, "La remise à zéro est réservée au mode démo.");
  await ctx.store.resetProgress(ctx.user.id);
  console.info("[arena] progression personnelle réinitialisée en mode démo");
}
