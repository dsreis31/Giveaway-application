import { classifyMetaError, InstagramApiError } from "./errors";

/**
 * Business Login for Instagram (Instagram API with Instagram Login).
 *  1. Send the user to instagram.com/oauth/authorize (scopes below).
 *  2. Instagram redirects back with ?code= (valid 1 hour, single use).
 *  3. Server exchanges code -> short-lived token (api.instagram.com/oauth/access_token, POST).
 *  4. Server exchanges short-lived -> long-lived token (60 days) with the app secret.
 *  5. Long-lived tokens are refreshed (>= 24 h old, not expired) to extend another 60 days.
 * The app secret and tokens never reach the browser.
 */
export const INSTAGRAM_SCOPES = ["instagram_business_basic", "instagram_business_manage_comments"] as const;

type FetchLike = typeof fetch;

export function buildAuthorizeUrl(appId: string, redirectUri: string, state: string): string {
  const u = new URL("https://www.instagram.com/oauth/authorize");
  u.searchParams.set("client_id", appId);
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", INSTAGRAM_SCOPES.join(","));
  u.searchParams.set("state", state);
  u.searchParams.set("enable_fb_login", "0");
  u.searchParams.set("force_authentication", "1");
  return u.toString();
}

async function readJson(res: Response): Promise<Record<string, unknown>> {
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok || body.error || body.error_type) {
    // The token endpoint sometimes uses {error_type, code, error_message}.
    if (!body.error && body.error_message)
      throw new InstagramApiError(`Instagram login failed: ${body.error_message}`, { kind: "auth", status: res.status });
    throw classifyMetaError(res.status, body);
  }
  return body;
}

export async function exchangeCodeForToken(
  p: { appId: string; appSecret: string; redirectUri: string; code: string },
  fetchImpl: FetchLike = fetch,
): Promise<{ accessToken: string; userId: string; permissions: string[] }> {
  const form = new URLSearchParams({
    client_id: p.appId,
    client_secret: p.appSecret,
    grant_type: "authorization_code",
    redirect_uri: p.redirectUri,
    code: p.code.replace(/#_$/, ""),
  });
  const res = await fetchImpl("https://api.instagram.com/oauth/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form,
    signal: AbortSignal.timeout(30_000),
  });
  const body = await readJson(res);
  const d = (Array.isArray(body.data) ? body.data[0] : body) as Record<string, unknown>;
  if (!d?.access_token) throw new InstagramApiError("Instagram did not return an access token.", { kind: "auth" });
  const perms = d.permissions;
  return {
    accessToken: String(d.access_token),
    userId: String(d.user_id),
    permissions: Array.isArray(perms) ? perms.map(String) : typeof perms === "string" ? perms.split(",") : [],
  };
}

export async function exchangeForLongLivedToken(
  p: { appSecret: string; shortLivedToken: string; version: string },
  fetchImpl: FetchLike = fetch,
): Promise<{ accessToken: string; expiresIn: number }> {
  const u = new URL("https://graph.instagram.com/access_token");
  u.searchParams.set("grant_type", "ig_exchange_token");
  u.searchParams.set("client_secret", p.appSecret);
  u.searchParams.set("access_token", p.shortLivedToken);
  const body = await readJson(await fetchImpl(u, { signal: AbortSignal.timeout(30_000) }));
  return { accessToken: String(body.access_token), expiresIn: Number(body.expires_in) };
}

export async function refreshLongLivedToken(
  token: string,
  fetchImpl: FetchLike = fetch,
): Promise<{ accessToken: string; expiresIn: number }> {
  const u = new URL("https://graph.instagram.com/refresh_access_token");
  u.searchParams.set("grant_type", "ig_refresh_token");
  u.searchParams.set("access_token", token);
  const body = await readJson(await fetchImpl(u, { signal: AbortSignal.timeout(30_000) }));
  return { accessToken: String(body.access_token), expiresIn: Number(body.expires_in) };
}
