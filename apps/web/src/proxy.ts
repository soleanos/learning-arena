import { NextResponse, type NextRequest } from "next/server";
import { apiInternalUrl } from "@/lib/server-config";

/**
 * Proxy (ex-middleware) : relaie /api/* vers le service API. L'URL est lue à l'exécution (API_INTERNAL_URL),
 * la même image du front fonctionne donc en local, en Docker Compose ou derrière un orchestrateur.
 * Le navigateur ne voit qu'une seule origine : cookies et CORS restent inchangés.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  return NextResponse.rewrite(new URL(`${pathname}${search}`, apiInternalUrl()));
}

export const config = { matcher: "/api/:path*" };
