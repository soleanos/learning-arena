import {
  BriefSchema,
  LEVEL_LABELS,
  type Brief,
  type ChatMessage,
  type CodeContent,
  type CodeReview,
  type CoursePlan,
  type FlashcardsContent,
  type GameContent,
  type LessonContent,
  type QuizContent,
  type QuizQuestion,
  type SimulatedRun,
} from "@arena/domain/schemas";
import type { StepGenerationContext } from "./prompts";
import { finalizeQuiz, normalizePlan, type AiService, type CodeReviewInput, type ReviewGenerationInput } from "./service";
import { mockAsk, mockGradeReview, mockPlayTurn, mockReview, mockScenario } from "./mock-practice";
import type { ReviewCategory, ReviewComment, ReviewExercise, ScenarioRole, ScenarioState } from "@arena/domain/practice-schemas";
import type { Level } from "@arena/domain/schemas";
import { pickQuestions, QUESTION_BANK, type QuestionCategory } from "@arena/domain/arena/questions";

const sleep = (ms: number) => (process.env.VITEST ? Promise.resolve() : new Promise((resolve) => setTimeout(resolve, ms)));

async function* streamText(text: string, signal?: AbortSignal): AsyncGenerator<string> {
  const tokens = text.match(/\S+\s*|\s+/g) ?? [text];
  for (const token of tokens) {
    if (signal?.aborted) return;
    await sleep(18);
    yield token;
  }
}

