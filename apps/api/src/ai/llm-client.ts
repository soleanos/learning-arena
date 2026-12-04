import type { z } from "zod";
import { jsonrepair } from "jsonrepair";
import { logEvent } from "../http/request-context";

export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LlmOptions {
  model: string;
  temperature?: number;
  maxTokens?: number;
  json?: boolean;
  reasoningEffort?: string | null;
  signal?: AbortSignal;
  /** Tâche métier à l'origine de l'appel, reportée dans les logs pour le suivi des coûts. */
  task?: string;
}

export interface LlmClientConfig {
  baseUrl: string;
  apiKey: string;
  timeoutMs: number;
  jsonMode: boolean;
  /** Plafond global de tokens de sortie (LLM_MAX_TOKENS). */
  maxTokens?: number | null;
  onUsage?: (usage: { promptTokens: number; completionTokens: number; model: string }) => void;
}

type Usage = { prompt_tokens?: number; completion_tokens?: number };

const estimateTokens = (text: string) => Math.ceil(text.length / 4);

export class LlmError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "LlmError";
  }
}

class LlmTruncatedError extends LlmError {}

/** Client minimal compatible OpenAI pour la passerelle LiteLLM (/chat/completions). */
export class LlmClient {
  private jsonModeSupported: boolean;

  constructor(private readonly cfg: LlmClientConfig) {
    this.jsonModeSupported = cfg.jsonMode;
  }

  private maxTokens(opts: LlmOptions): { max_tokens?: number } {
    const cap = this.cfg.maxTokens ?? null;
    const value = opts.maxTokens && cap ? Math.min(opts.maxTokens, cap) : (opts.maxTokens ?? cap);
    return value ? { max_tokens: value } : {};
  }

  private async post(body: Record<string, unknown>, signal?: AbortSignal): Promise<Response> {
    const timeout = AbortSignal.timeout(this.cfg.timeoutMs);
    const res = await fetch(`${this.cfg.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(this.cfg.apiKey ? { Authorization: `Bearer ${this.cfg.apiKey}` } : {}),
      },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    }).catch((err: unknown) => {
      throw new LlmError(`Service d'IA injoignable : ${(err as Error).message}`);
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new LlmError(`Le service d'IA a répondu ${res.status} : ${text.slice(0, 500)}`, res.status);
    }
    return res;
  }

  private report(model: string, messages: LlmMessage[], output: string, usage?: Usage) {
    this.cfg.onUsage?.({
      model,
      promptTokens: usage?.prompt_tokens ?? estimateTokens(messages.map((m) => m.content).join("\n")),
      completionTokens: usage?.completion_tokens ?? estimateTokens(output),
    });
  }

  async complete(messages: LlmMessage[], opts: LlmOptions): Promise<string> {
    const startedAt = performance.now();
    const body: Record<string, unknown> = {
      model: opts.model,
      messages,
      temperature: opts.temperature ?? 0.7,
      ...(opts.reasoningEffort ? { reasoning_effort: opts.reasoningEffort } : {}),
      ...this.maxTokens(opts),
    };
    if (opts.json && this.jsonModeSupported) body.response_format = { type: "json_object" };
    let res: Response;
    try {
      res = await this.post(body, opts.signal);
    } catch (error) {
      // Certains modèles derrière LiteLLM refusent response_format : on retente sans.
      if (error instanceof LlmError && error.status === 400 && body.response_format) {
        logEvent("warn", "arena.llm.json_mode_disabled", { model: opts.model, status: error.status });
        this.jsonModeSupported = false;
        delete body.response_format;
        res = await this.post(body, opts.signal);
      } else {
        throw error;
      }
    }
    const json = (await res.json()) as { choices?: { message?: { content?: string }; finish_reason?: string }[]; usage?: Usage };
    const choice = json.choices?.[0];
    const content = choice?.message?.content;
    if (opts.json) logEvent("info", "arena.llm.response", {
      model: opts.model, task: opts.task ?? null, durationMs: Math.round(performance.now() - startedAt),
      requestedMaxTokens: body.max_tokens ?? null, jsonMode: !!body.response_format,
      finishReason: choice?.finish_reason ?? null, responseChars: typeof content === "string" ? content.length : 0,
      promptTokens: json.usage?.prompt_tokens ?? null, completionTokens: json.usage?.completion_tokens ?? null,
    });
    if (typeof content !== "string" || !content.trim()) throw new LlmError("Réponse vide de la passerelle LLM");
    this.report(opts.model, messages, content, json.usage);
    if (opts.json && choice?.finish_reason === "length") {
      throw new LlmTruncatedError("Réponse JSON tronquée par la limite de tokens de sortie");
    }
    return content;
  }

