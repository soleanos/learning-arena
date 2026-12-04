import { AsyncLocalStorage } from "node:async_hooks";

interface RequestScope {
  userId: string;
}

const globalForScope = globalThis as unknown as { __arenaScope?: AsyncLocalStorage<RequestScope> };
const storage = (globalForScope.__arenaScope ??= new AsyncLocalStorage<RequestScope>());

/** Attache l'utilisateur courant au reste du traitement asynchrone de la requête (budgets IA, traces). */
export function enterRequestScope(scope: RequestScope) {
  storage.enterWith(scope);
}

export function currentUserId(): string | null {
  return storage.getStore()?.userId ?? null;
}
