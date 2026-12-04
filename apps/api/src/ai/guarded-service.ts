import { AsyncLocalStorage } from "node:async_hooks";
import { getConfig } from "../config";
import type { ChatMessage } from "@arena/domain/schemas";
import { currentUserId } from "../server/request-scope";
import { getStore } from "../store";
import { LlmError } from "./llm-client";
import type { AiService, CodeReviewInput } from "./service";

export class BudgetError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BudgetError";
  }
}

export class CapacityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CapacityError";
  }
}

interface GuardState {
  active: number;
  waiters: (() => void)[];
  failures: number;
  openUntil: number;
}

const globalForGuard = globalThis as unknown as { __arenaGuard?: GuardState };
const state = (globalForGuard.__arenaGuard ??= { active: 0, waiters: [], failures: 0, openUntil: 0 });
const purposeScope = new AsyncLocalStorage<string>();

interface UsageDoc {
  requests: number;
  tokens: number;
  byPurpose?: Record<string, number>;
}

const today = () => new Date().toISOString().slice(0, 10);

export async function usageToday(userId: string | null) {
  const store = getStore();
  const [user, global] = await Promise.all([
    userId ? store.docGet<UsageDoc>("llm_usage", `u:${userId}:${today()}`) : Promise.resolve(null),
    store.docGet<UsageDoc>("llm_usage", `g:${today()}`),
  ]);
  return { user: user?.data ?? { requests: 0, tokens: 0 }, global: global?.data ?? { requests: 0, tokens: 0, byPurpose: {} } };
}

/** Comptabilise la consommation réelle remontée par la passerelle (ou estimée). */
export async function recordUsage(tokens: number) {
  const userId = currentUserId();
  const purpose = purposeScope.getStore() ?? "autre";
  const day = today();
  try {
    await getStore().atomic(async (tx) => {
      const g = await tx.get<UsageDoc>("llm_usage", `g:${day}`);
      const gData = g?.data ?? { requests: 0, tokens: 0, byPurpose: {} };
      await tx.put("llm_usage", `g:${day}`, {
        requests: gData.requests + 1,
        tokens: gData.tokens + tokens,
        byPurpose: { ...gData.byPurpose, [purpose]: (gData.byPurpose?.[purpose] ?? 0) + tokens },
      });
      if (userId) {
        const u = await tx.get<UsageDoc>("llm_usage", `u:${userId}:${day}`);
        await tx.put("llm_usage", `u:${userId}:${day}`, { requests: (u?.data.requests ?? 0) + 1, tokens: (u?.data.tokens ?? 0) + tokens }, userId);
      }
    });
  } catch (error) {
    console.warn("[arena] comptabilisation IA impossible", error);
  }
}

async function checkBudget() {
  const cfg = getConfig().guard;
  const userId = currentUserId();
  const usage = await usageToday(userId);
  if (usage.global.tokens >= cfg.globalDailyTokens) throw new BudgetError("Le budget IA quotidien de la plateforme est atteint. Les fonctions IA reviennent demain ; les jeux et contenus déjà générés restent disponibles.");
  if (userId && (usage.user.tokens >= cfg.userDailyTokens || usage.user.requests >= cfg.userDailyRequests)) {
    throw new BudgetError("Votre quota IA quotidien est atteint. Il se renouvelle demain ; en attendant, profitez des jeux et des contenus déjà générés.");
  }
}

async function acquireSlot() {
  const max = getConfig().guard.maxConcurrency;
  if (state.active < max) {
    state.active++;
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      state.waiters = state.waiters.filter((w) => w !== grant);
      reject(new CapacityError("Le service IA est très sollicité. Réessayez dans quelques instants."));
    }, 20_000);
    const grant = () => {
      clearTimeout(timer);
      state.active++;
      resolve();
    };
    state.waiters.push(grant);
  });
}

function releaseSlot() {
  state.active = Math.max(0, state.active - 1);
  state.waiters.shift()?.();
}

function circuitOpen() {
  return Date.now() < state.openUntil;
}

function onFailure(error: unknown) {
  if (!(error instanceof LlmError)) return;
  state.failures++;
  if (state.failures >= getConfig().guard.circuitThreshold) {
    state.openUntil = Date.now() + getConfig().guard.circuitCooldownMs;
    state.failures = 0;
    console.error(`[arena] disjoncteur IA ouvert pour ${getConfig().guard.circuitCooldownMs / 1000} s après des échecs répétés`);
  }
}

