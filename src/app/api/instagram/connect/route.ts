import { NextResponse } from "next/server";
import { isOwner } from "@/lib/server/auth";
import { env, oauthConfigured } from "@/lib/server/env";
import { randomToken } from "@/lib/server/crypto";
import { buildAuthorizeUrl } from "@/lib/instagram/oauth";

const OAUTH_STATE_COOKIE = "dsgm_oauth_state";

/** Starts Business Login for Instagram. */
export async function GET(req: Request) {
  if (!(await isOwner())) return NextResponse.redirect(new URL("/login", req.url));
  if (!oauthConfigured())
    return NextResponse.redirect(new URL("/settings?error=" + encodeURIComponent("Instagram app credentials are not configured on the server."), req.url));
  const state = randomToken(24);
  const res = NextResponse.redirect(buildAuthorizeUrl(env.instagramAppId!, env.instagramRedirectUri!, state));
  res.cookies.set(OAUTH_STATE_COOKIE, state, { httpOnly: true, sameSite: "lax", secure: env.secureCookies, path: "/", maxAge: 600 });
  return res;
}
