// Copie les fichiers AMD de Monaco dans public/ pour servir l'éditeur sans CDN (réseaux d'entreprise, Docker offline).
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
// Résolution via Node : monaco-editor peut être hoisté à la racine du monorepo (npm workspaces).
const require = createRequire(import.meta.url);
let source = "";
try {
  source = join(dirname(require.resolve("monaco-editor/package.json")), "min", "vs");
} catch {
  /* paquet absent : avertissement ci-dessous */
}
const target = join(root, "public", "monaco", "vs");

if (!source || !existsSync(source)) {
  console.warn("[copy-monaco] monaco-editor/min/vs introuvable, copie ignorée.");
  process.exit(0);
}

rmSync(target, { recursive: true, force: true });
mkdirSync(dirname(target), { recursive: true });
cpSync(source, target, { recursive: true });
console.log("[copy-monaco] Monaco copié dans public/monaco/vs");
