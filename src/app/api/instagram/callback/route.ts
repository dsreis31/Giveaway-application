import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { isOwner } from "@/lib/server/auth";
import { env, oauthConfigured } from "@/lib/server/env";
import { safeEqual } from "@/lib/server/crypto";
import { exchangeCodeForToken, exchangeForLongLivedToken, INSTAGRAM_SCOPES } from "@/lib/instagram/oauth";
import { InstagramGraphClient } from "@/lib/instagram/graph-client";
import { saveConnectedAccount } from "@/lib/server/account";
import { InstagramApiError } from "@/lib/instagram/errors";

const STATE_COOKIE = "dsgm_oauth_state";

function back(req: Request, params: Record<string, string>) {
  const u = new URL("/settings", req.url);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const res = NextResponse.redirect(u);
  res.cookies.delete(STATE_COOKIE);
  return res;
}

/** Instagram redirects here after the user approves (or cancels) the connection. */
export async function GET(req: Request) {
  if (!(await isOwner())) return NextResponse.redirect(new URL("/login", req.url));
  if (!oauthConfigured()) return back(req, { error: "Instagram app credentials are not configured." });
  const url = new URL(req.url);
  if (url.searchParams.get("error"))
    return back(req, { error: url.searchParams.get("error_description") || "Instagram connection was cancelled." });

  const state = url.searchParams.get("state") ?? "";
  const expected = (await cookies()).get(STATE_COOKIE)?.value ?? "";
  if (!state || !expected || !safeEqual(state, expected))
    return back(req, { error: "The connection attempt expired or didn't match. Please try again." });
  const code = url.searchParams.get("code");
  if (!code) return back(req, { error: "Instagram did not return an authorization code." });

  try {
    const short = await exchangeCodeForToken({
      appId: env.instagramAppId!,
      appSecret: env.instagramAppSecret!,
      redirectUri: env.instagramRedirectUri!,
      code,
    });
    const missing = INSTAGRAM_SCOPES.filter((s) => short.permissions.length && !short.permissions.includes(s));
    if (missing.length) return back(req, { error: `Please allow all requested permissions (missing: ${missing.join(", ")}).` });
    const long = await exchangeForLongLivedToken({ appSecret: env.instagramAppSecret!, shortLivedToken: short.accessToken, version: env.graphVersion });
    const profile = await new InstagramGraphClient({ accessToken: long.accessToken, version: env.graphVersion }).getProfile();
    saveConnectedAccount({ profile, token: long.accessToken, expiresInSeconds: long.expiresIn, via: "oauth" });
    return back(req, { connected: profile.username });
  } catch (err) {
    const message = err instanceof InstagramApiError ? err.message : "Could not complete the Instagram connection.";
    console.error("[oauth] callback failed:", err instanceof Error ? err.message : err);
    return back(req, { error: message });
  }
}
