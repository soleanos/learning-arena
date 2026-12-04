"use client";

import clsx from "clsx";
import { ChevronDown, Download, Lock, ShieldCheck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Markdown } from "@/components/Markdown";
import { PageHeader } from "@/components/ui/Page";
import { appPath } from "@/lib/paths";

interface Operation {
  summary: string;
  description?: string;
  tags: string[];
  security?: Record<string, string[]>[];
  parameters?: { name: string; in: string; required?: boolean; description?: string; schema?: unknown }[];
  requestBody?: { content: { "application/json": { schema: unknown } } };
  responses: Record<string, { description: string; content?: { "application/json"?: { schema: unknown } } }>;
}
interface OpenApi {
  info: { title: string; version: string; description: string };
  paths: Record<string, Record<string, Operation>>;
}

const METHOD_STYLE: Record<string, string> = {
  get: "bg-sky-500/20 text-sky-200",
  post: "bg-emerald-500/20 text-emerald-200",
  patch: "bg-amber-500/20 text-amber-200",
  delete: "bg-rose-500/20 text-rose-200",
};

const QUICKSTART = `### Authentification

- **Utilisateur** : cookie de session de l'application, ou en-tête d'identité posé par votre reverse proxy SSO (\`AUTH_TRUSTED_HEADER\`).
- **Administration et automatisations** : \`Authorization: Bearer <ADMIN_API_KEY>\`.

\`\`\`bash
# Publier le récapitulatif hebdomadaire (à planifier chaque lundi)
curl -X POST https://arena.example.com/api/v1/admin/digest \\
  -H "Authorization: Bearer $ADMIN_API_KEY"

# Créditer des gemmes après un atelier (rejouable sans double crédit)
curl -X POST https://arena.example.com/api/v1/admin/rewards \\
  -H "Authorization: Bearer $ADMIN_API_KEY" \\
  -H "Idempotency-Key: atelier-2026-03-12-user42" \\
  -H "Content-Type: application/json" \\
  -d '{"userId":"…","coins":100,"reason":"Atelier sécurité applicative"}'
\`\`\`

### Webhooks signés

Chaque webhook générique reçoit l'en-tête \`X-Arena-Signature: sha256=<hex>\` calculé sur \`<X-Arena-Timestamp>.<corps>\` avec le secret fourni à la création.

\`\`\`js
import { createHmac, timingSafeEqual } from "node:crypto";

export function verify(req, rawBody, secret) {
  const ts = req.headers["x-arena-timestamp"];
  if (Math.abs(Date.now() / 1000 - Number(ts)) > 300) return false; // anti-rejeu
  const expected = "sha256=" + createHmac("sha256", secret).update(\`\${ts}.\${rawBody}\`).digest("hex");
  const given = req.headers["x-arena-signature"] ?? "";
  return given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}
\`\`\`

### Microsoft Teams

Dans le canal cible : **Workflows → « Publier dans un canal lorsqu'une requête webhook est reçue »**, copiez l'URL générée puis créez un webhook de type *Teams* dans l'administration (ou renseignez \`TEAMS_WEBHOOK_URL\`). Les messages sont envoyés sous forme de cartes adaptatives.

### Erreurs

Toutes les erreurs suivent la RFC 9457 (\`application/problem+json\`) : \`{ "type", "title", "status", "detail" }\`.`;

function SchemaBlock({ title, schema }: { title: string; schema: unknown }) {
  return (
    <div>
      <p className="mb-1 text-xs font-bold tracking-wider text-white/50 uppercase">{title}</p>
      <pre className="code-surface max-h-72 overflow-auto rounded-xl p-3 font-mono text-[12px] leading-relaxed">{JSON.stringify(schema, null, 2)}</pre>
    </div>
  );
}

