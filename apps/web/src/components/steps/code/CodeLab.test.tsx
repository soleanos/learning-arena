import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { CodeContent } from "@arena/domain/schemas";
import { CodeLab } from "./CodeLab";

const state = vi.hoisted(() => ({
  expanded: false,
  commands: [] as { key: number; run: () => void; context?: string }[],
}));

vi.mock("@monaco-editor/react", () => ({
  loader: { config: vi.fn() },
  default: ({ onMount }: { onMount: (editor: object, monaco: object) => void }) => {
    onMount({
      createContextKey: (_name: string, value: boolean) => {
        state.expanded = value;
        return { set: (next: boolean) => { state.expanded = next; } };
      },
      addCommand: (key: number, run: () => void, context?: string) => state.commands.push({ key, run, context }),
      onDidChangeCursorPosition: vi.fn(),
    }, {
      KeyMod: { CtrlCmd: 2048 },
      KeyCode: { Enter: 3, Escape: 9 },
      Uri: { parse: (value: string) => value },
      editor: { getModel: () => null, createModel: vi.fn() },
    });
    return null;
  },
}));
vi.mock("@/components/Providers", () => ({ useApp: () => ({ toast: vi.fn() }) }));
vi.mock("@/components/companions/useCompanion", () => ({ useCompanion: () => ({ name: "Lumi", info: { emoji: "🦉" } }) }));
vi.mock("@/components/Markdown", () => ({ Markdown: () => null }));
vi.mock("@/lib/client/api", () => ({ api: vi.fn() }));
vi.mock("@/lib/client/confetti", () => ({ celebrate: vi.fn() }));
vi.mock("@/lib/client/sound", () => ({ play: vi.fn() }));
vi.mock("@/lib/paths", () => ({ appPath: (path: string) => path }));
vi.mock("@/components/steps/code/runner", () => ({ isRunnableInBrowser: () => true, runInBrowser: vi.fn() }));
vi.mock("@/components/steps/code/completions", () => ({ registerLightCompletions: vi.fn() }));

const content: CodeContent = {
  language: "javascript",
  mission: "Completer la fonction pour additionner deux nombres.",
  objectives: ["Retourner la somme"],
  files: [{ name: "sum.js", content: "function sum(a, b) { return 0; }", readOnly: false }],
  tests: null,
  hints: ["Utiliser une addition"],
  solution: [{ name: "sum.js", content: "function sum(a, b) { return a + b; }", readOnly: false }],
  expectedOutput: null,
};

beforeEach(() => {
  state.expanded = false;
  state.commands = [];
});

describe("mode agrandi de l'editeur", () => {
  it("permet de quitter depuis Monaco avec Echap", () => {
    const toggle = vi.fn();
    const html = renderToStaticMarkup(
      <CodeLab content={content} stepId="step" onComplete={vi.fn()} completing={false} expanded onToggleExpanded={toggle} />,
    );

    expect(html).toContain('aria-label="Réduire l&#x27;éditeur"');
    expect(state.expanded).toBe(true);
    const escape = state.commands.find((command) => command.key === 9)!;
    expect(escape.context).toContain("arenaEditorExpanded");
    expect(escape.context).toContain("!suggestWidgetVisible");
    expect(escape.context).toContain("!findWidgetVisible");
    escape.run();
    expect(toggle).toHaveBeenCalledOnce();
  });

  it("garde le mode normal par defaut et ne propose pas d'action sans gestionnaire", () => {
    const html = renderToStaticMarkup(
      <CodeLab content={content} stepId="step" onComplete={vi.fn()} completing={false} />,
    );

    expect(state.expanded).toBe(false);
    expect(html).not.toContain('aria-label="Réduire');
    expect(html).not.toContain('aria-label="Agrandir');
  });
});
