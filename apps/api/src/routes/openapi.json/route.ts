import "../../api/v1";
import { openApiDocument } from "../../api/router";
import { getConfig } from "../../config";

export function GET() {
  if (!getConfig().features.publicApi) return Response.json({ error: "Documentation désactivée (FEATURE_PUBLIC_API=false)." }, { status: 404 });
  return Response.json(openApiDocument(), { headers: { "Cache-Control": "public, max-age=300" } });
}