export default function DevelopersPage() {
  const [doc, setDoc] = useState<OpenApi | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [tag, setTag] = useState<string>("all");

  useEffect(() => {
    fetch(appPath("/api/openapi.json"))
      .then(async (r) => (r.ok ? setDoc((await r.json()) as OpenApi) : setError("La documentation de l'API est désactivée sur cette instance.")))
      .catch(() => setError("Documentation indisponible."));
  }, []);

  const operations = useMemo(() => {
    if (!doc) return [];
    return Object.entries(doc.paths).flatMap(([path, methods]) => Object.entries(methods).map(([method, op]) => ({ key: `${method} ${path}`, path, method, op })));
  }, [doc]);
  const tags = useMemo(() => [...new Set(operations.flatMap((o) => o.op.tags))], [operations]);
  const visible = operations.filter((o) => tag === "all" || o.op.tags.includes(tag));

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <PageHeader
        eyebrow="Intégrations"
        emoji="🧩"
        title="API et webhooks"
        subtitle={doc ? `${doc.info.title} · version ${doc.info.version}` : "Référence de l'API REST versionnée."}
        actions={
          doc && (
            <a href={appPath("/api/openapi.json")} download="arena-openapi.json" className="btn-secondary">
              <Download size={16} /> OpenAPI 3.1
            </a>
          )
        }
      />
      {error && <p className="glass mt-8 p-6 text-white/60">{error}</p>}
      {doc && (
        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_380px]">
          <div>
            <div className="flex flex-wrap gap-1.5">
              {["all", ...tags].map((t) => (
                <button key={t} type="button" onClick={() => setTag(t)} className={clsx("chip px-3 py-1.5", tag === t ? "border-violet-400/60 bg-violet-500/20 text-white" : "border-white/10 bg-white/5 text-white/60")}>
                  {t === "all" ? "Toutes" : t}
                </button>
              ))}
            </div>
            <div className="mt-4 space-y-2">
              {visible.map(({ key, path, method, op }) => {
                const expanded = open === key;
                const admin = op.security?.some((s) => "adminKey" in s);
                const isPublic = !op.security || op.security.length === 0;
                const ok = Object.entries(op.responses).find(([code]) => code.startsWith("2"));
                return (
                  <div key={key} className="glass overflow-hidden">
                    <button type="button" onClick={() => setOpen(expanded ? null : key)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                      <span className={clsx("w-16 shrink-0 rounded-lg py-1 text-center font-mono text-xs font-bold uppercase", METHOD_STYLE[method])}>{method}</span>
                      <code className="min-w-0 flex-1 truncate text-sm">{path}</code>
                      <span className="hidden truncate text-sm text-white/55 md:block">{op.summary}</span>
                      {admin ? <Lock size={14} className="shrink-0 text-amber-300" /> : isPublic ? null : <ShieldCheck size={14} className="shrink-0 text-white/35" />}
                      <ChevronDown size={16} className={clsx("shrink-0 transition", expanded && "rotate-180")} />
                    </button>
                    {expanded && (
                      <div className="space-y-3 border-t border-white/5 px-4 py-4 text-sm">
                        <p className="font-semibold">{op.summary}</p>
                        {op.description && <p className="text-white/65">{op.description}</p>}
                        <p className="text-xs text-white/50">Accès : {admin ? "administrateur (Bearer ADMIN_API_KEY ou utilisateur habilité)" : isPublic ? "public" : "utilisateur authentifié"}</p>
                        {op.parameters && op.parameters.length > 0 && (
                          <ul className="space-y-1 text-xs">
                            {op.parameters.map((p) => (
                              <li key={`${p.in}-${p.name}`}>
                                <code className="text-violet-200">{p.name}</code> <span className="text-white/45">({p.in}{p.required ? ", requis" : ""})</span> {p.description}
                              </li>
                            ))}
                          </ul>
                        )}
                        {op.requestBody && <SchemaBlock title="Corps de la requête" schema={op.requestBody.content["application/json"].schema} />}
                        {ok?.[1].content?.["application/json"] && <SchemaBlock title={`Réponse ${ok[0]}`} schema={ok[1].content["application/json"].schema} />}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <aside className="glass h-fit p-5 lg:sticky lg:top-24">
            <Markdown className="text-sm">{QUICKSTART}</Markdown>
          </aside>
        </div>
      )}
    </div>
  );
}
