export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function api<T>(_path: string, _init?: RequestInit & { json?: unknown }): Promise<T> {
  throw new ApiError("Mode hors-ligne : aucune API distante disponible.", 503);
}

export function v1<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  return api<T>(path, init);
}

export function idempotencyKey(): string {
  return crypto.randomUUID();
}

export async function streamText(): Promise<string> {
  throw new ApiError("Mode hors-ligne : l'assistant IA n'est pas disponible.", 503);
}
