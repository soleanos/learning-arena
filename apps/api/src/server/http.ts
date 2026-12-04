import { ZodError, type z } from "zod";

export class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function json<T>(data: T, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export async function parseBody<S extends z.ZodType>(request: Request, schema: S): Promise<z.output<S>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new HttpError(400, "Corps de requête JSON invalide");
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new HttpError(400, result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(" ; "));
  }
  return result.data;
}

const ERROR_STATUS: Record<string, number> = { LlmError: 502, BudgetError: 429, CapacityError: 503, GuardrailError: 400, LockTimeoutError: 503 };

/** Enveloppe commune : erreurs métier → statut HTTP, erreurs inattendues → 500 sans fuite de détails internes. */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (error) {
      if (error instanceof HttpError) return json({ error: error.message }, error.status);
      if (error instanceof ZodError) return json({ error: "Données invalides" }, 400);
      const status = error instanceof Error ? ERROR_STATUS[error.name] : undefined;
      if (status) {
        if (status >= 500) console.warn(`[arena] ${(error as Error).name} : ${(error as Error).message}`);
        return json({ error: status === 502 ? "Le service d'IA a rencontré un problème. Réessayez dans un instant." : (error as Error).message }, status);
      }
      console.error("[arena] erreur API", error);
      return json({ error: "Une erreur inattendue est survenue" }, 500);
    }
  };
}

/** Transforme un générateur de texte en réponse HTTP streamée. */
export function textStream(generator: AsyncGenerator<string>, onDone?: (full: string) => void | Promise<void>): Response {
  const encoder = new TextEncoder();
  let full = "";
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await generator.next();
        if (done) {
          controller.close();
          await onDone?.(full);
          return;
        }
        full += value;
        controller.enqueue(encoder.encode(value));
      } catch (error) {
        console.error("[arena] erreur de streaming", error);
        controller.enqueue(encoder.encode("\n\n⚠️ Oups, la connexion avec l'IA a été interrompue. Réessaie dans un instant."));
        controller.close();
      }
    },
    async cancel() {
      await generator.return(undefined);
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" },
  });
}
