import "server-only";
import { getDb } from "./db";
import { decryptSecret, encryptSecret } from "./crypto";
import { credentialsConfigured, demoForced, env, type InstagramMode } from "./env";
import { InstagramGraphClient } from "@/lib/instagram/graph-client";
import { DemoInstagramSource } from "@/lib/instagram/demo-source";
import { InstagramApiError } from "@/lib/instagram/errors";
import { refreshLongLivedToken } from "@/lib/instagram/oauth";
import type { IgProfile, InstagramSource } from "@/lib/instagram/types";

/** Public view of the connected account: never includes the token. */
export interface ConnectedAccount {
  igUserId: string;
  username: string;
  name: string | null;
  accountType: string | null;
  profilePictureUrl: string | null;
  tokenExpiresAt: string | null;
  tokenRefreshedAt: string;
  connectedVia: "oauth" | "manual_token";
  connectedAt: string;
  lastError: string | null;
}

interface AccountRow {
  ig_user_id: string;
  username: string;
  name: string | null;
  account_type: string | null;
  profile_picture_url: string | null;
  token_ciphertext: string;
  token_expires_at: string | null;
  token_refreshed_at: string;
  connected_via: "oauth" | "manual_token";
  connected_at: string;
  last_error: string | null;
}

function row(): AccountRow | undefined {
  return getDb().prepare("SELECT * FROM instagram_account WHERE singleton = 1").get() as AccountRow | undefined;
}

export function getConnectedAccount(): ConnectedAccount | null {
  const r = row();
  if (!r) return null;
  return {
    igUserId: r.ig_user_id,
    username: r.username,
    name: r.name,
    accountType: r.account_type,
    profilePictureUrl: r.profile_picture_url,
    tokenExpiresAt: r.token_expires_at,
    tokenRefreshedAt: r.token_refreshed_at,
    connectedVia: r.connected_via,
    connectedAt: r.connected_at,
    lastError: r.last_error,
  };
}

export function saveConnectedAccount(p: {
  profile: IgProfile;
  token: string;
  expiresInSeconds: number | null;
  via: "oauth" | "manual_token";
}) {
  const now = new Date();
  const expires = p.expiresInSeconds ? new Date(now.getTime() + p.expiresInSeconds * 1000).toISOString() : null;
  getDb()
    .prepare(
      `INSERT INTO instagram_account (singleton, ig_user_id, username, name, account_type, profile_picture_url,
         token_ciphertext, token_expires_at, token_refreshed_at, connected_via, connected_at, last_error)
       VALUES (1, @id, @username, @name, @type, @pic, @token, @expires, @now, @via, @now, NULL)
       ON CONFLICT(singleton) DO UPDATE SET ig_user_id=@id, username=@username, name=@name, account_type=@type,
         profile_picture_url=@pic, token_ciphertext=@token, token_expires_at=@expires, token_refreshed_at=@now,
         connected_via=@via, connected_at=@now, last_error=NULL`,
    )
    .run({
      id: p.profile.userId,
      username: p.profile.username,
      name: p.profile.name ?? null,
      type: p.profile.accountType ?? null,
      pic: p.profile.profilePictureUrl ?? null,
      token: encryptSecret(p.token),
      expires,
      now: now.toISOString(),
      via: p.via,
    });
}

export function disconnectAccount() {
  getDb().prepare("DELETE FROM instagram_account").run();
}

function recordError(message: string | null) {
  getDb().prepare("UPDATE instagram_account SET last_error = ? WHERE singleton = 1").run(message);
}

const DAY = 86_400_000;

/**
 * Returns a usable access token. Long-lived tokens last 60 days and can be
 * refreshed once they are at least 24 h old; we refresh at most once a day
 * whenever the app is used, so an active install never expires.
 */
export async function getAccessToken(): Promise<string> {
  const r = row();
  if (!r) throw new InstagramApiError("Instagram is not connected yet. Open Settings and connect your account.", { kind: "auth" });
  const token = decryptSecret(r.token_ciphertext);
  const now = Date.now();
  if (r.token_expires_at && Date.parse(r.token_expires_at) <= now) {
    recordError("Access token expired");
    throw new InstagramApiError("Your Instagram connection expired. Please reconnect Instagram in Settings.", { kind: "auth" });
  }
  if (now - Date.parse(r.token_refreshed_at) >= DAY) {
    try {
      const refreshed = await refreshLongLivedToken(token);
      getDb()
        .prepare(
          "UPDATE instagram_account SET token_ciphertext=?, token_expires_at=?, token_refreshed_at=?, last_error=NULL WHERE singleton=1",
        )
        .run(encryptSecret(refreshed.accessToken), new Date(now + refreshed.expiresIn * 1000).toISOString(), new Date(now).toISOString());
      return refreshed.accessToken;
    } catch (err) {
      // A failed refresh is not fatal while the current token is still valid.
      recordError(`Token refresh failed: ${(err as Error).message}`);
    }
  }
  return token;
}

/**
 * "live" once an Instagram account is connected (by pasted token or sign-in) or app credentials
 * are configured; otherwise "demo": clearly-labelled sample data that never touches Instagram.
 */
export function instagramMode(): InstagramMode {
  if (demoForced()) return "demo";
  if (credentialsConfigured()) return "live";
  return row() ? "live" : "demo";
}

/** The data source for new giveaways: the official API when connected, otherwise demo data. */
export async function getInstagramSource(): Promise<InstagramSource> {
  if (instagramMode() === "demo") return new DemoInstagramSource();
  return new InstagramGraphClient({ accessToken: await getAccessToken(), version: env.graphVersion });
}

export function markAuthError(err: unknown) {
  if (err instanceof InstagramApiError && err.kind === "auth") recordError(err.message);
}
