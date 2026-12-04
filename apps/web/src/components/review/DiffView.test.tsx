import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DiffView } from "./DiffView";

vi.mock("@/components/Markdown", () => ({ Markdown: () => null }));
vi.mock("@/lib/client/labels", () => ({ CATEGORY_META: {}, SEVERITY_META: {} }));
vi.mock("@/components/review/CommentComposer", () => ({ CommentComposer: () => null }));
vi.mock("@/components/review/diff", async () => import("./diff"));

describe("affichage du code dans le dojo", () => {
  it("affiche toutes les lignes et la fin d'une longue instruction sans la tronquer", () => {
    const code = `  return "${"x".repeat(450)}THE_END";`;
    const html = renderToStaticMarkup(
      <DiffView
        files={[{
          path: "src/calculate.js",
          language: "javascript",
          startLine: 12,
          lines: [
            { t: "ctx", c: "function calculate() {" },
            { t: "del", c: '  return "old";' },
            { t: "add", c: code },
            { t: "ctx", c: "}" },
          ],
        }]}
        comments={[]}
        editable={false}
      />,
    );
    const renderedCode = [...html.matchAll(/<code[^>]*>([\s\S]*?)<\/code>/g)].map((match) => match[1].replace(/<[^>]+>/g, "").replace(/&quot;/g, '"'));
    expect(renderedCode).toEqual(["function calculate() {", '  return "old";', code, "}"]);
  });
});
