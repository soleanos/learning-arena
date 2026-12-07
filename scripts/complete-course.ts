import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { nowIso } from "@arena/domain/clock";
import { EXPORT_FORMAT, parseCourseJsonText, validateCourseImport } from "@arena/domain/course-import";
import { contentSchemaFor, type CodeContent, type LessonContent, type QuizContent } from "@arena/domain/schemas";
import { LiteLlmAiService, normalizeCode } from "../apps/api/src/ai/litellm-service";
import { LlmClient } from "../apps/api/src/ai/llm-client";
import { stepMessages, type StepGenerationContext } from "../apps/api/src/ai/prompts";
import { finalizeQuiz } from "../apps/api/src/ai/service";
import { getConfig } from "../apps/api/src/config";

interface CliOptions {
  inputFile: string;
  outFile: string | null;
  inPlace: boolean;
  model: string | null;
  reasoning: string | null;
  concurrency: number;
  help: boolean;
}

const repoRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));

function loadEnvFiles() {
  for (const name of [".env.local", ".env"]) {
    const envPath = resolve(repoRoot, name);
    if (existsSync(envPath)) process.loadEnvFile(envPath);
  }
}

function parseCli(argv: string[]): CliOptions {
  let inputFile = "";
  let outFile: string | null = null;
  let inPlace = false;
  let model: string | null = null;
  let reasoning: string | null = null;
  let concurrency = 2;
  let help = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--in-place") {
      inPlace = true;
    } else if (arg === "--out") {
      outFile = argv[++i] ?? "";
    } else if (arg.startsWith("--out=")) {
      outFile = arg.slice(6);
    } else if (arg === "--model") {
      model = argv[++i] ?? "";
    } else if (arg.startsWith("--model=")) {
      model = arg.slice(8);
    } else if (arg === "--reasoning") {
      reasoning = argv[++i] ?? "";
    } else if (arg.startsWith("--reasoning=")) {
      reasoning = arg.slice(12);
    } else if (arg === "--concurrency") {
      const n = Number(argv[++i]);
      if (Number.isFinite(n) && n >= 1) concurrency = Math.min(6, Math.floor(n));
    } else if (arg.startsWith("--concurrency=")) {
      const n = Number(arg.slice(14));
      if (Number.isFinite(n) && n >= 1) concurrency = Math.min(6, Math.floor(n));
    } else if (!arg.startsWith("-") && !inputFile) {
      inputFile = arg;
    } else {
      throw new Error(`Option inconnue : ${arg}`);
    }
  }

  return { inputFile, outFile, inPlace, model, reasoning, concurrency, help };
}

function printHelp() {
  console.log(`Usage : npm run complete:course -- <fichier.json> [options]

Complète les étapes manquantes ou invalides d'un parcours Arena (format arena-course v1)
à l'aide du moteur officiel Arena et d'un LLM (Google Gemini par défaut si GEMINI_API_KEY est défini).

Options :
  --out <dest.json>         Fichier de sortie (défaut : parcours/published/<nom-du-fichier>)
  --in-place                Met à jour le fichier source directement
  --model <modele>          Modèle à utiliser (défaut : gemini-3.8-flash avec GEMINI_API_KEY)
  --reasoning <niveau>      Effort de réflexion : none, minimal, low, medium, high (défaut : medium)
  --concurrency <n>         Nombre d'étapes générées en parallèle par vague (défaut : 2)
  --help, -h                Affiche cette aide
`);
}

function slugify(input: string): string {
  return (
    input
      .toLocaleLowerCase("fr-FR")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "parcours"
  );
}

function digestLesson(title: string, lesson: LessonContent, full: boolean): string {
  if (!full) return `### ${title}\n${lesson.keyTakeaways.map((k) => `- ${k}`).join("\n")}`;
  return `### ${title}\n${lesson.sections.map((s) => `#### ${s.title}\n${s.markdown}`).join("\n")}\nÀ retenir : ${lesson.keyTakeaways.join(" ; ")}`;
}

