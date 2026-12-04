import { getConfig, SSO_COOKIE } from "../../../config";
import { cookies, redirect } from "../../../http/request-context";
import { handler } from "../../../server/http";
import { discover } from "../../../server/sso";

/** Ferme la session SSO locale puis, si possible, celle du fournisseur d'identité. */
export const GET = handler(async () => {
  const config = getConfig();
  let target = `${config.publicUrl}/`;
  if (config.auth.oidc) {
    const d = await discover(config.auth.oidc).catch(() => null);
    if (d?.end_session_endpoint) {
      const url = new URL(d.end_session_endpoint);
      url.searchParams.set("client_id", config.auth.oidc.clientId);
      url.searchParams.set("post_logout_redirect_uri", config.publicUrl);
      target = url.toString();
    }
  }
  (await cookies()).delete({ name: SSO_COOKIE, path: config.cookiePath });
  return redirect(target);
});
