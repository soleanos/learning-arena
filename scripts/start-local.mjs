import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

/*
 * Lancement local en une commande : API (Fastify) + front (Next.js), sans Docker.
 *   node scripts/start-local.mjs        → build optimisé puis démarrage
 *   node scripts/start-local.mjs --dev  → rechargement à chaud (tsx watch + next dev)
 * Le navigateur ne parle qu'au front (PORT, 3000 par défaut) qui relaie /api/* vers l'API (API_PORT, 3001, boucle locale).
 */

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const apiDir = resolve(root, "apps", "api");
const webDir = resolve(root, "apps", "web");
// Windows : npm est un script .cmd, lancé via cmd.exe sans `shell: true` (arguments fixes, pas d'interpolation).
const npmCommand = (args) =>
  process.platform === "win32" ? [process.env.ComSpec ?? "cmd.exe", ["/d", "/s", "/c", "npm", ...args]] : ["npm", args];
const dev = process.argv.includes("--dev");

const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 20 || (major === 20 && minor < 19)) {
  console.error("Arena requiert Node.js 20.19 ou supérieur.");
  process.exit(1);
}

// .env.local puis .env (racine) ; les variables déjà présentes dans l'environnement restent prioritaires.
for (const name of [".env.local", ".env"]) {
  const file = resolve(root, name);
  if (existsSync(file)) process.loadEnvFile(file);
}

function run(command, args, options) {
  return spawn(command, args, { stdio: "inherit", ...options });
}

function wait(child) {
  return new Promise((resolveRun, reject) => {
    child.once("error", reject);
    child.once("exit", (code, signal) => resolveRun(signal ? 1 : (code ?? 1)));
  });
}

const runNpm = (args, env = process.env) => wait(run(...npmCommand(args), { cwd: root, env }));

if (!existsSync(resolve(root, "node_modules", "next")) || !existsSync(resolve(root, "node_modules", "fastify"))) {
  console.log("Installation des dépendances Arena…");
  const code = await runNpm(["ci", "--no-audit", "--no-fund"]);
  if (code !== 0) process.exit(code);
}

const env = { ...process.env };
env.NEXT_TELEMETRY_DISABLED ??= "1";
const host = env.HOSTNAME || "127.0.0.1";
const webPort = env.PORT || "3000";
const apiPort = env.API_PORT || "3001";
// L'API n'est jamais exposée directement en local : seul le front y accède.
env.API_HOST ||= "127.0.0.1";
env.API_PORT = apiPort;
env.API_INTERNAL_URL ||= `http://127.0.0.1:${apiPort}`;
env.PUBLIC_URL ||= `http://${host === "127.0.0.1" ? "localhost" : host}:${webPort}${env.NEXT_PUBLIC_BASE_PATH || ""}`;
const mode = env.LLM_MODE || (env.LITELLM_BASE_URL ? "litellm" : "mock");
const store = env.STORE_MODE || (env.DATABASE_URL ? "postgres" : env.MONGODB_URI ? "mongodb" : "pglite");
const loopback = ["127.0.0.1", "localhost", "::1", "[::1]"].includes(host.toLowerCase());
// Le bouton « administrateur de démo » n'est proposé que si le serveur public écoute sur la boucle locale.
env.ARENA_LISTEN_HOST = host;
if (loopback) env.DEMO_ADMIN ??= "true";

console.log(`Arena locale : http://${host}:${webPort}${env.NEXT_PUBLIC_BASE_PATH || ""}/  (API : ${env.API_INTERNAL_URL})`);
console.log(`IA=${mode} · Stockage=${store}${store === "mongodb" && env.MONGODB_TRANSACTIONS === "false" ? " (sans replica set)" : ""}`);
if (loopback && env.DEMO_ADMIN === "true" && ["pglite", "memory"].includes(store)) {
  console.log("Mode admin de démo disponible : Profil → « Passer administrateur » (poste local uniquement).");
}
if (store === "pglite") console.log(`Les données PGlite restent dans ${env.PGLITE_DATA_DIR || "~/.arena/pglite"}.`);

const nextBin = resolve(root, "node_modules", "next", "dist", "bin", "next");
const tsupBin = resolve(root, "node_modules", "tsup", "dist", "cli-default.js");
const tsxCli = resolve(root, "node_modules", "tsx", "dist", "cli.mjs");

if (!dev) {
  console.log("Préparation de la version optimisée (API puis front)…");
  const apiCode = await wait(run(process.execPath, [tsupBin], { cwd: apiDir, env }));
  if (apiCode !== 0) process.exit(apiCode);
  const webCode = await wait(run(process.execPath, [nextBin, "build"], { cwd: webDir, env }));
  if (webCode !== 0) process.exit(webCode);
}

const children = [];
let stopping = false;
function stopAll(code) {
  if (stopping) return;
  stopping = true;
  for (const child of children) if (child.exitCode === null) child.kill("SIGTERM");
  setTimeout(() => process.exit(code), 3_000).unref();
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stopAll(0));

function start(name, args, cwd) {
  const child = run(process.execPath, args, { cwd, env });
  children.push(child);
  wait(child).then((code) => {
    if (!stopping) console.error(`[arena] ${name} arrêté (code ${code}), arrêt de l'application.`);
    stopAll(code);
  });
  return child;
}

async function waitForApi(timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline && !stopping) {
    try {
      const res = await fetch(`${env.API_INTERNAL_URL}/api/health`, { signal: AbortSignal.timeout(2_000) });
      if (res.ok && (await res.json()).status === "ok") return true;
    } catch {
      // API pas encore prête
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

start("API", dev ? [tsxCli, "watch", "--clear-screen=false", "src/main.ts"] : ["dist/main.js"], apiDir);
if (!(await waitForApi())) {
  console.error("[arena] API indisponible ou base non prête, démarrage annulé.");
  stopAll(1);
} else {
  start("Front", [nextBin, dev ? "dev" : "start", "--hostname", host, "--port", webPort], webDir);
  console.log("Ctrl+C pour arrêter.");
}
