import { getConfig, OIDC_STATE_COOKIE } from "../../../config";
import { cookies, redirect } from "../../../http/request-context";
import { handler } from "../../../server/http";
import { buildLoginRedirect, STATE_MAX_AGE } from "../../../server/sso";

/** Démarre la connexion SSO OpenID Connect (code + PKCE). */
export const GET = handler(async (request: Request) => {
  const config = getConfig();
  const returnTo = new URL(request.url).searchParams.get("returnTo") ?? `${config.cookiePath.replace(/\/$/, "")}/`;
  const { url, stateToken } = await buildLoginRedirect(config, returnTo);
  (await cookies()).set(OIDC_STATE_COOKIE, stateToken, { httpOnly: true, sameSite: "lax", secure: config.cookieSecure, path: `${config.cookiePath.replace(/\/$/, "")}/api/auth`, maxAge: STATE_MAX_AGE });
  return redirect(url);
});
