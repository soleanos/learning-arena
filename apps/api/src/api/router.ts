import { z, ZodError } from "zod";
import { getConfig } from "../config";
import { requireAdmin } from "../server/admin";
import { syncClock } from "../server/clock";
import { getContext, type RequestContext } from "../server/context";
import { HttpError } from "../server/http";
import { rateLimit } from "../server/rate-limit";

type Method = "GET" | "POST" | "PATCH" | "DELETE";

export interface ApiRequest<B = unknown, Q = Record<string, string>> {
  params: Record<string, string>;
  query: Q;
  body: B;
  request: Request;
  idempotencyKey: string | null;
}

interface RouteDef<B, Q> {
  method: Method;
  path: string;
  summary: string;
  description?: string;
  tags: string[];
  auth: "user" | "admin" | "public";
  body?: z.ZodType<B>;
  query?: z.ZodType<Q>;
  response?: z.ZodType;
  rate?: { key: string; limit: number };
  idempotent?: boolean;
  status?: number;
  handler: (ctx: RequestContext | null, req: ApiRequest<B, Q>) => Promise<unknown>;
}

const routes: (RouteDef<unknown, unknown> & { regex: RegExp; keys: string[] })[] = [];

export function route<B = unknown, Q = Record<string, string>>(def: RouteDef<B, Q>) {
  const keys: string[] = [];
  const pattern = def.path.replace(/\{(\w+)\}/g, (_m, key: string) => {
    keys.push(key);
    return "([^/]+)";
  });
  routes.push({ ...(def as unknown as RouteDef<unknown, unknown>), regex: new RegExp(`^${pattern}$`), keys });
}

function problem(status: number, title: string, detail?: string, headers?: Record<string, string>) {
  return Response.json(
    { type: "about:blank", title, status, ...(detail ? { detail } : {}) },
    { status, headers: { "Content-Type": "application/problem+json", "Cache-Control": "no-store", ...headers } },
  );
}

const TITLES: Record<number, string> = {
  400: "Requête invalide",
  401: "Authentification requise",
  403: "Accès refusé",
  404: "Ressource introuvable",
  409: "Conflit",
  429: "Trop de requêtes",
  502: "Service IA indisponible",
  503: "Service temporairement indisponible",
};
const ERROR_STATUS: Record<string, number> = { LlmError: 502, BudgetError: 429, CapacityError: 503, GuardrailError: 400, LockTimeoutError: 503 };

/** Dispatche une requête /api/v1/* : authentification, validation, limitation de débit, erreurs RFC 9457. */
export async function dispatch(request: Request, method: Method, segments: string[]): Promise<Response> {
  const path = `/${segments.map(encodeURIComponent).join("/")}`;
  const match = routes.map((r) => ({ r, m: r.method === method ? r.regex.exec(path) : null })).find((x) => x.m);
  if (!match) {
    const exists = routes.some((r) => r.regex.test(path));
    return exists ? problem(405, "Méthode non autorisée") : problem(404, TITLES[404], `Aucune route ${method} ${path}`);
  }
  const { r, m } = match;
  try {
    await syncClock();
    let ctx: RequestContext | null = null;
    if (r.auth === "admin") {
      const admin = await requireAdmin(request);
      ctx = admin.via === "user" ? admin.ctx : null;
    } else if (r.auth === "user") {
      ctx = await getContext();
    }
    if (r.rate) rateLimit(`${r.rate.key}:${ctx?.user.id ?? request.headers.get("x-forwarded-for") ?? "anonyme"}`, r.rate.limit);

    const params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m![i + 1])]));
    const url = new URL(request.url);
    const rawQuery = Object.fromEntries(url.searchParams.entries());
    const query = r.query ? r.query.parse(rawQuery) : rawQuery;
    let body: unknown = undefined;
    if (r.body) {
      const raw = await request.json().catch(() => {
        throw new HttpError(400, "Corps JSON invalide");
      });
      body = r.body.parse(raw);
    }
    const idempotencyKey = request.headers.get("idempotency-key");
    if (r.idempotent && idempotencyKey && !/^[\w-]{8,100}$/.test(idempotencyKey)) throw new HttpError(400, "En-tête Idempotency-Key invalide (8 à 100 caractères alphanumériques).");

    const result = await r.handler(ctx, { params, query: query as never, body, request, idempotencyKey });
    if (result === undefined) return new Response(null, { status: 204 });
    if (result instanceof Response) return result;
    return Response.json(result, { status: r.status ?? 200, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof HttpError) {
      return problem(error.status, TITLES[error.status] ?? "Erreur", error.message, error.status === 429 ? { "Retry-After": "30" } : undefined);
    }
    if (error instanceof ZodError) {
      return problem(400, TITLES[400], error.issues.slice(0, 8).map((i) => `${i.path.join(".") || "(racine)"} : ${i.message}`).join(" ; "));
    }
    const status = error instanceof Error ? ERROR_STATUS[error.name] : undefined;
    if (status) return problem(status, TITLES[status], status === 502 ? "Le service d'IA a rencontré un problème. Réessayez dans un instant." : (error as Error).message);
    console.error(`[arena] erreur API v1 ${method} ${path}`, error);
    return problem(500, "Erreur interne", "Une erreur inattendue est survenue.");
  }
}