export function guardStatus() {
  return { activeCalls: state.active, queued: state.waiters.length, circuitOpen: circuitOpen(), openUntil: circuitOpen() ? new Date(state.openUntil).toISOString() : null };
}

/**
 * Enveloppe le service IA réel : budgets par utilisateur et global, limite de concurrence,
 * disjoncteur, et repli automatique sur les contenus de démonstration si la passerelle est indisponible.
 */
export class GuardedAiService implements AiService {
  readonly mode = "litellm" as const;

  constructor(
    private readonly real: AiService,
    private readonly fallback: AiService,
  ) {}

  private async run<T>(purpose: string, call: (ai: AiService) => Promise<T>): Promise<T> {
    const { fallbackToMock } = getConfig().guard;
    if (circuitOpen()) {
      if (fallbackToMock) return call(this.fallback);
      throw new CapacityError("Le service IA est momentanément indisponible. Réessayez dans une minute.");
    }
    await checkBudget();
    await acquireSlot();
    try {
      const result = await purposeScope.run(purpose, () => call(this.real));
      state.failures = 0;
      return result;
    } catch (error) {
      onFailure(error);
      if (fallbackToMock && (error instanceof LlmError || error instanceof CapacityError)) {
        console.warn(`[arena] repli sur le mode démo pour « ${purpose} » : ${(error as Error).message}`);
        return call(this.fallback);
      }
      throw error;
    } finally {
      releaseSlot();
    }
  }

  private async *runStream(purpose: string, call: (ai: AiService) => AsyncGenerator<string>): AsyncGenerator<string> {
    const { fallbackToMock } = getConfig().guard;
    if (circuitOpen()) {
      if (!fallbackToMock) throw new CapacityError("Le service IA est momentanément indisponible. Réessayez dans une minute.");
      yield* call(this.fallback);
      return;
    }
    await checkBudget();
    await acquireSlot();
    let started = false;
    try {
      const iterator = purposeScope.run(purpose, () => call(this.real));
      for await (const chunk of iterator) {
        started = true;
        yield chunk;
      }
      state.failures = 0;
    } catch (error) {
      onFailure(error);
      if (!started && fallbackToMock && error instanceof LlmError) {
        yield* call(this.fallback);
        return;
      }
      throw error;
    } finally {
      releaseSlot();
    }
  }

  onboardingStream(messages: ChatMessage[], signal?: AbortSignal, persona?: string) {
    return this.runStream("accueil", (ai) => ai.onboardingStream(messages, signal, persona));
  }
  extractBrief(messages: ChatMessage[]) {
    return this.run("accueil", (ai) => ai.extractBrief(messages));
  }
  planCourse(brief: Parameters<AiService["planCourse"]>[0]) {
    return this.run("plan", (ai) => ai.planCourse(brief));
  }
  generateStep(ctx: Parameters<AiService["generateStep"]>[0]) {
    return this.run(`etape:${ctx.step.type}`, (ai) => ai.generateStep(ctx));
  }
  reviewCode(input: CodeReviewInput) {
    return this.run("revue-code", (ai) => ai.reviewCode(input));
  }
  simulateRun(input: Parameters<AiService["simulateRun"]>[0]) {
    return this.run("execution", (ai) => ai.simulateRun(input));
  }
  tutorStream(input: Parameters<AiService["tutorStream"]>[0], signal?: AbortSignal) {
    return this.runStream("tuteur", (ai) => ai.tutorStream(input, signal));
  }
  generateReview(input: Parameters<AiService["generateReview"]>[0]) {
    return this.run("dojo-mr", (ai) => ai.generateReview(input));
  }
  gradeReview(input: Parameters<AiService["gradeReview"]>[0]) {
    return this.run("dojo-correction", (ai) => ai.gradeReview(input));
  }
  generateScenario(input: Parameters<AiService["generateScenario"]>[0]) {
    return this.run("situation", (ai) => ai.generateScenario(input));
  }
  playScenarioTurn(input: Parameters<AiService["playScenarioTurn"]>[0]) {
    return this.run("situation-tour", (ai) => ai.playScenarioTurn(input));
  }
  askCharacter(input: Parameters<AiService["askCharacter"]>[0]) {
    return this.run("situation-question", (ai) => ai.askCharacter(input));
  }
  generateQuestions(input: Parameters<AiService["generateQuestions"]>[0]) {
    return this.run("arene-questions", (ai) => ai.generateQuestions(input));
  }
}
