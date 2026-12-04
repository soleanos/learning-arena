import { getConfig, type LlmMode } from "../config";
import { GuardedAiService, recordUsage } from "./guarded-service";
import { LiteLlmAiService } from "./litellm-service";
import { MockAiService } from "./mock-service";
import type { AiService } from "./service";

const globalForAi = globalThis as unknown as { __arenaAi?: Partial<Record<LlmMode, AiService>> };

export function getAi(mode: LlmMode): AiService {
  const cache = (globalForAi.__arenaAi ??= {});
  if (!cache[mode]) {
    const mock = new MockAiService();
    cache[mode] =
      mode === "litellm"
        ? new GuardedAiService(new LiteLlmAiService(getConfig(), (u) => void recordUsage(u.promptTokens + u.completionTokens)), mock)
        : mock;
  }
  return cache[mode];
}

export type { AiService } from "./service";