const TECH_PATTERN =
  /\b(python|java(script)?|typescript|ts|js|node|react|angular|vue|kotlin|swift|rust|golang|go|c\+\+|c#|csharp|php|ruby|sql|postgres|mongodb|docker|kubernetes|k8s|git|linux|bash|shell|devops|api|programm|cod(e|er|age)|développ|algorithm|data|machine learning|ia|html|css|spring|terraform|cloud|aws|azure)\b/i;

const LANG_HINTS: [RegExp, string][] = [
  [/python|django|flask|pandas|data|machine learning/i, "python"],
  [/typescript|angular|\bts\b/i, "typescript"],
  [/java(?!script)|spring|kotlin/i, "java"],
  [/c#|csharp|\.net|dotnet/i, "csharp"],
  [/\bgo\b|golang/i, "go"],
  [/rust/i, "rust"],
  [/sql|postgres|mysql|base de données/i, "sql"],
  [/bash|shell|linux/i, "shell"],
  [/javascript|node|react|vue|\bjs\b|web/i, "javascript"],
];

export function extractTopic(message: string): string {
  const cleaned = message
    .replace(/^(bonjour|salut|hello|coucou)[,!\s]*/i, "")
    .replace(
      /^(je (voudrais|veux|souhaite|aimerais)|j'aimerais|j’aimerais|apprends?[- ]moi|explique[- ]moi|peux-tu m'apprendre|me former|être formée?|comprendre|apprendre|maîtriser|découvrir|savoir|les bases (de|du|des))[\s,:]*/gi,
      "",
    )
    .replace(/^(apprendre|comprendre|maîtriser|découvrir|me former|être formée?|les bases)\s*/i, "")
    .replace(/^[\s:,\-–]+/, "")
    .replace(/^(à|a|en|sur|le|la|les|l'|l’|du|de la|des|de|d'|d’)\s+/i, "")
    .replace(/[.!?]+$/, "")
    .trim();
  const topic = cleaned.length >= 2 ? cleaned : message.trim();
  return topic.charAt(0).toUpperCase() + topic.slice(1, 120);
}

function detectLevel(text: string): Brief["level"] {
  if (/avanc|expert|à l'aise|confirm|pro\b/i.test(text)) return "avance";
  if (/bases|intermédiaire|un peu|déjà/i.test(text)) return "intermediaire";
  return "debutant";
}

export function heuristicBrief(messages: ChatMessage[]): Brief {
  const userTexts = messages.filter((m) => m.role === "user").map((m) => m.content);
  const topic = extractTopic(userTexts[0] ?? "Apprendre à apprendre");
  const isTechnical = TECH_PATTERN.test(topic);
  const codeLanguage = isTechnical ? LANG_HINTS.find(([re]) => re.test(userTexts.join(" ")))?.[1] ?? "javascript" : null;
  return BriefSchema.parse({
    topic,
    level: detectLevel(userTexts[1] ?? ""),
    goal: userTexts[2] ?? userTexts[1] ?? "Comprendre les fondamentaux",
    timePerDay: "15 min",
    isTechnical,
    codeLanguage,
    language: "français",
    interests: null,
  });
}

export class MockAiService implements AiService {
  readonly mode = "mock" as const;

  async *onboardingStream(messages: ChatMessage[], signal?: AbortSignal) {
    const userMessages = messages.filter((m) => m.role === "user");
    const topic = extractTopic(userMessages[0]?.content ?? "");
    let text: string;
    if (userMessages.length === 1) {
      text = `**${topic}** : un excellent sujet de formation.\n\nPour adapter le parcours, quel est votre niveau actuel ?\n[[CHIPS: Débutant·e | J'ai quelques bases | À l'aise sur le sujet]]`;
    } else if (userMessages.length === 2) {
      text = `Merci, c'est noté. Quel objectif souhaitez-vous atteindre avec cette formation ?\n[[CHIPS: Pour mon activité professionnelle | Pour un projet personnel | Pour approfondir le sujet]]`;
    } else {
      const brief = heuristicBrief(messages);
      text = `Parfait, les éléments nécessaires sont réunis. 🚀 Le parcours **${brief.topic}**, niveau ${LEVEL_LABELS[brief.level].toLowerCase()}, comprendra des leçons, des quiz et des jeux${brief.isTechnical ? " ainsi que des exercices dans un éditeur de code" : ""}. Vous pouvez vérifier les paramètres avant sa création.\n[[BRIEF]]${JSON.stringify(brief)}[[/BRIEF]]`;
    }
    yield* streamText(text, signal);
  }

  async extractBrief(messages: ChatMessage[]) {
    await sleep(300);
    return heuristicBrief(messages);
  }

  async planCourse(brief: Brief): Promise<CoursePlan> {
    await sleep(1500);
    const t = brief.topic;
    const code = brief.isTechnical;
    const plan: CoursePlan = {
      title: `${t} : les fondamentaux`,
      tagline: `Progressez étape par étape sur ${t}.`,
      description: `Un parcours structuré pour comprendre ${t} et le mettre en pratique : leçons, jeux, quiz${code ? ", exercices de code" : ""} et évaluation finale.`,
      emoji: code ? "💻" : "🚀",
      color: code ? "cyan" : "violet",
      skills: [`Comprendre les concepts clés de ${t}`, `Utiliser le vocabulaire de ${t}`, `Appliquer ${t} sur des cas concrets`, `Éviter les pièges classiques`],
      estimatedMinutes: 120,
      modules: [
        {
          title: `Les bases de ${t}`,
          description: `Les concepts essentiels et leur utilité dans des situations concrètes.`,
          emoji: "🌱",
          steps: [
            { type: "lesson", title: `${t}, c'est quoi au juste ?`, summary: `Définition, origine et intérêt de ${t}.`, gameKind: null },
            { type: "game", title: "Le memory du vocabulaire", summary: `Associer les termes clés de ${t} à leur définition.`, gameKind: "memory" },
            { type: "lesson", title: "Les briques essentielles", summary: `Les notions fondamentales de ${t}.`, gameKind: null },
            { type: "game", title: "Le mot mystère", summary: `Retrouver les mots clés de ${t} à partir de leur définition.`, gameKind: "anagram" },
            ...(code ? [{ type: "code" as const, title: "Premier défi de code", summary: "Écrire une première fonction simple.", gameKind: null }] : []),
            { type: "quiz", title: "Quiz : les bases", summary: `Vérifier les bases de ${t}.`, gameKind: null },
          ],
        },
        {
          title: `${t} en pratique`,
          description: "Mise en pratique à partir de cas concrets.",
          emoji: "🛠️",
          steps: [
            { type: "lesson", title: "Passer à la pratique", summary: `Méthode pour appliquer ${t} pas à pas.`, gameKind: null },
            { type: "flashcards", title: "Flashcards express", summary: "Réviser les notions clés.", gameKind: null },
            { type: "game", title: "Remets dans l'ordre !", summary: "Ordonner les étapes d'une démarche.", gameKind: "order" },
            { type: "game", title: "Vrai ou faux éclair", summary: "Démêler le vrai du faux.", gameKind: "truefalse" },
            { type: "game", title: "Le grand tri", summary: "Distinguer les bonnes pratiques des fausses bonnes idées.", gameKind: "categorize" },
            { type: "quiz", title: "Quiz : la pratique", summary: "Vérifier la mise en pratique.", gameKind: null },
          ],
        },
        {
          title: `Devenir pro de ${t}`,
          description: "Bonnes pratiques, erreurs fréquentes et évaluation finale.",
          emoji: "🚀",
          steps: [
            { type: "lesson", title: "Les secrets des pros", summary: "Bonnes pratiques et pièges à éviter.", gameKind: null },
            { type: "game", title: "Le texte à trous", summary: "Compléter un texte récapitulatif.", gameKind: "fillblank" },
            { type: "game", title: "Trouvez l'erreur", summary: "Repérer les erreurs classiques dans des extraits.", gameKind: "spotbug" },
            ...(code ? [{ type: "code" as const, title: "Défi de code final", summary: "Consolider ses acquis en code.", gameKind: null }] : []),
            { type: "boss", title: "Le boss final 🐉", summary: "Évaluer l'ensemble du parcours.", gameKind: null },
          ],
        },
      ],
    };
    return normalizePlan(plan, brief);
  }

  async generateStep(ctx: StepGenerationContext): Promise<unknown> {
    await sleep(700);
    const t = ctx.brief.topic;
    switch (ctx.step.type) {
      case "lesson":
        return mockLesson(t, ctx.step.title);
      case "quiz":
        return finalizeQuiz(mockQuiz(t, 6));
      case "boss":
        return finalizeQuiz({ ...mockQuiz(t, 8), intro: `🐉 Le Gardien de ${t} vous met au défi : mobilisez les notions travaillées pour réussir l'évaluation finale.` });
      case "code":
        return mockCode(ctx.brief.codeLanguage);
      case "game":
        return mockGame(t, ctx.step.gameKind ?? "memory");
      case "flashcards":
        return mockFlashcards(t);
    }
  }

  async reviewCode(input: CodeReviewInput): Promise<CodeReview> {
    await sleep(900);
    const all = input.files.map((f) => f.content).join("\n");
    const tests = input.testResults ?? [];
    const unchanged = input.files.every((f) => input.exercise.files.find((s) => s.name === f.name)?.content === f.content);
    const passed = tests.length > 0 ? tests.every((t) => t.passed) : !unchanged && !/\bTODO\b/.test(all) && !/^\s*pass\s*$/m.test(all);
    const failed = tests.filter((t) => !t.passed).length;
    const lineComments: CodeReview["lineComments"] = [];
    for (const f of input.files) {
      f.content.split("\n").forEach((line, i) => {
        if (/TODO/.test(line)) lineComments.push({ file: f.name, line: i + 1, severity: "warning", message: "Ce TODO reste à traiter avant de valider l'exercice." });
        if (/console\.log|print\(/.test(line) && passed) lineComments.push({ file: f.name, line: i + 1, severity: "info", message: "Pensez à retirer les traces de débogage devenues inutiles." });
      });
    }
    return {
      passed,
      score: passed ? 92 : unchanged ? 10 : Math.max(30, 80 - failed * 12),
      headline: passed ? "Exercice réussi : les critères sont remplis." : unchanged ? "Commencez par modifier le code proposé." : "La solution progresse ; quelques points restent à traiter.",
      summary: passed
        ? "Tous les objectifs sont atteints. Ton code est lisible et fait exactement ce qui est demandé."
        : `Il reste des points à traiter : ${tests.length ? `${failed} test(s) échoue(nt)` : "certains objectifs ne sont pas encore couverts"}. Relisez l'énoncé et les indices.`,
      strengths: passed ? ["Logique correcte", "Code lisible"] : unchanged ? [] : ["La solution commence à prendre forme"],
      improvements: passed ? ["Ajouter un commentaire sur les cas limites"] : ["Traiter tous les cas limites de la mission"],
      lineComments: lineComments.slice(0, 10),
      nextHint: passed ? null : input.exercise.hints[0] ?? null,
    };
  }

  async simulateRun(input: { language: string; files: { name: string; content: string }[] }): Promise<SimulatedRun> {
    await sleep(600);
    const code = input.files[0]?.content ?? "";
    const prints = [...code.matchAll(/print\((.*)\)/g)].map((m) => m[1].trim());
    if (/^\s*pass\s*$/m.test(code)) return { stdout: prints.map(() => "None").join("\n"), stderr: "", exitCode: 0 };
    const literal = prints.map((p) => p.match(/^["'](.*)["']$/)?.[1] ?? null);
    if (literal.every((l) => l !== null)) return { stdout: literal.join("\n"), stderr: "", exitCode: 0 };
    return { stdout: "50\n33\n100", stderr: "", exitCode: 0 };
  }

  async *tutorStream(input: { messages: ChatMessage[]; context: string }, signal?: AbortSignal) {
    const question = input.messages[input.messages.length - 1]?.content ?? "";
    const text = `Excellente question.\n\nVous demandez : *« ${question.slice(0, 140)} »*.\n\nLe mode démonstration fournit une réponse simulée. Pour progresser :\n\n1. **Reformulez** la notion avec vos propres mots.\n2. **Cherchez un exemple** concret dans votre activité.\n3. **Testez-vous** avec le quiz ou les flashcards de l'étape.\n\nConfigurez LiteLLM ou le pont Copilot local pour obtenir une réponse contextualisée.`;
    yield* streamText(text, signal);
  }

  async generateReview(input: ReviewGenerationInput) {
    await sleep(1200);
    return mockReview(input.language ?? "javascript");
  }

  async gradeReview(input: { exercise: ReviewExercise; comments: ReviewComment[]; preliminary: (string | null)[] }) {
    await sleep(800);
    return mockGradeReview(input);
  }

  async generateScenario(input: { role: ScenarioRole; level: Level; theme: string | null }) {
    await sleep(1200);
    return mockScenario(input.role);
  }

  async playScenarioTurn(input: { state: ScenarioState; role: ScenarioRole; level: Level; isLast: boolean }) {
    await sleep(900);
    return mockPlayTurn(input.state, input.isLast);
  }

  async askCharacter(input: { state: ScenarioState; characterId: string; question: string }) {
    await sleep(500);
    return mockAsk(input.state, input.characterId);
  }

  async generateQuestions(input: { category: QuestionCategory | "mix"; count: number; level: Level; avoid: string[] }) {
    const exclude = new Set(input.avoid);
    const fresh = pickQuestions(QUESTION_BANK, { category: input.category, count: input.count, exclude });
    return fresh.length >= input.count ? fresh : pickQuestions(QUESTION_BANK, { category: input.category, count: input.count });
  }
}

function mockLesson(topic: string, title: string): LessonContent {
  return {
    intro: `Et si je te disais qu'en 5 minutes, « ${title} » n'aura plus aucun secret pour toi ? Accroche-toi, c'est parti ! 🎢`,
    sections: [
      {
        kind: "hook",
        emoji: "🎬",
        title: "Imagine la scène…",
        markdown: `Tu arrives dans une soirée où tout le monde parle de **${topic}**. Tu hoches la tête, tu souris… mais tu ne comprends rien. 😅\n\nÀ la fin de cette leçon, c'est **toi** qui expliqueras le sujet aux autres. Le secret ? Avancer par petites briques, et les assembler comme des LEGO.`,
      },
      {
        kind: "concept",
        emoji: "🧠",
        title: "L'idée centrale",
        markdown: `Pour apprendre **${topic}** efficacement, on retient trois piliers :\n\n- **Comprendre** le *pourquoi* avant le *comment* ;\n- **Pratiquer** tout de suite sur des exemples concrets ;\n- **Réviser** au bon moment, juste avant d'oublier.\n\n> C'est exactement comme ça que ton parcours Arena est construit.`,
      },
      {
        kind: "analogy",
        emoji: "🍳",
        title: "L'analogie de la cuisine",
        markdown: `Apprendre, c'est comme cuisiner :\n\n| En cuisine | En apprentissage |\n|---|---|\n| Lire la recette | Suivre la leçon |\n| Goûter en cours de route | Faire les quiz |\n| Refaire le plat | Réviser avec les flashcards |\n\nPersonne ne réussit un soufflé du premier coup. Et c'est **normal** !`,
      },
      {
        kind: "funfact",
        emoji: "🤯",
        title: "Le saviez-tu ?",
        markdown: `Le psychologue **Hermann Ebbinghaus** a décrit dès 1885 la *courbe de l'oubli* : sans révision, on oublie une grande partie de ce qu'on vient d'apprendre en quelques jours.\n\nLa parade ? La **répétition espacée** : revoir une notion à intervalles de plus en plus longs.`,
      },
      {
        kind: "pitfall",
        emoji: "⚠️",
        title: "Le piège classique",
        markdown: `Relire dix fois son cours donne une **illusion de maîtrise** : tout paraît familier… mais on est incapable de le restituer.\n\n✅ Préfère **te tester** : c'est l'effort de rappel qui fixe les souvenirs.`,
      },
      {
        kind: "recap",
        emoji: "🏁",
        title: "En résumé",
        markdown: `Tu viens de poser la première brique de **${topic}** :\n\n1. Comprendre le pourquoi ;\n2. Pratiquer tout de suite ;\n3. Te tester plutôt que relire.\n\nProchaine étape : un petit jeu pour ancrer tout ça ! 🎮`,
      },
    ],
    quickChecks: [
      {
        question: "Quelle méthode fixe le mieux une notion dans la mémoire ?",
        options: ["Relire son cours plusieurs fois", "Se tester régulièrement", "Surligner tout le texte"],
        correctIndex: 1,
        explanation: "L'effort de rappel (se tester) renforce les souvenirs bien plus que la relecture passive.",
      },
      {
        question: "Que décrit la courbe de l'oubli d'Ebbinghaus ?",
        options: ["La vitesse à laquelle on oublie sans révision", "Le temps de sommeil idéal", "La durée d'attention en réunion"],
        correctIndex: 0,
        explanation: "Ebbinghaus a montré qu'on oublie rapidement ce qu'on apprend si on ne le révise pas.",
      },
    ],
    keyTakeaways: ["Comprendre le pourquoi avant le comment", "Pratiquer immédiatement sur du concret", "Se tester vaut mieux que relire"],
    mnemonic: "C.P.R. : Comprendre, Pratiquer, Réviser — le massage cardiaque de ta mémoire ! ❤️",
  };
}

function mockQuiz(topic: string, count: number): QuizContent {
  const questions: QuizQuestion[] = [
    {
      id: "q1",
      kind: "single",
      question: `Quelle technique aide le plus à retenir durablement une notion de ${topic} ?`,
      code: null,
      codeLanguage: null,
      options: [
        { text: "La répétition espacée", correct: true, rationale: "Revoir une notion à intervalles croissants combat la courbe de l'oubli." },
        { text: "Relire le cours une seule fois la veille", correct: false, rationale: "Une relecture unique et tardive s'oublie très vite." },
        { text: "Surligner l'intégralité du texte", correct: false, rationale: "Tout surligner revient à ne rien hiérarchiser." },
        { text: "Apprendre sans jamais faire de pause", correct: false, rationale: "Les pauses aident au contraire la consolidation." },
      ],
      explanation: "La répétition espacée consiste à réviser juste avant d'oublier : c'est l'une des techniques les mieux validées par la recherche.",
      hint: "Pense à la courbe de l'oubli…",
      difficulty: 1,
    },
    {
      id: "q2",
      kind: "truefalse",
      question: "Se tester régulièrement améliore davantage la mémorisation que relire son cours.",
      code: null,
      codeLanguage: null,
      options: [
        { text: "Vrai", correct: true, rationale: "C'est l'effet de test (testing effect), largement documenté." },
        { text: "Faux", correct: false, rationale: "La relecture passive est moins efficace que l'effort de rappel." },
      ],
      explanation: "L'effort de rappel renforce les traces en mémoire : c'est pour ça qu'Arena te propose autant de quiz !",
      hint: null,
      difficulty: 1,
    },
    {
      id: "q3",
      kind: "multiple",
      question: `Quelles pratiques favorisent l'apprentissage de ${topic} ? (plusieurs réponses)`,
      code: null,
      codeLanguage: null,
      options: [
        { text: "Pratiquer sur des exemples concrets", correct: true, rationale: "La pratique ancre les concepts abstraits." },
        { text: "Expliquer la notion à quelqu'un d'autre", correct: true, rationale: "Enseigner oblige à structurer sa compréhension." },
        { text: "Éviter toute erreur pour ne pas se décourager", correct: false, rationale: "Les erreurs font partie intégrante de l'apprentissage." },
        { text: "Tout apprendre en une seule longue session", correct: false, rationale: "Le bourrage de crâne s'oublie vite." },
      ],
      explanation: "Pratiquer et expliquer sont deux leviers puissants ; les erreurs, elles, sont des occasions d'apprendre.",
      hint: "Deux réponses impliquent d'être actif·ve.",
      difficulty: 2,
    },
    {
      id: "q4",
      kind: "single",
      question: "Quel est le rôle du « boss final » dans un parcours Arena ?",
      code: null,
      codeLanguage: null,
      options: [
        { text: "Vérifier la maîtrise de l'ensemble du parcours", correct: true, rationale: "Le boss couvre tous les modules." },
        { text: "Débloquer un nouveau parcours payant", correct: false, rationale: "Arena ne vend rien !" },
        { text: "Remplacer toutes les leçons", correct: false, rationale: "Le boss évalue, il n'enseigne pas." },
        { text: "Choisir la couleur du parcours", correct: false, rationale: "Aucun rapport avec l'évaluation." },
      ],
      explanation: "Le boss final est un examen ludique qui récapitule tout le parcours.",
      hint: null,
      difficulty: 1,
    },
    {
      id: "q5",
      kind: "single",
      question: "Selon une étude de l'University College London (Lally et al., 2009), combien de temps faut-il en moyenne pour qu'une action devienne une habitude ?",
      code: null,
      codeLanguage: null,
      options: [
        { text: "Environ 66 jours", correct: true, rationale: "C'est la moyenne observée, avec de fortes variations selon les personnes." },
        { text: "Exactement 21 jours", correct: false, rationale: "Ce chiffre populaire n'est pas confirmé par l'étude." },
        { text: "Environ 3 jours", correct: false, rationale: "Bien trop court pour ancrer une habitude." },
        { text: "Au moins 2 ans", correct: false, rationale: "La moyenne observée est bien plus courte." },
      ],
      explanation: "En moyenne 66 jours (de 18 à 254 selon les participants) : la régularité compte plus que l'intensité !",
      hint: "C'est plus long que le mythe des 21 jours.",
      difficulty: 3,
    },
    {
      id: "q6",
      kind: "truefalse",
      question: "Faire des erreurs pendant l'apprentissage est un signe d'échec.",
      code: null,
      codeLanguage: null,
      options: [
        { text: "Vrai", correct: false, rationale: "Les erreurs révèlent ce qu'il reste à consolider." },
        { text: "Faux", correct: true, rationale: "Se tromper puis corriger renforce la mémorisation." },
      ],
      explanation: "L'erreur est un feedback précieux : elle montre exactement où concentrer ses efforts.",
      hint: null,
      difficulty: 2,
    },
    {
      id: "q7",
      kind: "single",
      question: "Que désigne l'« illusion de maîtrise » ?",
      code: null,
      codeLanguage: null,
      options: [
        { text: "Croire maîtriser un contenu parce qu'il paraît familier", correct: true, rationale: "La familiarité n'est pas la capacité à restituer." },
        { text: "Maîtriser un sujet sans l'avoir étudié", correct: false, rationale: "Ce serait de la magie, pas une illusion cognitive." },
        { text: "Un tour de magie célèbre", correct: false, rationale: "Il s'agit d'un biais cognitif." },
        { text: "Le fait d'oublier ce qu'on sait", correct: false, rationale: "Ça, c'est l'oubli." },
      ],
      explanation: "Relire donne une impression de familiarité trompeuse ; seul le test révèle la vraie maîtrise.",
      hint: null,
      difficulty: 2,
    },
    {
      id: "q8",
      kind: "multiple",
      question: "Quels éléments composent la méthode C.P.R. vue dans ce parcours ? (plusieurs réponses)",
      code: null,
      codeLanguage: null,
      options: [
        { text: "Comprendre", correct: true, rationale: "Le C de C.P.R." },
        { text: "Pratiquer", correct: true, rationale: "Le P de C.P.R." },
        { text: "Réviser", correct: true, rationale: "Le R de C.P.R." },
        { text: "Recopier", correct: false, rationale: "Recopier n'est pas réviser activement." },
      ],
      explanation: "Comprendre, Pratiquer, Réviser : le trio gagnant pour apprendre n'importe quoi.",
      hint: null,
      difficulty: 2,
    },
  ];
  return { intro: `Prêt·e à montrer ce que tu sais sur ${topic} ? Chaque bonne réponse d'affilée fait grimper ton combo ! 🔥`, questions: questions.slice(0, count) };
}

function mockCode(language: string | null): CodeContent {
  if (language === "python") {
    return {
      language: "python",
      mission: "### 🎯 Mission : la barre de progression\n\nArena a besoin de toi ! Écris la fonction `progress(done, total)` qui renvoie le **pourcentage de progression** :\n\n- arrondi à l'entier le plus proche ;\n- plafonné à **100** ;\n- qui lève une `ValueError` si `total <= 0`.\n\n```\nprogress(5, 10)  -> 50\nprogress(1, 3)   -> 33\nprogress(12, 10) -> 100\n```",
      objectives: ["Renvoyer le pourcentage arrondi", "Plafonner à 100", "Lever une ValueError si total <= 0"],
      files: [
        {
          name: "progress.py",
          content: "def progress(done, total):\n    # TODO : lève une ValueError si total <= 0\n    # TODO : renvoie le pourcentage arrondi, plafonné à 100\n    pass\n\n\nprint(progress(5, 10))\nprint(progress(1, 3))\nprint(progress(12, 10))\n",
          readOnly: false,
        },
      ],
      tests: null,
      hints: ["Commence par traiter le cas d'erreur.", "Le pourcentage vaut done / total * 100.", "Utilise round() puis min(100, ...)."],
      solution: [
        {
          name: "progress.py",
          content: "def progress(done, total):\n    if total <= 0:\n        raise ValueError(\"total doit être positif\")\n    return min(100, round(done / total * 100))\n\n\nprint(progress(5, 10))\nprint(progress(1, 3))\nprint(progress(12, 10))\n",
          readOnly: false,
        },
      ],
      expectedOutput: "50\n33\n100",
    };
  }
  const ts = language === "typescript";
  const ext = ts ? "ts" : "js";
  const signature = ts ? "export function progress(done: number, total: number): number" : "function progress(done, total)";
  const footer = ts ? "" : "\nmodule.exports = { progress };\n";
  return {
    language: ts ? "typescript" : "javascript",
    mission:
      "### 🎯 Mission : la barre de progression\n\nArena a besoin de toi ! Écris la fonction `progress(done, total)` qui renvoie le **pourcentage de progression** :\n\n- arrondi à l'entier le plus proche ;\n- plafonné à **100** ;\n- qui lève une erreur si `total <= 0`.\n\n```\nprogress(5, 10)  -> 50\nprogress(1, 3)   -> 33\nprogress(12, 10) -> 100\n```\n\nLance les tests avec ▶ puis demande une revue à l'IA !",
    objectives: ["Renvoyer le pourcentage arrondi", "Plafonner à 100", "Lever une erreur si total <= 0"],
    files: [
      {
        name: `progress.${ext}`,
        content: `/**\n * Calcule le pourcentage de progression (entier entre 0 et 100).\n */\n${signature} {\n  // TODO : lève une erreur si total <= 0\n  // TODO : renvoie le pourcentage arrondi, plafonné à 100\n}\n${footer}`,
        readOnly: false,
      },
    ],
    tests: `const { progress } = require("./progress");\n\ntest("0 sur 10 donne 0", () => {\n  expect(progress(0, 10)).toBe(0);\n});\n\ntest("5 sur 10 donne 50", () => {\n  expect(progress(5, 10)).toBe(50);\n});\n\ntest("arrondit à l'entier le plus proche", () => {\n  expect(progress(1, 3)).toBe(33);\n});\n\ntest("plafonne à 100", () => {\n  expect(progress(12, 10)).toBe(100);\n});\n\ntest("refuse un total nul", () => {\n  expect(() => progress(1, 0)).toThrow();\n});\n`,
    hints: ["Commence par traiter le cas d'erreur avec throw.", "Le pourcentage vaut done / total * 100.", "Math.round() puis Math.min(100, …) !"],
    solution: [
      {
        name: `progress.${ext}`,
        content: `${signature} {\n  if (total <= 0) throw new Error("total doit être positif");\n  return Math.min(100, Math.round((done / total) * 100));\n}\n${footer}`,
        readOnly: false,
      },
    ],
    expectedOutput: null,
  };
}

function mockGame(topic: string, kind: string): GameContent {
  switch (kind) {
    case "categorize":
      return {
        intro: "Bonne pratique ou fausse bonne idée ? À vous de trier 🗂️",
        game: {
          kind: "categorize",
          prompt: `Classez chaque habitude selon son effet réel sur l'apprentissage de ${topic}`,
          categories: [
            { id: "ok", label: "Efficace", emoji: "✅" },
            { id: "ko", label: "Fausse bonne idée", emoji: "⚠️" },
          ],
          items: [
            { text: "Se tester sans regarder ses notes", categoryId: "ok", explanation: "L'effort de rappel renforce durablement la mémoire." },
            { text: "Relire cinq fois le même chapitre", categoryId: "ko", explanation: "La relecture donne une illusion de maîtrise." },
            { text: "Espacer les révisions sur plusieurs jours", categoryId: "ok", explanation: "La répétition espacée combat la courbe de l'oubli." },
            { text: "Tout apprendre la veille de l'échéance", categoryId: "ko", explanation: "Le bachotage s'oublie très vite." },
            { text: "Expliquer la notion à un·e collègue", categoryId: "ok", explanation: "Enseigner oblige à structurer sa pensée." },
            { text: "Surligner presque tout le texte", categoryId: "ko", explanation: "Surligner sans hiérarchiser n'aide pas à retenir." },
            { text: "Pratiquer sur un cas concret", categoryId: "ok", explanation: "L'application ancre les concepts." },
            { text: "Éviter les exercices où l'on se trompe", categoryId: "ko", explanation: "Les erreurs corrigées sont de puissants leviers." },
          ],
        },
      };
    case "anagram":
      return {
        intro: "Cinq mots clés se cachent derrière ces lettres mélangées 🔤",
        game: {
          kind: "anagram",
          words: [
            { word: "PRATIQUE", clue: "Mise en application concrète de ce que l'on vient d'apprendre." },
            { word: "MEMOIRE", clue: "Faculté de conserver et de restituer des informations." },
            { word: "CURIOSITE", clue: "Envie de découvrir et de comprendre, moteur de tout apprentissage." },
            { word: "FEEDBACK", clue: "Retour d'information qui permet de corriger et de progresser." },
            { word: "REPETITION", clue: "Action de revoir une notion plusieurs fois, idéalement de façon espacée." },
          ],
        },
      };
    case "spotbug":
      return {
        intro: "Chaque extrait contient une erreur. Saurez-vous la repérer ? 🔍",
        game: {
          kind: "spotbug",
          rounds: [
            {
              prompt: "Cette fonction doit renvoyer la somme des éléments du tableau. Où est le bug ?",
              language: "javascript",
              lines: ["function sum(values) {", "  let total = 0;", "  for (let i = 0; i <= values.length; i++) {", "    total += values[i];", "  }", "  return total;", "}"],
              wrongLines: [2],
              explanation: "La condition `i <= values.length` dépasse le dernier index : `values[values.length]` vaut `undefined` et la somme devient `NaN`.",
              fix: "for (let i = 0; i < values.length; i++) {",
            },
            {
              prompt: "Ce contrôle doit refuser l'accès aux utilisateurs non connectés. Quelle ligne pose problème ?",
              language: "javascript",
              lines: ["function canAccess(user) {", "  if (user = null) {", "    return false;", "  }", "  return user.active === true;", "}"],
              wrongLines: [1],
              explanation: "`user = null` est une affectation, pas une comparaison : la condition est toujours fausse et `user` est écrasé.",
              fix: "if (user === null) {",
            },
            {
              prompt: `Cette méthode de révision de ${topic} contient une étape contre-productive. Laquelle ?`,
              language: "text",
              lines: ["1. Lire le cours une première fois avec attention.", "2. Reformuler les idées clés avec ses propres mots.", "3. Se tester sans regarder ses notes.", "4. Ne jamais revenir sur les questions ratées.", "5. Planifier une révision quelques jours plus tard."],
              wrongLines: [3],
              explanation: "Les questions ratées sont précisément celles qu'il faut retravailler : corriger ses erreurs est l'un des leviers les plus efficaces.",
              fix: "4. Retravailler en priorité les questions ratées.",
            },
          ],
        },
      };
    case "order":
      return {
        intro: "Les étapes se sont mélangées ! Remets-les dans le bon ordre 🔀",
        game: {
          kind: "order",
          prompt: `Remets dans l'ordre la méthode idéale pour apprendre ${topic}`,
          items: ["Découvrir la notion", "Comprendre le pourquoi", "Pratiquer sur un exemple", "Se tester", "Réviser quelques jours plus tard"],
          explanation: "On découvre, on comprend, on pratique, on se teste… puis on révise au bon moment pour ancrer durablement.",
        },
      };
    case "truefalse":
      return {
        intro: "Vrai ou faux ? Réponds avant la fin du chrono ! ⏱️",
        game: {
          kind: "truefalse",
          secondsPerStatement: 12,
          statements: [
            { text: "Dormir aide à consolider ce qu'on a appris.", answer: true, explanation: "Le sommeil joue un rôle clé dans la consolidation de la mémoire." },
            { text: "On n'utilise que 10 % de notre cerveau.", answer: false, explanation: "C'est un mythe : l'imagerie montre une activité dans tout le cerveau." },
            { text: "Expliquer une notion à quelqu'un aide à mieux la comprendre.", answer: true, explanation: "C'est l'effet protégé : enseigner structure la pensée." },
            { text: "Relire son cours est la méthode de révision la plus efficace.", answer: false, explanation: "Se tester est nettement plus efficace." },
            { text: "Faire des pauses régulières améliore la concentration.", answer: true, explanation: "De courtes pauses limitent la fatigue attentionnelle." },
            { text: "Les erreurs ralentissent toujours l'apprentissage.", answer: false, explanation: "Corriger ses erreurs renforce la mémorisation." },
          ],
        },
      };
    case "fillblank":
      return {
        intro: "Complète le texte avec les bons mots ✍️",
        game: {
          kind: "fillblank",
          text: `Pour progresser en ${topic}, il faut d'abord [[comprendre]] le pourquoi. Ensuite, on passe à la [[pratique]] sur des exemples concrets. Pour ancrer ses connaissances, rien ne vaut la [[répétition espacée]]. Enfin, se [[tester]] régulièrement révèle ce qu'il reste à consolider.`,
          distractors: ["relire", "mémoriser par cœur", "abandonner"],
          explanation: "Comprendre, pratiquer, répéter de façon espacée et se tester : la recette d'un apprentissage durable.",
        },
      };
    default:
      return {
        intro: "Retourne les cartes et retrouve les paires ! 🃏",
        game: {
          kind: "memory",
          pairs: [
            { a: "Répétition espacée", b: "Réviser à intervalles croissants" },
            { a: "Courbe de l'oubli", b: "Perte de mémoire sans révision" },
            { a: "Effet de test", b: "Se tester renforce la mémoire" },
            { a: "Illusion de maîtrise", b: "Confondre familiarité et savoir" },
            { a: "Métacognition", b: "Réfléchir à sa façon d'apprendre" },
            { a: "Consolidation", b: "Ancrage des souvenirs, notamment la nuit" },
          ],
        },
      };
  }
}

function mockFlashcards(topic: string): FlashcardsContent {
  return {
    intro: `Retourne chaque carte et sois honnête : tu savais ou pas ? 😉`,
    cards: [
      { front: `Pourquoi apprendre ${topic} par petites étapes ?`, back: "Parce que le cerveau assimile mieux des briques courtes et reliées entre elles.", emoji: "🧱" },
      { front: "Répétition espacée", back: "Réviser une notion à intervalles de plus en plus longs, juste avant de l'oublier.", emoji: "📅" },
      { front: "Effet de test", back: "Se tester améliore la mémorisation plus que relire.", emoji: "🎯" },
      { front: "Courbe de l'oubli", back: "Décrite par Ebbinghaus en 1885 : sans révision, on oublie vite.", emoji: "📉" },
      { front: "Méthode C.P.R.", back: "Comprendre, Pratiquer, Réviser.", emoji: "❤️" },
      { front: "Illusion de maîtrise", back: "Croire savoir parce que c'est familier, sans pouvoir le restituer.", emoji: "🪞" },
    ],
  };
}
