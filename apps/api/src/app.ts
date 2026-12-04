import { Readable } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from "fastify";
import { runWithRequest } from "./http/request-context";
import * as authCallback from "./routes/auth/callback/route";
import * as authLogin from "./routes/auth/login/route";
import * as authLogout from "./routes/auth/logout/route";
import * as codeReview from "./routes/code/review/route";
import * as codeRun from "./routes/code/run/route";
import * as config from "./routes/config/route";
import * as courses from "./routes/courses/route";
import * as course from "./routes/courses/[id]/route";
import * as health from "./routes/health/route";
import * as leaderboard from "./routes/leaderboard/route";
import * as me from "./routes/me/route";
import * as meRestore from "./routes/me/restore/route";
import * as onboardingBrief from "./routes/onboarding/brief/route";
import * as onboardingChat from "./routes/onboarding/chat/route";
import * as openapi from "./routes/openapi.json/route";
import * as reviews from "./routes/reviews/route";
import * as review from "./routes/reviews/[id]/route";
import * as reviewHint from "./routes/reviews/[id]/hint/route";
import * as reviewSubmit from "./routes/reviews/[id]/submit/route";
import * as scenarios from "./routes/scenarios/route";
import * as scenario from "./routes/scenarios/[id]/route";
import * as scenarioAnswer from "./routes/scenarios/[id]/answer/route";
import * as scenarioAsk from "./routes/scenarios/[id]/ask/route";
import * as scenarioTip from "./routes/scenarios/[id]/tip/route";
import * as step from "./routes/steps/[id]/route";
import * as stepComplete from "./routes/steps/[id]/complete/route";
import * as stepRegenerate from "./routes/steps/[id]/regenerate/route";
import * as tutor from "./routes/tutor/route";
import * as v1 from "./routes/v1/[...path]/route";

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
type Method = (typeof METHODS)[number];
type RouteParams = Record<string, string | string[]>;
// Signature des gestionnaires (héritée des route handlers Next) : Request web standard + paramètres de chemin.
type RouteHandler = (request: Request, context: { params: Promise<any> }) => Response | Promise<Response>;
type RouteModule = { [M in Method]?: RouteHandler };

/** Table des routes : chemin Fastify → module exportant un gestionnaire par méthode HTTP. */
const ROUTES: ReadonlyArray<readonly [string, RouteModule]> = [
  ["/api/auth/callback", authCallback],
  ["/api/auth/login", authLogin],
  ["/api/auth/logout", authLogout],
  ["/api/code/review", codeReview],
  ["/api/code/run", codeRun],
  ["/api/config", config],
  ["/api/courses", courses],
  ["/api/courses/:id", course],
  ["/api/health", health],
  ["/api/leaderboard", leaderboard],
  ["/api/me", me],
  ["/api/me/restore", meRestore],
  ["/api/onboarding/brief", onboardingBrief],
  ["/api/onboarding/chat", onboardingChat],
  ["/api/openapi.json", openapi],
  ["/api/reviews", reviews],
  ["/api/reviews/:id", review],
  ["/api/reviews/:id/hint", reviewHint],
  ["/api/reviews/:id/submit", reviewSubmit],
  ["/api/scenarios", scenarios],
  ["/api/scenarios/:id", scenario],
  ["/api/scenarios/:id/answer", scenarioAnswer],
  ["/api/scenarios/:id/ask", scenarioAsk],
  ["/api/scenarios/:id/tip", scenarioTip],
  ["/api/steps/:id", step],
  ["/api/steps/:id/complete", stepComplete],
  ["/api/steps/:id/regenerate", stepRegenerate],
  ["/api/tutor", tutor],
  ["/api/v1/*", v1],
];

export interface AppOptions {
  /** Taille maximale d'un corps de requête (octets). */
  bodyLimit?: number;
  logger?: boolean | { level: string };
}

/** Construit une `Request` web standard à partir de la requête Fastify (le corps brut est conservé tel quel). */
function toWebRequest(req: FastifyRequest, signal: AbortSignal): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    for (const v of Array.isArray(value) ? value : [value]) headers.append(name, v);
  }
  const body = req.method === "GET" || req.method === "HEAD" || !Buffer.isBuffer(req.body) || req.body.length === 0 ? undefined : req.body;
  return new Request(`http://${req.headers.host ?? "localhost"}${req.url}`, { method: req.method, headers, body, signal });
}

function routeParams(req: FastifyRequest): RouteParams {
  const raw = (req.params ?? {}) as Record<string, string>;
  const params: RouteParams = {};
  for (const [key, value] of Object.entries(raw)) {
    if (key === "*") params.path = value.split("/").filter(Boolean);
    else params[key] = value;
  }
  return params;
}

async function sendWebResponse(reply: FastifyReply, response: Response, setCookies: string[]) {
  reply.code(response.status);
  response.headers.forEach((value, name) => {
    if (name !== "set-cookie" && name !== "content-length") reply.header(name, value);
  });
  const cookies = [...response.headers.getSetCookie(), ...setCookies];
  if (cookies.length) reply.header("set-cookie", cookies);
  if (!response.body) return reply.send();
  return reply.send(Readable.fromWeb(response.body as NodeReadableStream<Uint8Array>));
}

/** Adapte un gestionnaire « Request → Response » à Fastify : contexte HTTP (cookies), annulation, streaming. */
function adapt(handler: RouteHandler) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const abort = new AbortController();
    // Le client a fermé la connexion avant la fin : on annule (ex. arrêt d'un flux LLM en cours).
    reply.raw.on("close", () => {
      if (!reply.raw.writableFinished) abort.abort();
    });
    const request = toWebRequest(req, abort.signal);
    const params = routeParams(req);
    const { result, setCookies } = await runWithRequest(request, async () => handler(request, { params: Promise.resolve(params) }), req.log);
    return sendWebResponse(reply, result, setCookies);
  };
}

export function buildApp(options: AppOptions = {}): FastifyInstance {
  const app = Fastify({
    logger: options.logger ?? false,
    bodyLimit: options.bodyLimit ?? 10 * 1024 * 1024,
    // Les identifiants passent tels quels ; la validation métier reste dans les gestionnaires.
    routerOptions: { ignoreTrailingSlash: true, maxParamLength: 500 },
  });

  // Corps brut pour tous les types de contenu : chaque gestionnaire le relit via request.json()/text().
  app.removeAllContentTypeParsers();
  app.addContentTypeParser("*", { parseAs: "buffer" }, (_req, body, done) => done(null, body));

  for (const [path, mod] of ROUTES) {
    for (const method of METHODS) {
      const handler = mod[method];
      if (handler) app.route({ method, url: path, handler: adapt(handler) });
    }
  }

  app.setNotFoundHandler((_req, reply) => reply.code(404).header("Cache-Control", "no-store").send({ error: "Ressource introuvable" }));
  app.setErrorHandler((error: Error & { statusCode?: number }, req, reply) => {
    const status = error.statusCode && error.statusCode >= 400 && error.statusCode < 500 ? error.statusCode : 500;
    if (status >= 500) req.log.error({ err: error }, "erreur API");
    reply.code(status).header("Cache-Control", "no-store").send({ error: status === 500 ? "Une erreur inattendue est survenue" : error.message });
  });

  return app;
}
