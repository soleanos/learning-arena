const vscode = require("vscode");
const http = require("node:http");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const CONFIG_DIR = path.join(os.homedir(), ".arena");
const CONFIG_FILE = path.join(CONFIG_DIR, "copilot-bridge.json");
const MAX_BODY_BYTES = 1_000_000;
const MAX_OUTPUT_TOKENS = 4096;
let server;
let activeToken;
let status;

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(body);
}

function authorized(req) {
  const supplied = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!activeToken || supplied.length !== activeToken.length) return false;
  return crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(activeToken));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    let bytes = 0;
    let tooLarge = false;
    req.setEncoding("utf8");
    req.on("data", (part) => {
      if (tooLarge) return;
      bytes += Buffer.byteLength(part);
      if (bytes > MAX_BODY_BYTES) {
        tooLarge = true;
        reject(Object.assign(new Error("Request body too large"), { status: 413 }));
        return;
      }
      body += part;
    });
    req.on("end", () => {
      if (tooLarge) return;
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(Object.assign(new Error("Invalid JSON"), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function toVscodeMessages(messages) {
  const result = [];
  for (const message of messages) {
    if (!message || typeof message.content !== "string") continue;
    const content = message.role === "system" ? `Instructions:\n${message.content}` : message.content;
    const previous = result[result.length - 1];
    if (previous?.role === message.role) {
      previous.content += `\n\n${content}`;
    } else {
      result.push({ role: message.role, content });
    }
  }
  return result.map((message) => message.role === "assistant"
    ? vscode.LanguageModelChatMessage.Assistant(message.content)
    : vscode.LanguageModelChatMessage.User(message.content));
}

async function selectModel(requested) {
  const models = await vscode.lm.selectChatModels({ vendor: "copilot" });
  if (!models.length) throw new Error("Aucun modèle Copilot disponible. Vérifiez votre connexion et votre abonnement GitHub Copilot.");
  const normalized = String(requested || "").toLowerCase();
  return models.find((m) => [m.id, m.family, m.name].some((v) => String(v || "").toLowerCase() === normalized)) || models[0];
}

async function handleCompletion(req, res) {
  if (!authorized(req)) return sendJson(res, 401, { error: { message: "Unauthorized" } });
  if (req.method !== "POST" || req.headers["content-type"]?.split(";")[0] !== "application/json") {
    return sendJson(res, 415, { error: { message: "Expected application/json" } });
  }

  let body;
  try {
    body = await readJson(req);
  } catch (error) {
    return sendJson(res, error.status || 400, { error: { message: error.message } });
  }
  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 40) {
    return sendJson(res, 400, { error: { message: "messages must contain between 1 and 40 entries" } });
  }

  const abort = new vscode.CancellationTokenSource();
  req.on("aborted", () => abort.cancel());
  res.on("close", () => { if (!res.writableEnded) abort.cancel(); });
  try {
    const model = await selectModel(body.model);
    const messages = toVscodeMessages(body.messages);
    const maxOutputTokens = Math.max(64, Math.min(MAX_OUTPUT_TOKENS, Number(body.max_tokens) || 2048));
    const response = await model.sendRequest(messages, {
      maxOutputTokens,
      ...(Number.isFinite(body.temperature) ? { temperature: Math.max(0, Math.min(1, body.temperature)) } : {}),
    }, abort.token);
    const id = `chatcmpl-arena-${crypto.randomUUID()}`;
    let content = "";

    if (body.stream === true) {
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
        "X-Content-Type-Options": "nosniff",
      });
      for await (const fragment of response.text) {
        if (abort.token.isCancellationRequested) break;
        content += fragment;
        res.write(`data: ${JSON.stringify({ id, object: "chat.completion.chunk", choices: [{ index: 0, delta: { content: fragment }, finish_reason: null }] })}\n\n`);
      }
      if (!res.destroyed) {
        res.write(`data: ${JSON.stringify({ id, object: "chat.completion.chunk", choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\n`);
        res.end("data: [DONE]\n\n");
      }
    } else {
      for await (const fragment of response.text) {
        if (abort.token.isCancellationRequested) break;
        content += fragment;
      }
      if (!res.destroyed) sendJson(res, 200, {
        id,
        object: "chat.completion",
        created: Math.floor(Date.now() / 1000),
        model: model.id,
        choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
        // Absence de usage : Arena estime les tokens au lieu d'enregistrer un zéro.
      });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Copilot request failed";
    if (!res.headersSent) sendJson(res, 502, { error: { message } });
    else if (!res.destroyed) res.end(`data: ${JSON.stringify({ error: { message } })}\n\n`);
    status?.setText("$(warning) Arena Copilot: erreur");
    console.error(`[arena-copilot-bridge] ${message}`);
  } finally {
    abort.dispose();
  }
}

async function start(context) {
  if (server) return;
  status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 20);
  status.text = "$(sync~spin) Arena Copilot: autorisation…";
  status.show();

  try {
    const models = await vscode.lm.selectChatModels({ vendor: "copilot" });
    if (!models.length) throw new Error("Aucun modèle Copilot disponible.");

    activeToken = crypto.randomBytes(32).toString("hex");
    server = http.createServer((req, res) => {
      if (req.socket.remoteAddress !== "127.0.0.1" && req.socket.remoteAddress !== "::1" && req.socket.remoteAddress !== "::ffff:127.0.0.1") {
        return sendJson(res, 403, { error: { message: "Loopback only" } });
      }
      if (req.url === "/health" && req.method === "GET") return sendJson(res, 200, { status: "ok", provider: "vscode-copilot" });
      if (req.url === "/v1/chat/completions") return void handleCompletion(req, res);
      if (req.url === "/v1/models" && req.method === "GET") {
        if (!authorized(req)) return sendJson(res, 401, { error: { message: "Unauthorized" } });
        return sendJson(res, 200, { object: "list", data: models.map((m) => ({ id: m.id, object: "model", owned_by: "github-copilot" })) });
      }
      return sendJson(res, 404, { error: { message: "Not found" } });
    });

    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
    fs.writeFileSync(CONFIG_FILE, JSON.stringify({ port: address.port, token: activeToken, startedAt: new Date().toISOString() }, null, 2), { mode: 0o600 });
    status.text = "$(hubot) Arena Copilot: connecté";
    status.tooltip = "Serveur loopback authentifié · cliquer pour arrêter";
    status.command = "arenaCopilotBridge.stop";
    context.subscriptions.push({ dispose: stop });
    vscode.window.showInformationMessage("Pont Arena ↔ GitHub Copilot démarré sur localhost. L'API modèle a été autorisée dans VS Code.");
  } catch (error) {
    await stop();
    const message = error instanceof Error ? error.message : "Impossible de démarrer le pont Copilot";
    vscode.window.showErrorMessage(message);
  }
}

async function stop() {
  const token = activeToken;
  activeToken = null;
  if (server) {
    await new Promise((resolve) => server.close(resolve));
    server = null;
  }
  try {
    const current = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
    if (!token || current.token === token) fs.unlinkSync(CONFIG_FILE);
  } catch { /* configuration déjà supprimée */ }
  status?.dispose();
  status = undefined;
}

function activate(context) {
  context.subscriptions.push(
    vscode.commands.registerCommand("arenaCopilotBridge.start", () => start(context)),
    vscode.commands.registerCommand("arenaCopilotBridge.stop", () => stop()),
  );
  vscode.window.showInformationMessage("Arena Copilot Bridge prêt. Lancez « Arena Copilot Bridge: démarrer » pour autoriser explicitement Copilot.");
}

function deactivate() {
  return stop();
}

module.exports = { activate, deactivate };