/** Document OpenAPI 3.1 généré à partir des routes déclarées (schémas Zod convertis en JSON Schema). */
export function openApiDocument() {
  const config = getConfig();
  const toSchema = (s: z.ZodType) => {
    try {
      return z.toJSONSchema(s, { io: "input", unrepresentable: "any" });
    } catch {
      return { type: "object" };
    }
  };
  const paths: Record<string, Record<string, unknown>> = {};
  for (const r of routes) {
    const params = r.keys.map((k) => ({ name: k, in: "path", required: true, schema: { type: "string" } }));
    const query = r.query
      ? Object.entries((toSchema(r.query) as { properties?: Record<string, unknown> }).properties ?? {}).map(([name, schema]) => ({ name, in: "query", required: false, schema }))
      : [];
    (paths[`/api/v1${r.path}`] ??= {})[r.method.toLowerCase()] = {
      summary: r.summary,
      ...(r.description ? { description: r.description } : {}),
      tags: r.tags,
      operationId: `${r.method.toLowerCase()}${r.path.replace(/[{}]/g, "").replace(/\/(\w)/g, (_m, c: string) => c.toUpperCase())}`,
      security: r.auth === "admin" ? [{ adminKey: [] }] : r.auth === "user" ? [{ session: [] }, { trustedHeader: [] }] : [],
      parameters: [
        ...params,
        ...query,
        ...(r.idempotent ? [{ name: "Idempotency-Key", in: "header", required: false, schema: { type: "string", minLength: 8, maxLength: 100 }, description: "Rend la requête rejouable sans effet supplémentaire." }] : []),
      ],
      ...(r.body ? { requestBody: { required: true, content: { "application/json": { schema: toSchema(r.body) } } } } : {}),
      responses: {
        [String(r.status ?? 200)]: { description: "Succès", content: { "application/json": { schema: r.response ? toSchema(r.response) : { type: "object" } } } },
        "4XX": { description: "Erreur client (RFC 9457)", content: { "application/problem+json": { schema: { $ref: "#/components/schemas/Problem" } } } },
        "5XX": { description: "Erreur serveur (RFC 9457)", content: { "application/problem+json": { schema: { $ref: "#/components/schemas/Problem" } } } },
      },
    };
  }
  return {
    openapi: "3.1.0",
    info: {
      title: `${config.brandName} — API de gamification et d'apprentissage`,
      version: "1.0.0",
      description:
        "API REST versionnée : profil, portefeuille de gemmes, boutique, classements, jeux de l'arène (salles en direct, défis, Trône, Table du Savoir), cartes à collectionner et administration (webhooks Teams/HMAC, usage IA).\n\nErreurs au format RFC 9457 (`application/problem+json`). Les achats et crédits acceptent un en-tête `Idempotency-Key`.",
    },
    servers: [{ url: config.publicUrl }],
    tags: [...new Set(routes.flatMap((r) => r.tags))].map((name) => ({ name })),
    components: {
      securitySchemes: {
        session: { type: "apiKey", in: "cookie", name: "arena_uid", description: "Session navigateur (cookie httpOnly)." },
        trustedHeader: { type: "apiKey", in: "header", name: config.authHeader ?? "x-forwarded-user", description: "Identité SSO injectée par le reverse proxy d'authentification." },
        adminKey: { type: "http", scheme: "bearer", description: "Clé ADMIN_API_KEY pour les intégrations et l'administration." },
      },
      schemas: {
        Problem: {
          type: "object",
          properties: { type: { type: "string" }, title: { type: "string" }, status: { type: "integer" }, detail: { type: "string" } },
          required: ["type", "title", "status"],
        },
      },
    },
    paths,
  };
}
