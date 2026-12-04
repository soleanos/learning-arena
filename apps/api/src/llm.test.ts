import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { extractJson, LlmClient } from "./ai/llm-client";
import { parseAssistantMessage } from "@arena/domain/chat-markers";
import { LessonContentSchema } from "@arena/domain/schemas";
import { runWithRequest } from "./http/request-context";
import { LiteLlmAiService } from "./ai/litellm-service";
import { getConfig } from "./config";

describe("parseAssistantMessage", () => {
  it("sépare le texte, les suggestions et le brief", () => {
    const text = `Super choix !\n[[CHIPS: Débutant | Avancé]]\n[[BRIEF]]{"topic":"Docker","level":"debutant","goal":"job","timePerDay":"20 min","isTechnical":true,"codeLanguage":"shell","language":"français","interests":null}[[/BRIEF]]`;
    const parsed = parseAssistantMessage(text);
    expect(parsed.visible).toBe("Super choix !");
    expect(parsed.chips).toEqual(["Débutant", "Avancé"]);
    expect(parsed.brief).toMatchObject({ topic: "Docker", isTechnical: true, codeLanguage: "shell" });
  });

  it("masque un marqueur en cours de streaming", () => {
    expect(parseAssistantMessage("Bonjour [[CHI").visible).toBe("Bonjour");
  });
});

