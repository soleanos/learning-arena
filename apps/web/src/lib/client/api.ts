"use client";

import { appPath } from "@/lib/paths";

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function api<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(appPath(path), {
    ...rest,
    headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...rest.headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => null)) as { error?: string; detail?: string; title?: string } | null;
    throw new ApiError(data?.error ?? data?.detail ?? data?.title ?? `Erreur ${res.status}`, res.status);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Appel de l'API v1 (`/api/v1/...`). */
export function v1<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  return api<T>(`/api/v1${path}`, init);
}

/** Clé d'idempotence pour les opérations sensibles (achats). */
export function idempotencyKey(): string {
  return crypto.randomUUID();
}

/** Lit une réponse texte streamée et notifie le texte cumulé à chaque morceau reçu. */
export async function streamText(path: string, body: unknown, onText: (full: string) => void, signal?: AbortSignal): Promise<string> {
  const res = await fetch(appPath(path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) {
    const data = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new ApiError(data?.error ?? `Erreur ${res.status}`, res.status);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let full = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    full += decoder.decode(value, { stream: true });
    onText(full);
  }
  return full;
}