function buildConfigFromEnv(cli: CliOptions) {
  const env: NodeJS.ProcessEnv = { ...process.env };
  const hasExplicitEndpoint = Boolean(env.LLM_OPENAI_BASE_URL?.trim() || env.LITELLM_BASE_URL?.trim());

  if (!hasExplicitEndpoint) {
    if (!env.GEMINI_API_KEY?.trim()) {
      throw new Error("Aucun fournisseur LLM configuré : définis GEMINI_API_KEY ou LLM_OPENAI_BASE_URL dans ton environnement / .env.local.");
    }
    env.LLM_MODE = "openai";
    env.LLM_OPENAI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";
    env.LLM_OPENAI_VERSION = "";
    env.LLM_OPENAI_API_KEY = env.GEMINI_API_KEY.trim();
    env.LLM_MODEL ||= "gemini-3.8-flash";
    env.LLM_MODEL_FAST ||= env.LLM_MODEL;
    env.LLM_REASONING_EFFORT ||= "medium";
    env.LLM_REASONING_EFFORT_FAST ||= env.LLM_REASONING_EFFORT;
  }

  if (cli.model) {
    env.LLM_MODEL = cli.model;
    env.LLM_MODEL_FAST = cli.model;
  }
  if (cli.reasoning) {
    env.LLM_REASONING_EFFORT = cli.reasoning;
    env.LLM_REASONING_EFFORT_FAST = cli.reasoning;
  }

  env.LLM_TIMEOUT_MS ||= "180000";
  env.LLM_MAX_TOKENS ||= "16384";

  const cfg = getConfig(env);
  if (cfg.llmMode !== "litellm") {
    throw new Error("LLM_MODE est sur mock ; configure un endpoint LLM réel ou GEMINI_API_KEY.");
  }
  return cfg;
}