  async *stream(messages: LlmMessage[], opts: LlmOptions): AsyncGenerator<string> {
    const res = await this.post(
      {
        model: opts.model,
        messages,
        temperature: opts.temperature ?? 0.7,
        stream: true,
        stream_options: { include_usage: true },
        ...(opts.reasoningEffort ? { reasoning_effort: opts.reasoningEffort } : {}),
        ...this.maxTokens(opts),
      },
      opts.signal,
    );
    if (!res.body) throw new LlmError("Flux vide de la passerelle LLM");
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let output = "";
    let usage: Usage | undefined;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const raw of lines) {
          const line = raw.trim();
          if (!line.startsWith("data:")) continue;
          const data = line.slice(5).trim();
          if (data === "[DONE]") return;
          try {
            const chunk = JSON.parse(data) as { choices?: { delta?: { content?: string } }[]; usage?: Usage };
            if (chunk.usage) usage = chunk.usage;
            const delta = chunk.choices?.[0]?.delta?.content;
            if (delta) {
              output += delta;
              yield delta;
            }
          } catch {
            // ligne SSE partielle ou keep-alive : ignorée
          }
        }
      }
    } finally {
      this.report(opts.model, messages, output, usage);
    }
  }

  /** Appel JSON validé par un schéma Zod, avec boucle d'auto-correction. */
  async completeJson<S extends z.ZodType>(schema: S, messages: LlmMessage[], opts: LlmOptions & { retries?: number }): Promise<z.output<S>> {
    const startedAt = performance.now();
    const history = [...messages];
    const retries = opts.retries ?? 2;
    let lastError = "";
    let failureReason = "";
    for (let attempt = 0; attempt <= retries; attempt++) {
      const metadata = { model: opts.model, task: opts.task ?? null, attempt: attempt + 1, attempts: retries + 1 };
      let raw: string;
      try {
        raw = await this.complete(history, { ...opts, json: true, temperature: attempt > 0 ? 0 : opts.temperature });
      } catch (error) {
        if (!(error instanceof LlmTruncatedError)) {
          logEvent("error", "arena.llm.request_failed", {
            ...metadata, errorType: error instanceof Error ? error.name : "UnknownError",
            status: error instanceof LlmError ? error.status ?? null : null,
          });
          throw error;
        }
        failureReason = "truncated";
        logEvent("warn", "arena.llm.json_truncated", metadata);
        lastError = error.message;
        history.push({ role: "user", content: `${lastError}. Réduis la longueur des textes et renvoie un objet JSON complet, sans supprimer les champs ni les éléments requis.` });
        continue;
      }
      let parsed: unknown;
      let repaired = false;
      try {
        const candidate = extractJson(raw);
        try {
          parsed = JSON.parse(candidate);
        } catch {
          parsed = JSON.parse(jsonrepair(candidate));
          repaired = true;
        }
      } catch (error) {
        failureReason = "syntax";
        const position = error instanceof Error ? /position (\d+)/.exec(error.message)?.[1] : undefined;
        logEvent("warn", "arena.llm.json_invalid", {
          ...metadata, responseChars: raw.length, position: position ? Number(position) : null,
          errorType: error instanceof Error ? error.name : "UnknownError",
        });
        lastError = `JSON invalide : ${(error as Error).message}`;
        history.push({ role: "assistant", content: raw }, { role: "user", content: `${lastError}. Renvoie UNIQUEMENT l'objet JSON complet et valide, sans texte autour.` });
        continue;
      }
      const result = schema.safeParse(parsed);
      if (result.success) {
        if (repaired) logEvent("warn", "arena.llm.json_repaired", { ...metadata, responseChars: raw.length });
        return result.data;
      }
      failureReason = "schema";
      logEvent("warn", "arena.llm.schema_invalid", {
        ...metadata, responseChars: raw.length, issueCount: result.error.issues.length,
        issueCodes: [...new Set(result.error.issues.map((issue) => issue.code))],
      });
      lastError = result.error.issues
        .slice(0, 12)
        .map((i) => `- ${i.path.join(".") || "(racine)"} : ${i.message}`)
        .join("\n");
      history.push(
        { role: "assistant", content: raw },
        { role: "user", content: `Le JSON ne respecte pas le format attendu :\n${lastError}\nCorrige ces points et renvoie UNIQUEMENT l'objet JSON complet corrigé.` },
      );
    }
    logEvent("error", "arena.llm.json_failed", {
      model: opts.model, task: opts.task ?? null, attempts: retries + 1, reason: failureReason, durationMs: Math.round(performance.now() - startedAt),
    });
    throw new LlmError(`Impossible d'obtenir un JSON valide après ${retries + 1} tentatives :\n${lastError}`);
  }
}

/** Extrait l'objet JSON d'une réponse (blocs ```json, texte parasite). */
export function extractJson(raw: string): string {
  const candidate = raw.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, "$1");
  const start = candidate.indexOf("{");
  if (start === -1) return candidate.trim();
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < candidate.length; i++) {
    const char = candidate[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
    } else if (char === '"') {
      inString = true;
    } else if (char === "{") {
      depth++;
    } else if (char === "}" && --depth === 0) {
      return candidate.slice(start, i + 1);
    }
  }
  throw new LlmError("Objet JSON incomplet : la réponse ne contient pas sa fermeture");
}
