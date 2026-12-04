import { getConfig, OIDC_STATE_COOKIE, SSO_COOKIE } from "../../../config";
import { cookies, redirect } from "../../../http/request-context";
import { handler } from "../../../server/http";
import { completeLogin, SESSION_MAX_AGE, sessionToken } from "../../../server/sso";

/** Retour du fournisseur d'identité : vérifie l'id_token puis ouvre une session signée. */
export const GET = handler(async (request: Request) => {
  const config = getConfig();
  const jar = await cookies();
  const { identity, returnTo } = await completeLogin(config, new URL(request.url).searchParams, jar.get(OIDC_STATE_COOKIE)?.value);
  jar.set(SSO_COOKIE, sessionToken(identity, config.auth.secret!), { httpOnly: true, sameSite: "lax", secure: config.cookieSecure, path: config.cookiePath, maxAge: SESSION_MAX_AGE });
  jar.delete({ name: OIDC_STATE_COOKIE, path: `${config.cookiePath.replace(/\/$/, "")}/api/auth` });
  return redirect(new URL(returnTo, config.publicUrl));
});
