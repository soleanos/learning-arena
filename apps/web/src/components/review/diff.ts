import hljs from "highlight.js/lib/common";

export interface DiffLine {
  t: "ctx" | "add" | "del";
  c: string;
}

/** Numéros de ligne (ancien / nouveau fichier) façon GitLab. */
export function lineNumbers(lines: DiffLine[], startLine: number): { old: number | null; new: number | null }[] {
  let o = startLine;
  let n = startLine;
  return lines.map((l) => {
    if (l.t === "add") return { old: null, new: n++ };
    if (l.t === "del") return { old: o++, new: null };
    return { old: o++, new: n++ };
  });
}

const ALIASES: Record<string, string> = { js: "javascript", ts: "typescript", py: "python", "c#": "csharp", cs: "csharp", kt: "kotlin", golang: "go" };

export function highlight(code: string, language: string): string {
  const lang = ALIASES[language.toLowerCase()] ?? language.toLowerCase();
  if (hljs.getLanguage(lang)) {
    try {
      return hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
    } catch {
      // repli sur le texte brut échappé ci-dessous
    }
  }
  return code.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export function fileStats(lines: DiffLine[]) {
  return { added: lines.filter((l) => l.t === "add").length, removed: lines.filter((l) => l.t === "del").length };
}