async function main() {
  loadEnvFiles();
  const cli = parseCli(process.argv.slice(2));
  if (cli.help || !cli.inputFile) {
    printHelp();
    process.exit(cli.help ? 0 : 1);
  }

  const inputPath = resolve(repoRoot, cli.inputFile);
  if (!existsSync(inputPath)) {
    throw new Error(`Fichier introuvable : ${inputPath}`);
  }

  const destPath = cli.inPlace
    ? inputPath
    : cli.outFile
      ? resolve(repoRoot, cli.outFile)
      : resolve(repoRoot, "parcours", "published", basename(inputPath));

  const rawText = readFileSync(inputPath, "utf8");
  const parsedInput = parseCourseJsonText(rawText);
  if (!parsedInput.ok) throw new Error(parsedInput.error);

  const initialReport = validateCourseImport(parsedInput.value);
  if (!initialReport.ok) {
    throw new Error(`Structure invalide : ${initialReport.structureErrors.join(" ; ")}`);
  }

  const rawObj = (parsedInput.value && typeof parsedInput.value === "object" ? parsedInput.value : {}) as {
    published?: { slug?: string; authorName?: string | null; authorAvatar?: string | null; publishedAt?: string | null };
  };

  // Reprend les contenus déjà valides si le fichier destination existe déjà (ex. reprise après interruption)
  const existingReady = new Map<string, unknown>();
  if (destPath !== inputPath && existsSync(destPath)) {
    const existingText = readFileSync(destPath, "utf8");
    const existingParsed = parseCourseJsonText(existingText);
    if (existingParsed.ok) {
      const existingReport = validateCourseImport(existingParsed.value);
      if (existingReport.ok) {
        let idx = 0;
        for (const [mi, mod] of existingReport.data.plan.modules.entries()) {
          for (const [si, step] of mod.steps.entries()) {
            const c = existingReport.parsedContents[idx++];
            if (c != null) {
              existingReady.set(`${mi}:${si}:${step.type}:${step.title}`, c);
            }
          }
        }
      }
    }
  }

  const data = structuredClone(initialReport.data);
  let flatIdx = 0;
  for (const [mi, mod] of data.plan.modules.entries()) {
    for (const [si, step] of mod.steps.entries()) {
      const parsedContent = initialReport.parsedContents[flatIdx++];
      if (parsedContent != null) {
        step.content = parsedContent;
      } else {
        step.content = existingReady.get(`${mi}:${si}:${step.type}:${step.title}`) ?? null;
      }
    }
  }

  const cfg = buildConfigFromEnv(cli);
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  const trackUsage = (u: { promptTokens: number; completionTokens: number }) => {
    totalPromptTokens += u.promptTokens;
    totalCompletionTokens += u.completionTokens;
  };

  const ai = new LiteLlmAiService(cfg, trackUsage);
  const fallbackClient = new LlmClient({
    baseUrl: cfg.litellm.baseUrl,
    apiKey: cfg.litellm.apiKey,
    timeoutMs: cfg.litellm.timeoutMs,
    jsonMode: cfg.litellm.jsonMode,
    maxTokens: 16384,
    onUsage: trackUsage,
  });

  const courseSlug = slugify(rawObj.published?.slug || basename(inputPath, ".json").replace(/^parcours-/i, ""));
  const publishedAt = rawObj.published?.publishedAt ?? nowIso();

  const saveProgress = () => {
    mkdirSync(dirname(destPath), { recursive: true });
    const outPayload = {
      format: EXPORT_FORMAT,
      version: 1 as const,
      exportedAt: nowIso(),
      published: {
        slug: courseSlug,
        authorName: rawObj.published?.authorName ?? null,
        authorAvatar: rawObj.published?.authorAvatar ?? null,
        publishedAt,
      },
      brief: data.brief,
      plan: data.plan,
    };
    writeFileSync(destPath, `${JSON.stringify(outPayload, null, 2)}\n`, "utf8");
  };

  const outline = data.plan.modules.map((m) => ({
    title: m.title,
    steps: m.steps.map((s) => ({ title: s.title, type: s.type })),
  }));

  const flatSteps: { mi: number; si: number; pos: number }[] = [];
  let posCounter = 0;
  for (const [mi, mod] of data.plan.modules.entries()) {
    for (const [si] of mod.steps.entries()) {
      flatSteps.push({ mi, si, pos: posCounter++ });
    }
  }
  const totalSteps = flatSteps.length;
  const lastPosition = totalSteps - 1;

  const isStepReady = (mi: number, si: number): boolean => {
    const step = data.plan.modules[mi].steps[si];
    if (step.content == null) return false;
    return contentSchemaFor(step.type).safeParse(step.content).success;
  };

  const buildContext = (mi: number, si: number, pos: number): StepGenerationContext => {
    const mod = data.plan.modules[mi];
    const step = mod.steps[si];
    let lessonsDigest = "";
    if (step.type !== "lesson") {
      const isBoss = step.type === "boss";
      const collected: { title: string; content: LessonContent }[] = [];
      for (const item of flatSteps) {
        if (item.pos >= pos) continue;
        if (!isBoss && item.mi !== mi) continue;
        const candidate = data.plan.modules[item.mi].steps[item.si];
        if (candidate.type === "lesson" && candidate.content && isStepReady(item.mi, item.si)) {
          collected.push({ title: candidate.title, content: candidate.content as LessonContent });
        }
      }
      lessonsDigest = collected
        .map((l) => digestLesson(l.title, l.content, !isBoss))
        .join("\n\n")
        .slice(0, 14000);
    }

    return {
      brief: data.brief,
      course: {
        title: data.plan.title,
        description: data.plan.description,
        skills: data.plan.skills,
      },
      outline,
      module: {
        title: mod.title,
        description: mod.description,
        position: mi,
      },
      step: {
        title: step.title,
        summary: step.summary,
        type: step.type,
        gameKind: step.gameKind ?? null,
        position: pos,
        isLastOfCourse: pos === lastPosition,
      },
      previousSteps: mod.steps.slice(0, si).map((s) => ({ title: s.title, summary: s.summary, type: s.type })),
      lessonsDigest,
    };
  };

  const pendingLessons = flatSteps.filter((x) => !isStepReady(x.mi, x.si) && data.plan.modules[x.mi].steps[x.si].type === "lesson");
  const pendingOthers = flatSteps.filter((x) => !isStepReady(x.mi, x.si) && data.plan.modules[x.mi].steps[x.si].type !== "lesson");
  const alreadyReady = totalSteps - pendingLessons.length - pendingOthers.length;

  console.log(`Parcours : « ${data.plan.title} »`);
  console.log(`Modèle   : ${cfg.litellm.model} (reasoning=${cfg.litellm.reasoningEffort ?? "défaut"}, concurrence=${cli.concurrency})`);
  console.log(`État     : ${alreadyReady}/${totalSteps} étapes déjà prêtes, ${pendingLessons.length + pendingOthers.length} à générer`);
  console.log(`Sortie   : ${destPath}\n`);

  if (pendingLessons.length + pendingOthers.length === 0) {
    saveProgress();
    console.log("Toutes les étapes sont déjà complètes et valides !");
    return;
  }

  let writeChain = Promise.resolve();
  const enqueueSave = () => {
    writeChain = writeChain.then(() => saveProgress());
    return writeChain;
  };

  const startedAt = performance.now();
  let generatedCount = 0;

  const generateOne = async (item: { mi: number; si: number; pos: number }) => {
    const mod = data.plan.modules[item.mi];
    const step = mod.steps[item.si];
    const label = `M${item.mi + 1}.E${item.si + 1} [${step.type}${step.gameKind ? `:${step.gameKind}` : ""}] ${step.title}`;
    const ctx = buildContext(item.mi, item.si, item.pos);
    const stepStart = performance.now();

    let content: unknown;
    try {
      content = await ai.generateStep(ctx);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/tronquée|length|incomplet|after \d+ tentatives/i.test(msg)) {
        console.warn(`  ↻ ${label} — nouvel essai avec plafond 16384 tokens…`);
        const schema = contentSchemaFor(step.type);
        const raw = await fallbackClient.completeJson(schema, stepMessages(ctx), {
          model: cfg.litellm.model,
          reasoningEffort: cfg.litellm.reasoningEffort,
          temperature: step.type === "code" ? 0.5 : 0.6,
          maxTokens: 16384,
          task: "stepGeneration",
        });
        if (step.type === "code") {
          content = normalizeCode(raw as CodeContent);
        } else if (step.type === "quiz" || step.type === "boss") {
          content = finalizeQuiz(raw as QuizContent);
        } else {
          content = raw;
        }
      } else {
        throw err;
      }
    }

    const validated = contentSchemaFor(step.type).parse(content);
    step.content = validated;
    generatedCount++;
    await enqueueSave();
    const sec = ((performance.now() - stepStart) / 1000).toFixed(1);
    console.log(`  ✓ ${label} (${sec}s)`);
  };

  const runWave = async (title: string, items: { mi: number; si: number; pos: number }[]) => {
    if (items.length === 0) return;
    console.log(`${title} (${items.length}) :`);
    const queue = [...items];
    await Promise.all(
      Array.from({ length: Math.min(cli.concurrency, queue.length) }, async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          await generateOne(next);
        }
      }),
    );
  };

  await runWave("Vague 1 — Leçons", pendingLessons);
  await runWave("Vague 2 — Quiz, jeux, flashcards & code", pendingOthers);
  await writeChain;

  const finalText = readFileSync(destPath, "utf8");
  const finalParsed = parseCourseJsonText(finalText);
  if (!finalParsed.ok) throw new Error(finalParsed.error);
  const finalReport = validateCourseImport(finalParsed.value);
  if (!finalReport.ok) {
    throw new Error(`Validation finale échouée : ${finalReport.structureErrors.join(" ; ")}`);
  }
  if (finalReport.missing.length > 0 || finalReport.invalid.length > 0) {
    throw new Error(
      `Parcours encore incomplet après génération : ${finalReport.readySteps}/${finalReport.totalSteps} prêtes (${finalReport.missing.length} manquante(s), ${finalReport.invalid.length} invalide(s))`,
    );
  }

  const elapsed = ((performance.now() - startedAt) / 1000).toFixed(1);
  console.log(`\n✅ Terminé en ${elapsed}s : ${generatedCount} étape(s) générée(s), ${finalReport.readySteps}/${finalReport.totalSteps} prêtes et validées.`);
  console.log(`Tokens cumulés : ${totalPromptTokens.toLocaleString("fr-FR")} prompt + ${totalCompletionTokens.toLocaleString("fr-FR")} sortie.`);
}

main().catch((err) => {
  console.error(`\n❌ Erreur : ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
