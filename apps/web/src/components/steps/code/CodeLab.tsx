"use client";

import Editor, { loader, type Monaco, type OnMount } from "@monaco-editor/react";
import { appPath } from "@/lib/paths";
import clsx from "clsx";
import {
  Bot,
  Bug,
  CheckCircle2,
  ChevronRight,
  Eye,
  FilePlus,
  Files,
  GitBranch,
  Lightbulb,
  Lock,
  Maximize2,
  Minimize2,
  Play,
  Puzzle,
  RotateCcw,
  Search,
  Sparkles,
  Terminal as TerminalIcon,
  Trash2,
  TriangleAlert,
  XCircle,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { celebrate } from "@/lib/client/confetti";
import { play } from "@/lib/client/sound";
import { MAX_CODE_FILES, isSafeFilePath, type CodeContent, type CodeReview, type SimulatedRun, type TestResult } from "@arena/domain/schemas";
import { Markdown } from "@/components/Markdown";
import { useApp } from "@/components/Providers";
import { useCompanion } from "@/components/companions/useCompanion";
import type { PlayerProps } from "@/components/steps/common";
import { registerLightCompletions } from "@/components/steps/code/completions";
import { isRunnableInBrowser, runInBrowser } from "@/components/steps/code/runner";

if (typeof window !== "undefined") {
  loader.config({ paths: { vs: new URL(appPath("/monaco/vs"), window.location.origin).href } });
}

const TESTS_FILE = "tests.spec.js";

type Line = { kind: "cmd" | "log" | "error" | "warn" | "success" | "info" | "muted"; text: string };
type Panel = "terminal" | "problems" | "review";

const EXT_ICONS: Record<string, string> = { js: "🟨", ts: "🟦", py: "🐍", java: "☕", cs: "🟪", go: "🐹", rs: "🦀", sql: "🗄️", sh: "🐚", yml: "⚙️", yaml: "⚙️", html: "🌐", css: "🎨", json: "🧾", md: "📝" };
const fileIcon = (name: string) => EXT_ICONS[name.split(".").pop() ?? ""] ?? "📄";

const RUN_COMMANDS: Record<string, (file: string) => string> = {
  python: (f) => `python ${f}`,
  java: (f) => `java ${f}`,
  csharp: () => "dotnet run",
  go: (f) => `go run ${f}`,
  rust: () => "cargo run",
  sql: (f) => `psql -f ${f}`,
  shell: (f) => `bash ${f}`,
};

function monacoLanguage(language: string): string {
  const map: Record<string, string> = { "c#": "csharp", cs: "csharp", "c++": "cpp", bash: "shell", sh: "shell", py: "python", js: "javascript", ts: "typescript", yml: "yaml", golang: "go" };
  return map[language] ?? language;
}

const EXT_LANGUAGES: Record<string, string> = { js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "javascript", ts: "typescript", tsx: "typescript", py: "python", java: "java", cs: "csharp", go: "go", rs: "rust", sql: "sql", sh: "shell", json: "json", md: "markdown", html: "html", css: "css", yml: "yaml", yaml: "yaml" };
const languageForFile = (name: string, fallback: string) => EXT_LANGUAGES[name.split(".").pop()?.toLowerCase() ?? ""] ?? fallback;

type TreeRow = { kind: "dir"; path: string; label: string; depth: number } | { kind: "file"; name: string; label: string; depth: number };

/* Fichiers racine dans l'ordre d'origine, puis dossiers triés. */
function buildTree(names: string[]): TreeRow[] {
  const rows: TreeRow[] = names.filter((n) => !n.includes("/")).map((name) => ({ kind: "file", name, label: name, depth: 0 }));
  const seen = new Set<string>();
  for (const name of names.filter((n) => n.includes("/")).sort()) {
    const segments = name.split("/");
    segments.slice(0, -1).forEach((segment, i) => {
      const path = segments.slice(0, i + 1).join("/");
      if (seen.has(path)) return;
      seen.add(path);
      rows.push({ kind: "dir", path, label: segment, depth: i });
    });
    rows.push({ kind: "file", name, label: segments[segments.length - 1], depth: segments.length - 1 });
  }
  return rows;
}

function setupMonaco(monaco: Monaco) {
  registerLightCompletions(monaco);
  monaco.languages.typescript.javascriptDefaults.setEagerModelSync(true);
  monaco.languages.typescript.typescriptDefaults.setEagerModelSync(true);
  monaco.editor.defineTheme("academy", {
    base: "vs-dark",
    inherit: true,
    rules: [
      { token: "comment", foreground: "7c7ca8", fontStyle: "italic" },
      { token: "keyword", foreground: "c084fc" },
      { token: "string", foreground: "86efac" },
      { token: "number", foreground: "fbbf24" },
    ],
    colors: {
      "editor.background": "#0b0b1c",
      "editor.lineHighlightBackground": "#ffffff0a",
      "editorLineNumber.foreground": "#4b4b74",
      "editorLineNumber.activeForeground": "#c4b5fd",
      "editorCursor.foreground": "#e879f9",
      "editor.selectionBackground": "#8b5cf655",
      "editorIndentGuide.background1": "#ffffff10",
      "editorGutter.background": "#0b0b1c",
    },
  });
  const libs = "declare var module: any; declare var exports: any; declare function require(name: string): any; declare function test(name: string, fn: () => unknown): void; declare function it(name: string, fn: () => unknown): void; declare function describe(name: string, fn: () => void): void; declare function expect(value: unknown): any;";
  monaco.languages.typescript.javascriptDefaults.addExtraLib(libs, "arena-globals.d.ts");
  monaco.languages.typescript.typescriptDefaults.addExtraLib(libs, "arena-globals.d.ts");
  monaco.languages.typescript.typescriptDefaults.setCompilerOptions({
    target: monaco.languages.typescript.ScriptTarget.ES2020,
    allowNonTsExtensions: true,
    module: monaco.languages.typescript.ModuleKind.CommonJS,
    strict: false,
  });
}

export function CodeLab({ content, onComplete, completing, stepId, expanded = false, onToggleExpanded }: PlayerProps<CodeContent> & {
  stepId: string;
  expanded?: boolean;
  onToggleExpanded?: () => void;
}) {
  const { toast } = useApp();
  const companion = useCompanion();
  const language = monacoLanguage(content.language);
  const runnable = isRunnableInBrowser(language);
  const storageKey = `arena-code-${stepId}`;
  const modelPath = useCallback((name: string) => `arena-lab:///${stepId}/${name}`, [stepId]);

  const [files, setFiles] = useState(() => content.files.map((f) => ({ ...f })));
  const filesRef = useRef(files);
  filesRef.current = files;
  const originalNames = useMemo(() => new Set(content.files.map((f) => f.name)), [content.files]);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newNameError, setNewNameError] = useState<string | null>(null);
  const [active, setActive] = useState(content.files.find((f) => !f.readOnly)?.name ?? content.files[0].name);
  const [panel, setPanel] = useState<Panel>("terminal");
  const [lines, setLines] = useState<Line[]>([{ kind: "muted", text: "Bienvenue dans le labo d'Arena ✨ — Ctrl+Entrée pour exécuter." }]);
  const [testResults, setTestResults] = useState<TestResult[] | null>(null);
  const [dirtySinceRun, setDirtySinceRun] = useState(true);
  const [running, setRunning] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [review, setReview] = useState<CodeReview | null>(null);
  const [hints, setHints] = useState(0);
  const [showSolution, setShowSolution] = useState(false);
  const [solutionUsed, setSolutionUsed] = useState(false);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const monacoRef = useRef<Monaco | null>(null);
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const expandedKeyRef = useRef<{ set: (value: boolean) => void } | null>(null);
  const toggleExpandedRef = useRef(onToggleExpanded);
  toggleExpandedRef.current = onToggleExpanded;
  const runRef = useRef<() => void>(() => undefined);
  const terminalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    expandedKeyRef.current?.set(expanded);
  }, [expanded]);

  const allTabs = useMemo(() => [...files.map((f) => f.name), ...(content.tests ? [TESTS_FILE] : [])], [files, content.tests]);
  const tree = useMemo(() => buildTree(allTabs), [allTabs]);
  const activeFile = active === TESTS_FILE ? { name: TESTS_FILE, content: content.tests ?? "", readOnly: true } : files.find((f) => f.name === active) ?? files[0];

  useEffect(() => {
    const t = setTimeout(() => {
      localStorage.setItem(storageKey, JSON.stringify(files.map(({ name, content: c }) => ({ name, content: c }))));
      localStorage.setItem(`${storageKey}-solution-used`, solutionUsed ? "1" : "0");
    }, 400);
    return () => clearTimeout(t);
  }, [files, storageKey, solutionUsed]);

  useEffect(() => {
    terminalRef.current?.scrollTo({ top: terminalRef.current.scrollHeight });
  }, [lines]);

  const print = useCallback((...newLines: Line[]) => setLines((l) => [...l, ...newLines].slice(-300)), []);

  const syncModels = useCallback((next: { name: string; content: string }[]) => {
    const monaco = monacoRef.current;
    if (!monaco) return;
    for (const f of next) monaco.editor.getModel(monaco.Uri.parse(modelPath(f.name)))?.setValue(f.content);
  }, [modelPath]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = JSON.parse(saved) as { name: string; content: string }[];
        const originals = content.files.map((f) => ({ ...f, content: f.readOnly ? f.content : parsed.find((p) => p.name === f.name)?.content ?? f.content }));
        const taken = new Set(content.files.map((f) => f.name));
        const extras = parsed
          .filter((p) => typeof p.name === "string" && typeof p.content === "string" && !taken.has(p.name) && p.name !== TESTS_FILE && isSafeFilePath(p.name) && p.name.length <= 80)
          .slice(0, Math.max(0, MAX_CODE_FILES - originals.length))
          .map((p) => ({ name: p.name, content: p.content.slice(0, 20000), readOnly: false }));
        const merged = [...originals, ...extras];
        setFiles(merged);
        setSolutionUsed(localStorage.getItem(`${storageKey}-solution-used`) === "1");
        syncModels(merged);
      }
    } catch {
      localStorage.removeItem(storageKey);
    }
  }, [storageKey, content.files, syncModels]);

  useEffect(() => () => {
    const monaco = monacoRef.current;
    if (!monaco) return;
    for (const name of [...filesRef.current.map((f) => f.name), TESTS_FILE]) {
      monaco.editor.getModel(monaco.Uri.parse(modelPath(name)))?.dispose();
    }
  }, [content.files, modelPath]);

  const applyMarkers = useCallback((r: CodeReview | null) => {
    const monaco = monacoRef.current;
    if (!monaco) return;
    for (const f of filesRef.current) {
      const model = monaco.editor.getModel(monaco.Uri.parse(modelPath(f.name)));
      if (!model) continue;
      const markers = (r?.lineComments ?? [])
        .filter((c) => c.file === f.name && c.line <= model.getLineCount())
        .map((c) => ({
          startLineNumber: c.line,
          endLineNumber: c.line,
          startColumn: 1,
          endColumn: model.getLineMaxColumn(c.line),
          message: `${companion.info.emoji} ${c.message}`,
          severity: c.severity === "error" ? monaco.MarkerSeverity.Error : c.severity === "warning" ? monaco.MarkerSeverity.Warning : monaco.MarkerSeverity.Info,
          source: "Revue IA",
        }));
      monaco.editor.setModelMarkers(model, "arena-review", markers);
    }
  }, [modelPath, companion.info.emoji]);

  async function runTests(): Promise<TestResult[] | null> {
    const outcome = await runInBrowser(files, content.tests);
    outcome.logs.forEach((l) => print({ kind: l.level === "error" ? "error" : l.level === "warn" ? "warn" : "log", text: l.text }));
    if (outcome.error) print({ kind: "error", text: `✖ ${outcome.error}` });
    if (content.tests) {
      outcome.tests.forEach((t) => print({ kind: t.passed ? "success" : "error", text: `${t.passed ? "✓" : "✗"} ${t.name}${t.error ? `\n    → ${t.error}` : ""}` }));
      const ok = outcome.tests.filter((t) => t.passed).length;
      const results = outcome.error && outcome.tests.length === 0 ? [{ name: "Exécution", passed: false, error: outcome.error }] : outcome.tests;
      print({ kind: ok === outcome.tests.length && !outcome.error && ok > 0 ? "success" : "info", text: `\nTests : ${ok} réussi(s), ${outcome.tests.length - ok} échoué(s) — ${outcome.durationMs} ms` });
      if (ok === outcome.tests.length && ok > 0 && !outcome.error) {
        print({ kind: "success", text: "🎉 Tous les tests passent ! Demande une revue à l'IA pour valider l'exercice." });
        play("correct");
      } else {
        play("wrong");
      }
      setTestResults(results);
      setDirtySinceRun(false);
      return results;
    }
    print({ kind: "muted", text: `\n[Terminé en ${outcome.durationMs} ms]` });
    setDirtySinceRun(false);
    return null;
  }

  async function run() {
    if (running) return;
    setRunning(true);
    setPanel("terminal");
    const entry = files.find((f) => !f.readOnly)?.name ?? files[0].name;
    try {
      if (runnable) {
        print({ kind: "cmd", text: content.tests ? "npm test" : `node ${entry}` });
        await runTests();
      } else {
        print({ kind: "cmd", text: (RUN_COMMANDS[language] ?? ((f: string) => `run ${f}`))(entry) }, { kind: "muted", text: "⏳ Exécution simulée par l'IA…" });
        const { result } = await api<{ result: SimulatedRun }>("/api/code/run", { method: "POST", json: { stepId, files: files.map(({ name, content: c }) => ({ name, content: c })) } });
        if (result.stdout) print({ kind: "log", text: result.stdout });
        if (result.stderr) print({ kind: "error", text: result.stderr });
        print({ kind: "muted", text: `[Processus terminé avec le code ${result.exitCode}]` });
        if (content.expectedOutput && result.stdout.trim() === content.expectedOutput.trim()) {
          print({ kind: "success", text: "🎉 La sortie correspond exactement à celle attendue ! Demande une revue IA pour valider." });
          play("correct");
        }
      }
    } catch (error) {
      print({ kind: "error", text: `✖ ${(error as Error).message}` });
    } finally {
      setRunning(false);
    }
  }
  runRef.current = run;

  async function requestReview() {
    if (reviewing) return;
    setReviewing(true);
    try {
      let results = testResults;
      if (runnable && content.tests && (dirtySinceRun || !results)) {
        print({ kind: "cmd", text: "npm test" });
        results = await runTests();
      }
      setPanel("review");
      const { review: r } = await api<{ review: CodeReview }>("/api/code/review", {
        method: "POST",
        json: { stepId, files: files.map(({ name, content: c }) => ({ name, content: c })), testResults: results ?? undefined },
      });
      setReview(r);
      applyMarkers(r);
      if (r.passed) {
        play("win");
        celebrate();
      } else {
        play("wrong");
      }
    } catch (error) {
      toast((error as Error).message, "error");
    } finally {
      setReviewing(false);
    }
  }

  function reset() {
    if (!window.confirm("Réinitialiser les fichiers à leur état de départ ?")) return;
    const initial = content.files.map((f) => ({ ...f }));
    const monaco = monacoRef.current;
    for (const f of files) if (!originalNames.has(f.name)) monaco?.editor.getModel(monaco.Uri.parse(modelPath(f.name)))?.dispose();
    setFiles(initial);
    if (!initial.some((f) => f.name === active)) setActive(initial.find((f) => !f.readOnly)?.name ?? initial[0].name);
    syncModels(initial);
    setReview(null);
    applyMarkers(null);
    setTestResults(null);
    setDirtySinceRun(true);
    print({ kind: "muted", text: "↺ Fichiers réinitialisés." });
  }

  function createFile() {
    const name = newName.trim().replace(/^\.\//, "");
    const error =
      !name ? "Donne un nom, par exemple src/utils.js"
      : name.length > 80 ? "80 caractères maximum"
      : !isSafeFilePath(name) ? "Lettres, chiffres, . _ - et / uniquement, sans dossier vide ni « .. »"
      : name === TESTS_FILE || files.some((f) => f.name === name) ? "Ce fichier existe déjà"
      : files.some((f) => f.name.startsWith(`${name}/`) || name.startsWith(`${f.name}/`)) ? "Ce nom entre en conflit avec un fichier ou un dossier"
      : files.length >= MAX_CODE_FILES ? `${MAX_CODE_FILES} fichiers maximum`
      : null;
    if (error) {
      setNewNameError(error);
      return;
    }
    setFiles((fs) => [...fs, { name, content: "", readOnly: false }]);
    setActive(name);
    setCreating(false);
    setNewName("");
    setNewNameError(null);
    setDirtySinceRun(true);
  }

  function deleteFile(name: string) {
    if (!window.confirm(`Supprimer ${name} ?`)) return;
    const monaco = monacoRef.current;
    monaco?.editor.getModel(monaco.Uri.parse(modelPath(name)))?.dispose();
    setFiles((fs) => fs.filter((f) => f.name !== name));
    if (active === name) setActive(content.files.find((f) => !f.readOnly)?.name ?? content.files[0].name);
    setDirtySinceRun(true);
  }

  function loadSolution() {
    const next = files.map((f) => ({ ...f, content: content.solution.find((s) => s.name === f.name)?.content ?? f.content }));
    setFiles(next);
    syncModels(next);
    setSolutionUsed(true);
    setShowSolution(false);
    setDirtySinceRun(true);
    print({ kind: "info", text: "👁 Solution chargée dans l'éditeur. Lance les tests pour l'étudier !" });
  }

  const onMount: OnMount = (editor, monaco) => {
    monacoRef.current = monaco;
    editorRef.current = editor;
    // Les modèles non ouverts permettent à TypeScript de résoudre les require() entre fichiers.
    for (const f of filesRef.current) {
      const uri = monaco.Uri.parse(modelPath(f.name));
      if (!monaco.editor.getModel(uri)) monaco.editor.createModel(f.content, languageForFile(f.name, language), uri);
    }
    expandedKeyRef.current = editor.createContextKey("arenaEditorExpanded", expanded);
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => runRef.current());
    editor.addCommand(
      monaco.KeyCode.Escape,
      () => toggleExpandedRef.current?.(),
      "arenaEditorExpanded && !suggestWidgetVisible && !findWidgetVisible && !parameterHintsVisible && !renameInputVisible && !inSnippetMode",
    );
    editor.onDidChangeCursorPosition((e) => setCursor({ line: e.position.lineNumber, column: e.position.column }));
  };

  const problems = review?.lineComments ?? [];
  const errorsCount = problems.filter((p) => p.severity === "error").length;
  const warningsCount = problems.filter((p) => p.severity === "warning").length;
  const finalScore = review ? (solutionUsed ? Math.min(review.score, 70) : review.score) : 0;

  return (
    <div className={clsx("grid", expanded ? "min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(240px,0.4fr)_minmax(0,1.7fr)] lg:grid-rows-[minmax(0,1fr)_auto]" : "gap-5 xl:grid-cols-[minmax(320px,0.85fr)_1.7fr]")}>
      {/* Mission */}
      <aside className={clsx("glass-strong flex min-w-0 flex-col overflow-hidden", expanded ? "max-h-64 lg:max-h-none" : "max-h-[50dvh] sm:max-h-[760px]")}>
        <div className="border-b border-white/5 bg-gradient-to-r from-emerald-500/15 to-cyan-500/10 px-5 py-4">
          <p className="text-xs font-bold tracking-widest text-emerald-300 uppercase">💻 Mission de code · {language}</p>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <Markdown>{content.mission}</Markdown>
          <div>
            <p className="mb-2 text-sm font-bold text-white">🎯 Objectifs</p>
            <ul className="space-y-1.5">
              {content.objectives.map((o) => (
                <li key={o} className="flex gap-2 text-sm text-white/75">
                  <CheckCircle2 size={16} className={clsx("mt-0.5 shrink-0", review?.passed ? "text-emerald-400" : "text-white/25")} />
                  {o}
                </li>
              ))}
            </ul>
          </div>
          {content.expectedOutput && (
            <div>
              <p className="mb-2 text-sm font-bold text-white">🖥️ Sortie attendue</p>
              <pre className="overflow-x-auto rounded-xl border border-white/10 bg-black/40 p-3 font-mono text-xs text-emerald-200">{content.expectedOutput}</pre>
            </div>
          )}
          <div>
            <p className="mb-2 text-sm font-bold text-white">💡 Indices ({hints}/{content.hints.length})</p>
            <div className="space-y-2">
              {content.hints.slice(0, hints).map((h, i) => (
                <motion.p key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-sm text-amber-100">
                  <strong>Indice {i + 1} :</strong> {h}
                </motion.p>
              ))}
              {hints < content.hints.length && (
                <button className="btn-ghost w-full border border-dashed border-white/10 text-sm" onClick={() => setHints((h) => h + 1)}>
                  <Lightbulb size={15} /> Débloquer un indice
                </button>
              )}
            </div>
          </div>
          <button className="btn-ghost w-full text-sm text-white/50" onClick={() => { setSolutionUsed(true); setShowSolution(true); }}>
            <Eye size={15} /> Voir la solution {solutionUsed ? "" : "(score plafonné à 70 %)"}
          </button>
        </div>
      </aside>

      {/* IDE */}
      <div className={clsx("dark-scope flex min-w-0 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0b0b1c] shadow-[0_30px_80px_-20px_rgb(0_0_0/0.9)]", expanded ? "h-[max(480px,85dvh)] sm:h-[760px] lg:h-full lg:min-h-0" : "h-[max(480px,80dvh)] sm:h-[760px]")}>
        <div className="flex min-h-10 shrink-0 flex-wrap items-center gap-2 border-b border-white/5 bg-[#12122a] px-3 py-1">
          <div className="hidden gap-1.5 sm:flex">
            <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
            <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
            <span className="h-3 w-3 rounded-full bg-[#28c840]" />
          </div>
          <p className="min-w-0 flex-1 truncate text-center text-xs text-white/50">
            {activeFile.name} — arena-lab — Visual Studio Code
          </p>
          <div className="flex gap-1">
            <button onClick={run} disabled={running} className="flex items-center gap-1.5 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50" title="Exécuter (Ctrl+Entrée)">
              <Play size={13} /> {running ? "…" : runnable && content.tests ? "Tests" : "Exécuter"}
            </button>
            <button onClick={requestReview} disabled={reviewing} className="flex items-center gap-1.5 rounded-md bg-violet-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:opacity-50">
              <Bot size={13} /> {reviewing ? "Analyse…" : "Revue IA"}
            </button>
            <button onClick={reset} className="rounded-md p-1.5 text-white/50 transition hover:bg-white/10 hover:text-white" title="Réinitialiser" aria-label="Réinitialiser">
              <RotateCcw size={14} />
            </button>
            {onToggleExpanded && (
              <button
                onClick={onToggleExpanded}
                className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-violet-400"
                title={expanded ? "Réduire l'éditeur (Échap)" : "Agrandir l'éditeur"}
                aria-label={expanded ? "Réduire l'éditeur" : "Agrandir l'éditeur"}
                aria-pressed={expanded}
              >
                {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                <span className="hidden sm:inline">{expanded ? "Réduire" : "Agrandir"}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex min-h-0 flex-1">
          <div className="hidden w-12 shrink-0 flex-col items-center gap-4 border-r border-white/5 bg-[#0e0e22] py-3 text-white/35 sm:flex">
            <Files size={22} className="text-white" />
            <Search size={20} />
            <GitBranch size={20} />
            <Bug size={20} />
            <Puzzle size={20} />
          </div>
          <div className="hidden w-52 shrink-0 flex-col border-r border-white/5 bg-[#0e0e22] md:flex">
            <div className="flex items-center justify-between px-4 pt-3 pb-2">
              <p className="text-[11px] font-semibold tracking-wider text-white/40">EXPLORATEUR</p>
              <button
                type="button"
                onClick={() => {
                  setCreating((c) => !c);
                  setNewNameError(null);
                }}
                disabled={files.length >= MAX_CODE_FILES}
                className="rounded p-1 text-white/50 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Nouveau fichier"
                aria-expanded={creating}
                title={files.length >= MAX_CODE_FILES ? `${MAX_CODE_FILES} fichiers maximum` : "Nouveau fichier"}
              >
                <FilePlus size={15} />
              </button>
            </div>
            <p className="flex items-center gap-1 px-3 py-1 text-xs font-bold text-white/70">
              <ChevronRight size={14} className="rotate-90" /> ARENA-LAB
            </p>
            {creating && (
              <form
                className="px-3 pt-1 pb-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  createFile();
                }}
              >
                <input
                  autoFocus
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value);
                    setNewNameError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.stopPropagation();
                      setCreating(false);
                    }
                  }}
                  placeholder="src/utils/math.js"
                  aria-label="Chemin du nouveau fichier"
                  aria-invalid={newNameError ? true : undefined}
                  className="w-full rounded border border-white/15 bg-[#0b0b1c] px-2 py-1 text-[13px] text-white outline-none placeholder:text-white/30 focus:border-violet-400"
                />
                {newNameError && <p role="alert" className="mt-1 text-[11px] leading-snug text-rose-300">{newNameError}</p>}
              </form>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto">
              {tree.map((row) =>
                row.kind === "dir" ? (
                  <p key={`dir:${row.path}`} className="flex items-center gap-1 py-1 pr-3 text-[13px] text-white/50" style={{ paddingLeft: 12 + row.depth * 12 }}>
                    <ChevronRight size={13} className="rotate-90" />
                    <span className="truncate">{row.label}</span>
                  </p>
                ) : (
                  <div key={row.name} className={clsx("group flex items-center", active === row.name ? "bg-violet-500/20 text-white" : "text-white/60 hover:bg-white/5")}>
                    <button onClick={() => setActive(row.name)} className="flex min-w-0 flex-1 items-center gap-2 py-1 pr-1 text-left text-[13px]" style={{ paddingLeft: 24 + row.depth * 12 }} title={row.name}>
                      <span className="text-xs">{fileIcon(row.name)}</span>
                      <span className="truncate">{row.label}</span>
                      {(row.name === TESTS_FILE || files.find((f) => f.name === row.name)?.readOnly) && <Lock size={11} className="ml-auto shrink-0 text-white/30" />}
                    </button>
                    {row.name !== TESTS_FILE && !originalNames.has(row.name) && (
                      <button
                        type="button"
                        onClick={() => deleteFile(row.name)}
                        className="mr-2 rounded p-1 text-white/40 hover:bg-white/10 hover:text-rose-300 focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100"
                        aria-label={`Supprimer ${row.name}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                ),
              )}
            </div>
          </div>

          <div className="flex min-w-0 flex-1 flex-col">
            <div className="flex h-9 shrink-0 overflow-x-auto border-b border-white/5 bg-[#0e0e22]">
              {allTabs.map((name) => (
                <button
                  key={name}
                  onClick={() => setActive(name)}
                  className={clsx("flex shrink-0 items-center gap-2 border-r border-white/5 px-4 text-[13px]", active === name ? "border-t-2 border-t-violet-400 bg-[#0b0b1c] text-white" : "text-white/45 hover:text-white/80")}
                >
                  <span className="text-xs">{fileIcon(name)}</span>
                  {name}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1">
              <Editor
                path={modelPath(activeFile.name)}
                language={activeFile.name === TESTS_FILE ? "javascript" : languageForFile(activeFile.name, language)}
                value={activeFile.content}
                theme="academy"
                beforeMount={setupMonaco}
                onMount={onMount}
                onChange={(value) => {
                  // Un changement de modele peut appeler le callback du fichier precedent.
                  const currentPath = editorRef.current?.getModel()?.uri.toString();
                  const expectedPath = monacoRef.current?.Uri.parse(modelPath(activeFile.name)).toString();
                  if (activeFile.readOnly || currentPath !== expectedPath) return;
                  setFiles((fs) => fs.map((f) => (f.name === activeFile.name ? { ...f, content: value ?? "" } : f)));
                  setDirtySinceRun(true);
                }}
                loading={<div className="grid h-full place-items-center text-sm text-white/40">Chargement de l&apos;éditeur…</div>}
                options={{
                  readOnly: activeFile.readOnly,
                  fontSize: 14,
                  fontFamily: "'JetBrains Mono', 'Cascadia Code', Consolas, monospace",
                  fontLigatures: false,
                  minimap: { enabled: false },
                  scrollBeyondLastLine: false,
                  smoothScrolling: true,
                  cursorBlinking: "smooth",
                  cursorSmoothCaretAnimation: "on",
                  padding: { top: 14 },
                  automaticLayout: true,
                  tabSize: language === "python" ? 4 : 2,
                  bracketPairColorization: { enabled: true },
                  renderLineHighlight: "all",
                  wordBasedSuggestions: "allDocuments",
                }}
              />
            </div>

            <div className="flex h-44 shrink-0 flex-col border-t border-white/10 bg-[#09091a] sm:h-56">
              <div className="flex h-9 shrink-0 items-center gap-1 overflow-x-auto px-3 text-[11px] font-semibold tracking-wide">
                {(
                  [
                    ["terminal", "TERMINAL", <TerminalIcon key="t" size={13} />],
                    ["problems", `PROBLÈMES${problems.length ? ` (${problems.length})` : ""}`, <TriangleAlert key="p" size={13} />],
                    ["review", "REVUE IA", <Sparkles key="r" size={13} />],
                  ] as const
                ).map(([id, label, icon]) => (
                  <button key={id} onClick={() => setPanel(id)} className={clsx("flex shrink-0 items-center gap-1.5 rounded px-2 py-1", panel === id ? "border-b-2 border-violet-400 text-white" : "text-white/45 hover:text-white/80")}>
                    {icon} {label}
                  </button>
                ))}
              </div>
              <div ref={terminalRef} className="min-h-0 flex-1 overflow-y-auto px-4 pb-3 font-mono text-[13px] leading-relaxed">
                {panel === "terminal" &&
                  lines.map((l, i) => (
                    <pre
                      key={i}
                      className={clsx(
                        "whitespace-pre-wrap",
                        l.kind === "cmd" && "mt-2 text-cyan-300",
                        l.kind === "error" && "text-rose-300",
                        l.kind === "warn" && "text-amber-300",
                        l.kind === "success" && "text-emerald-300",
                        l.kind === "info" && "text-violet-200",
                        l.kind === "muted" && "text-white/35",
                        l.kind === "log" && "text-white/85",
                      )}
                    >
                      {l.kind === "cmd" ? `➜ arena-lab $ ${l.text}` : l.text}
                    </pre>
                  ))}
                {panel === "problems" &&
                  (problems.length === 0 ? (
                    <p className="pt-2 font-sans text-white/40">Aucun problème détecté pour l&apos;instant. Lance une revue IA !</p>
                  ) : (
                    problems.map((p, i) => (
                      <button
                        key={i}
                        onClick={() => setActive(p.file)}
                        className="flex w-full items-start gap-2 rounded px-1 py-1 text-left font-sans text-[13px] hover:bg-white/5"
                      >
                        {p.severity === "error" ? <XCircle size={15} className="mt-0.5 shrink-0 text-rose-400" /> : p.severity === "warning" ? <TriangleAlert size={15} className="mt-0.5 shrink-0 text-amber-400" /> : <Lightbulb size={15} className="mt-0.5 shrink-0 text-sky-400" />}
                        <span className="text-white/80">{p.message}</span>
                        <span className="ml-auto shrink-0 text-white/35">
                          {p.file}:{p.line}
                        </span>
                      </button>
                    ))
                  ))}
                {panel === "review" && (
                  <div className="pt-1 font-sans">
                    {reviewing && <p className="animate-pulse text-violet-200">{companion.info.emoji} {companion.name} relit ton code ligne par ligne…</p>}
                    {!reviewing && !review && <p className="text-white/40">Clique sur « Revue IA » pour obtenir un retour détaillé sur ton code.</p>}
                    {!reviewing && review && (
                      <div className="space-y-3 text-sm">
                        <div className="flex items-center gap-3">
                          <span className={clsx("grid h-12 w-12 place-items-center rounded-full font-display text-base font-bold", review.passed ? "bg-emerald-500/20 text-emerald-200" : "bg-amber-500/20 text-amber-200")}>{review.score}</span>
                          <div>
                            <p className="font-display text-base font-bold text-white">{review.headline}</p>
                            <p className={review.passed ? "text-emerald-300" : "text-amber-300"}>{review.passed ? "✅ Exercice réussi" : "🔧 Encore quelques ajustements"}</p>
                          </div>
                        </div>
                        <Markdown className="text-sm">{review.summary}</Markdown>
                        {review.strengths.length > 0 && <p className="text-emerald-200">👍 {review.strengths.join(" · ")}</p>}
                        {review.improvements.length > 0 && <p className="text-amber-200">🔧 {review.improvements.join(" · ")}</p>}
                        {review.nextHint && <p className="rounded-lg bg-violet-500/10 p-2 text-violet-100">💡 {review.nextHint}</p>}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="flex h-6 shrink-0 items-center gap-4 bg-gradient-to-r from-violet-700 to-fuchsia-700 px-3 text-[11px] text-white/90">
          <span className="flex items-center gap-1">
            <GitBranch size={12} /> main
          </span>
          <span className="flex items-center gap-1">
            <XCircle size={12} /> {errorsCount} <TriangleAlert size={12} /> {warningsCount}
          </span>
          {testResults && (
            <span>
              🧪 {testResults.filter((t) => t.passed).length}/{testResults.length}
            </span>
          )}
          <span className="ml-auto">
            Ln {cursor.line}, Col {cursor.column}
          </span>
          <span>{language}</span>
          <span className="hidden sm:inline">{companion.info.emoji} {companion.name} IA</span>
        </div>
      </div>

      <AnimatePresence>
        {review?.passed && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={clsx("glass flex flex-col items-center justify-between gap-4 border-emerald-400/30 p-5 sm:flex-row", expanded ? "lg:col-span-2" : "xl:col-span-2")}>
            <p className="font-display text-lg font-bold">
              🎉 Exercice validé par l&apos;IA avec {finalScore}/100 {solutionUsed && <span className="text-sm text-white/50">(solution consultée)</span>}
            </p>
            <button className="btn-success" onClick={() => onComplete(finalScore, 100)} disabled={completing}>
              <Sparkles size={18} /> {completing ? "Enregistrement…" : "Valider l'exercice"}
            </button>
          </motion.div>
        )}
        {!review?.passed && solutionUsed && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={clsx("flex justify-end", expanded ? "lg:col-span-2" : "xl:col-span-2")}>
            <button className="btn-secondary text-sm" onClick={() => onComplete(70, 100)} disabled={completing}>
              Continuer avec la solution (70 %)
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showSolution && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[80] grid place-items-center bg-black/70 p-4 backdrop-blur" onClick={() => setShowSolution(false)}>
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} className="glass-strong max-h-[85vh] w-full max-w-3xl overflow-y-auto p-6" role="dialog" aria-label="La solution" onClick={(e) => e.stopPropagation()}>
              <h3 className="font-display text-2xl font-bold">👁 La solution</h3>
              <p className="mt-1 text-sm text-white/55">Prends le temps de la comprendre ligne par ligne. Consulter la solution plafonne ton score à 70 %.</p>
              {content.solution.map((f) => (
                <div key={f.name} className="mt-4">
                  <p className="mb-1 text-xs font-semibold text-white/60">{f.name}</p>
                  <Markdown>{"```" + language + "\n" + f.content + "\n```"}</Markdown>
                </div>
              ))}
              <div className="mt-6 flex justify-end gap-3">
                <button className="btn-secondary" onClick={() => setShowSolution(false)}>
                  Je réessaie seul·e 💪
                </button>
                <button className="btn-primary" onClick={loadSolution}>
                  Charger dans l&apos;éditeur
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
