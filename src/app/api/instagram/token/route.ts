import { NextResponse } from "next/server";
import { z } from "zod";
import { api, readJson } from "@/lib/server/api";
import { env, instagramMode } from "@/lib/server/env";
import { saveConnectedAccount } from "@/lib/server/account";
import { InstagramGraphClient } from "@/lib/instagram/graph-client";
import { refreshLongLivedToken } from "@/lib/instagram/oauth";
import { UserError } from "@/lib/server/giveaways";

/**
 * Alternative to the OAuth redirect: paste an Instagram User access token generated
 * in the Meta App Dashboard (Instagram > API setup with Instagram login > Generate token).
 * The token is verified against /me, then stored encrypted.
 */
export const POST = api(async (req) => {
  if (instagramMode() === "demo") throw new UserError("Add your Instagram app ID and secret to the server first (see Settings).");
  const { token } = z.object({ token: z.string().trim().min(20).max(1000) }).parse(await readJson(req));
  const profile = await new InstagramGraphClient({ accessToken: token, version: env.graphVersion }).getProfile();
  let finalToken = token;
  let expiresIn: number | null = null;
  try {
    const r = await refreshLongLivedToken(token); // also tells us the expiry; fails harmlessly for very new tokens
    finalToken = r.accessToken;
    expiresIn = r.expiresIn;
  } catch {
    /* token younger than 24 h: it will be refreshed automatically later */
  }
  saveConnectedAccount({ profile, token: finalToken, expiresInSeconds: expiresIn, via: "manual_token" });
  return NextResponse.json({ ok: true, username: profile.username });
});