describe("LlmClient", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("extrait le JSON d'une réponse bavarde", () => {
    expect(extractJson('Voici :\n```json\n{"a":1}\n```')).toBe('{"a":1}');
    expect(extractJson('blabla {"a":{"b":2}} fin')).toBe('{"a":{"b":2}}');
  });

  it.each([false, true])("conserve une lecon avec blocs de code Markdown (virgule manquante=%s)", async (missingComma) => {
    const lesson = {
      intro: "Decouvrons les objets JSON avec un exemple concret.",
      sections: ["hook", "example", "recap"].map((kind) => ({
        kind, emoji: "", title: "Un objet JSON",
        markdown: 'Exemple de configuration :\n```json\n{"enabled": true}\n```\nConservez les guillemets autour des cles.',
      })),
      quickChecks: [],
      keyTakeaways: ["Les cles sont des chaines.", "Les valeurs peuvent etre des booleens."],
      mnemonic: null,
    };
    const raw = JSON.stringify(lesson);
    const content = missingComma ? raw.replace('},{"kind"', '}{"kind"') : raw;
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content } }] })),
    ));
    expect(extractJson(raw)).toBe(raw);
    expect(extractJson(`\`\`\`json\n${raw}\n\`\`\``)).toBe(raw);
    const client = new LlmClient({ baseUrl: "http://litellm", apiKey: "", timeoutMs: 1000, jsonMode: true });
    expect(await client.completeJson(LessonContentSchema, [{ role: "user", content: "Une lecon" }], { model: "m" })).toEqual(lesson);
  });

  it("repare une virgule manquante dans un tableau sans changer les valeurs", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: '{"options":["alpha" "beta"],"answer":1}' }, finish_reason: "stop" }] })),
    );
    vi.stubGlobal("fetch", fetchMock);
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    const client = new LlmClient({ baseUrl: "http://litellm", apiKey: "", timeoutMs: 1000, jsonMode: true });
    const schema = z.object({ options: z.array(z.string()).length(2), answer: z.number() });
    expect(await client.completeJson(schema, [{ role: "user", content: "Un quiz" }], { model: "m" })).toEqual({ options: ["alpha", "beta"], answer: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(warning).toHaveBeenCalledTimes(1);
  });

  it("rejette un contenu non conforme meme apres reparation de sa syntaxe", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: '{"values":[1 2],"answer":"invalide"}' } }] })),
    ));
    const client = new LlmClient({ baseUrl: "http://litellm", apiKey: "", timeoutMs: 1000, jsonMode: true });
    await expect(client.completeJson(
      z.object({ values: z.array(z.number()), answer: z.number() }),
      [{ role: "user", content: "x" }], { model: "m", retries: 0 },
    )).rejects.toThrow("answer");
  });

  it("ne repare pas un objet incomplet meme sans indicateur de troncature", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: '{"values":[{"answer":1}' } }] })),
    ));
    const client = new LlmClient({ baseUrl: "http://litellm", apiKey: "", timeoutMs: 1000, jsonMode: true });
    await expect(client.completeJson(
      z.object({ values: z.array(z.object({ answer: z.number() })) }),
      [{ role: "user", content: "x" }], { model: "m", retries: 0 },
    )).rejects.toThrow("incomplet");
  });

  it("regenere une reponse tronquee au lieu de la completer artificiellement", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: '{"values":[1,2' }, finish_reason: "length" }] })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: '{"values":[3,4]}' }, finish_reason: "stop" }] })));
    vi.stubGlobal("fetch", fetchMock);
    const client = new LlmClient({ baseUrl: "http://litellm", apiKey: "", timeoutMs: 1000, jsonMode: true });
    expect(await client.completeJson(z.object({ values: z.array(z.number()) }), [{ role: "user", content: "x" }], { model: "m" })).toEqual({ values: [3, 4] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body));
    expect(secondBody.messages.at(-1).content).toContain("Réduis la longueur");
    expect(secondBody.temperature).toBe(0);
  });

  it("signale explicitement la troncature lorsque les tentatives sont epuisees", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockImplementation(async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: '{"value":42}' }, finish_reason: "length" }] })),
    ));
    const client = new LlmClient({ baseUrl: "http://litellm", apiKey: "", timeoutMs: 1000, jsonMode: true });
    await expect(client.completeJson(z.object({ value: z.number() }), [{ role: "user", content: "x" }], { model: "m" }))
      .rejects.toThrow("tronquée");
  });

  it("corrige automatiquement un JSON non conforme puis renvoie la version valide", async () => {
    const invalid = JSON.stringify({ value: "x".repeat(13000) });
    const replies = [invalid, '{"value": 42}'];
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: replies.shift() } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const client = new LlmClient({ baseUrl: "http://litellm", apiKey: "k", timeoutMs: 1000, jsonMode: true });
    const result = await client.completeJson(z.object({ value: z.number() }), [{ role: "user", content: "x" }], { model: "m" });
    expect(result).toEqual({ value: 42 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse((fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1].body as string);
    expect(secondBody.messages.at(-1).content).toContain("value");
    expect(secondBody.messages.at(-2).content).toBe(invalid);
    expect(secondBody.temperature).toBe(0);
    expect(secondBody.response_format).toEqual({ type: "json_object" });
  });

  it("retente sans response_format si la passerelle le refuse", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("unsupported response_format", { status: 400 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const client = new LlmClient({ baseUrl: "http://litellm", apiKey: "", timeoutMs: 1000, jsonMode: true });
    expect(await client.completeJson(z.object({ ok: z.boolean() }), [{ role: "user", content: "x" }], { model: "m" })).toEqual({ ok: true });
    const retryBody = JSON.parse((fetchMock.mock.calls[1] as [string, RequestInit])[1].body as string);
    expect(retryBody.response_format).toBeUndefined();
  });

  it("lit un flux SSE", async () => {
    const sse = 'data: {"choices":[{"delta":{"content":"Bon"}}]}\n\ndata: {"choices":[{"delta":{"content":"jour"}}]}\n\ndata: [DONE]\n\n';
    vi.stubGlobal("fetch", vi.fn(async () => new Response(sse, { status: 200 })));
    const client = new LlmClient({ baseUrl: "http://litellm", apiKey: "", timeoutMs: 1000, jsonMode: true });
    let text = "";
    for await (const chunk of client.stream([{ role: "user", content: "x" }], { model: "m" })) text += chunk;
    expect(text).toBe("Bonjour");
  });

  it("journalise les tentatives et la limite de tokens sans exposer les donnees IA", async () => {
    const privateText = "private@example.com secret-content";
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({
        choices: [{ message: { content: `{"value":"${privateText}"}` }, finish_reason: "stop" }],
        usage: { prompt_tokens: 20, completion_tokens: 10 },
      })),
    ));
    const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const client = new LlmClient({ baseUrl: "http://litellm", apiKey: "private-api-key", timeoutMs: 1000, jsonMode: true, maxTokens: 16384 });
    await expect(runWithRequest(new Request("http://localhost/test"), () =>
      client.completeJson(z.object({ value: z.number() }), [{ role: "user", content: privateText }], { model: "m", maxTokens: 8000, retries: 0 }), logger,
    )).rejects.toThrow("value");
    expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({
      model: "m", requestedMaxTokens: 8000, finishReason: "stop", jsonMode: true,
      promptTokens: 20, completionTokens: 10, responseChars: expect.any(Number), durationMs: expect.any(Number),
    }), "arena.llm.response");
    expect(logger.warn).toHaveBeenCalledWith(expect.objectContaining({ attempt: 1, issueCount: 1, issueCodes: ["invalid_type"] }), "arena.llm.schema_invalid");
    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ attempts: 1, reason: "schema" }), "arena.llm.json_failed");
    const logs = JSON.stringify([logger.info.mock.calls, logger.warn.mock.calls, logger.error.mock.calls]);
    expect(logs).not.toContain(privateText);
    expect(logs).not.toContain("private-api-key");
  });

  it("journalise les erreurs de passerelle sans son corps de reponse", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(new Response("sensitive-gateway-error", { status: 502 })));
    const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
    const client = new LlmClient({ baseUrl: "http://litellm", apiKey: "", timeoutMs: 1000, jsonMode: true });
    await expect(runWithRequest(new Request("http://localhost/test"), () =>
      client.completeJson(z.object({ value: z.number() }), [{ role: "user", content: "x" }], { model: "m" }), logger,
    )).rejects.toThrow("502");
    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ status: 502, model: "m", attempt: 1 }), "arena.llm.request_failed");
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain("sensitive-gateway-error");
  });
});

