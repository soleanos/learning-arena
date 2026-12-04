import type { Monaco } from "@monaco-editor/react";

type Snippet = [label: string, body: string];

interface LanguageHints {
  keywords: string[];
  snippets: Snippet[];
}

/* Monaco n'a un vrai service de langage que pour JS/TS/JSON/CSS/HTML : pour les autres langages, on propose mots-clés et extraits courants. */
const HINTS: Record<string, LanguageHints> = {
  python: {
    keywords: ["def", "class", "return", "import", "from", "as", "if", "elif", "else", "for", "while", "in", "not", "and", "or", "try", "except", "finally", "raise", "with", "lambda", "yield", "pass", "break", "continue", "None", "True", "False", "print", "len", "range", "enumerate", "zip", "sorted", "isinstance", "open", "self"],
    snippets: [
      ["def", "def ${1:name}(${2:args}):\n\t${0:pass}"],
      ["class", "class ${1:Name}:\n\tdef __init__(self${2:, args}):\n\t\t${0:pass}"],
      ["for", "for ${1:item} in ${2:items}:\n\t${0:pass}"],
      ["if __name__", 'if __name__ == "__main__":\n\t${0:main()}'],
      ["try", "try:\n\t${1:pass}\nexcept ${2:Exception} as ${3:e}:\n\t${0:raise}"],
    ],
  },
  java: {
    keywords: ["public", "private", "protected", "static", "final", "class", "interface", "enum", "extends", "implements", "new", "return", "void", "int", "long", "double", "boolean", "String", "List", "Map", "Optional", "if", "else", "for", "while", "switch", "case", "try", "catch", "finally", "throw", "throws", "this", "super", "import", "package", "null", "true", "false"],
    snippets: [
      ["main", "public static void main(String[] args) {\n\t${0}\n}"],
      ["sout", "System.out.println(${0});"],
      ["fori", "for (int ${1:i} = 0; ${1:i} < ${2:n}; ${1:i}++) {\n\t${0}\n}"],
      ["class", "public class ${1:Name} {\n\t${0}\n}"],
    ],
  },
  csharp: {
    keywords: ["public", "private", "protected", "internal", "static", "readonly", "class", "struct", "interface", "enum", "namespace", "using", "new", "return", "void", "int", "long", "double", "bool", "string", "var", "async", "await", "Task", "List", "Dictionary", "if", "else", "for", "foreach", "while", "switch", "case", "try", "catch", "finally", "throw", "this", "base", "null", "true", "false"],
    snippets: [
      ["cw", "Console.WriteLine(${0});"],
      ["prop", "public ${1:int} ${2:Name} { get; set; }"],
      ["foreach", "foreach (var ${1:item} in ${2:items})\n{\n\t${0}\n}"],
      ["class", "public class ${1:Name}\n{\n\t${0}\n}"],
    ],
  },
  go: {
    keywords: ["package", "import", "func", "return", "var", "const", "type", "struct", "interface", "map", "chan", "go", "defer", "select", "range", "if", "else", "for", "switch", "case", "default", "break", "continue", "nil", "true", "false", "string", "int", "float64", "bool", "error", "fmt", "make", "append", "len"],
    snippets: [
      ["func", "func ${1:name}(${2:args}) ${3:error} {\n\t${0}\n}"],
      ["main", "func main() {\n\t${0}\n}"],
      ["iferr", "if err != nil {\n\treturn ${0:err}\n}"],
      ["forr", "for ${1:i}, ${2:v} := range ${3:items} {\n\t${0}\n}"],
      ["struct", "type ${1:Name} struct {\n\t${0}\n}"],
    ],
  },
  rust: {
    keywords: ["fn", "let", "mut", "const", "static", "struct", "enum", "impl", "trait", "use", "mod", "pub", "match", "if", "else", "for", "while", "loop", "in", "return", "self", "Self", "Some", "None", "Ok", "Err", "Result", "Option", "Vec", "String", "Box", "println!", "format!", "vec!", "panic!"],
    snippets: [
      ["fn", "fn ${1:name}(${2:args}) -> ${3:()} {\n\t${0}\n}"],
      ["main", "fn main() {\n\t${0}\n}"],
      ["struct", "struct ${1:Name} {\n\t${0}\n}"],
      ["impl", "impl ${1:Name} {\n\t${0}\n}"],
      ["match", "match ${1:value} {\n\t${2:pattern} => ${0},\n\t_ => {}\n}"],
    ],
  },
  sql: {
    keywords: ["SELECT", "FROM", "WHERE", "JOIN", "LEFT JOIN", "INNER JOIN", "ON", "GROUP BY", "ORDER BY", "HAVING", "LIMIT", "INSERT INTO", "VALUES", "UPDATE", "SET", "DELETE", "CREATE TABLE", "ALTER TABLE", "DROP TABLE", "PRIMARY KEY", "FOREIGN KEY", "REFERENCES", "DISTINCT", "COUNT", "SUM", "AVG", "MIN", "MAX", "AS", "AND", "OR", "NOT", "NULL", "IN", "LIKE", "BETWEEN", "UNION", "WITH"],
    snippets: [
      ["sel", "SELECT ${1:*}\nFROM ${2:table}\nWHERE ${0:condition};"],
      ["join", "JOIN ${1:table} ON ${2:a.id} = ${3:b.a_id}"],
      ["ins", "INSERT INTO ${1:table} (${2:columns})\nVALUES (${0:values});"],
      ["create", "CREATE TABLE ${1:name} (\n\tid SERIAL PRIMARY KEY,\n\t${0}\n);"],
    ],
  },
  shell: {
    keywords: ["if", "then", "else", "elif", "fi", "for", "in", "do", "done", "while", "case", "esac", "function", "return", "exit", "echo", "export", "local", "read", "set", "cd", "ls", "grep", "sed", "awk", "cat", "curl", "chmod", "mkdir", "test"],
    snippets: [
      ["shebang", "#!/usr/bin/env bash\nset -euo pipefail\n"],
      ["if", "if [[ ${1:condition} ]]; then\n\t${0}\nfi"],
      ["for", "for ${1:item} in ${2:items}; do\n\t${0}\ndone"],
      ["func", "${1:name}() {\n\t${0}\n}"],
    ],
  },
};

let registered = false;

export function registerLightCompletions(monaco: Monaco) {
  if (registered) return;
  registered = true;
  for (const [language, hints] of Object.entries(HINTS)) {
    monaco.languages.registerCompletionItemProvider(language, {
      provideCompletionItems(model, position) {
        const word = model.getWordUntilPosition(position);
        const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
        return {
          suggestions: [
            ...hints.snippets.map(([label, body]) => ({
              label,
              kind: monaco.languages.CompletionItemKind.Snippet,
              insertText: body,
              insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              detail: "Extrait",
              range,
            })),
            ...hints.keywords.map((label) => ({ label, kind: monaco.languages.CompletionItemKind.Keyword, insertText: label, range })),
          ],
        };
      },
    });
  }
}
