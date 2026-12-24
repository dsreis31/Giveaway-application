import { NextResponse } from "next/server";
import { z } from "zod";
import { api, readJson } from "@/lib/server/api";
import { env, demoForced } from "@/lib/server/env";
import { saveConnectedAccount } from "@/lib/server/account";
import { InstagramGraphClient } from "@/lib/instagram/graph-client";
import { refreshLongLivedToken } from "@/lib/instagram/oauth";
import { UserError } from "@/lib/server/giveaways";

/**
 * Main way to connect on a local install: paste an Instagram User access token generated
 * in the Meta App Dashboard (Instagram > API setup with Instagram login > Generate token).
 * Meta: "Access tokens from the App Dashboard are long-lived and are valid for 60 days."
 * The token is verified against /me, then stored encrypted.
 */
export const POST = api(async (req) => {
  if (demoForced()) throw new UserError("Demo mode is forced on this server (INSTAGRAM_MODE=demo).");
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