describe("répartition gros / léger modèle", () => {
  afterEach(() => vi.unstubAllGlobals());

  const env = { LLM_MODE: "openai", LLM_OPENAI_BASE_URL: "http://localhost", LLM_MODEL: "big", LLM_MODEL_FAST: "small" };
  const usedModel = async (env: NodeJS.ProcessEnv, call: (ai: LiteLlmAiService) => Promise<unknown>) => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: "Bonjour" } }] })));
    vi.stubGlobal("fetch", fetchMock);
    await call(new LiteLlmAiService(getConfig(env)));
    return JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).model;
  };
  const tutorChat = async (ai: LiteLlmAiService) => {
    for await (const _ of ai.tutorStream({ messages: [{ role: "user", content: "?" }], context: "", language: "français" }));
  };

  it("envoie les tâches légères au petit modèle et le reste au gros", async () => {
    expect(await usedModel(env, tutorChat)).toBe("small");
    expect(await usedModel(env, (ai) => ai.generateScenario({ role: "dev", level: "debutant", theme: null }).catch(() => null))).toBe("big");
  });

  it("permet de déplacer une tâche via LLM_TASK_TIERS et ignore les entrées invalides", async () => {
    expect(await usedModel({ ...env, LLM_TASK_TIERS: "tutorChat=heavy, inconnu=light, coursePlan=xl" }, tutorChat)).toBe("big");
    expect(getConfig({ ...env, LLM_TASK_TIERS: "scenarioTurn=light" }).litellm.taskTiers).toMatchObject({ scenarioTurn: "light", coursePlan: "heavy" });
  });
});
