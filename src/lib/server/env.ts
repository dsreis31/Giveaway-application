import "server-only";
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";

/**
 * Configuration from environment variables (see .env.example).
 * Secrets that are not set are generated once and stored in DATA_DIR/.secrets.json
 * (file mode 600) so a local install works without manual key generation.
 */
export const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR || path.join(process.cwd(), "data"));

function persistedSecrets(): Record<string, string> {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const file = path.join(DATA_DIR, ".secrets.json");
  let data: Record<string, string> = {};
  if (fs.existsSync(file)) data = JSON.parse(fs.readFileSync(file, "utf8"));
  let changed = false;
  for (const k of ["SESSION_SECRET", "TOKEN_ENCRYPTION_KEY"]) {
    if (!data[k]) {
      data[k] = randomBytes(32).toString("base64");
      changed = true;
    }
  }
  if (changed) fs.writeFileSync(file, JSON.stringify(data, null, 2), { mode: 0o600 });
  return data;
}

let cachedSecrets: Record<string, string> | null = null;
function secret(name: "SESSION_SECRET" | "TOKEN_ENCRYPTION_KEY"): string {
  const v = process.env[name];
  if (v && v.trim()) return v.trim();
  cachedSecrets ??= persistedSecrets();
  return cachedSecrets[name];
}

export const env = {
  get appPassword(): string | null {
    return process.env.APP_PASSWORD?.trim() || null;
  },
  get sessionSecret(): string {
    return secret("SESSION_SECRET");
  },
  /** 32-byte key, base64. */
  get tokenEncryptionKey(): Buffer {
    const key = Buffer.from(secret("TOKEN_ENCRYPTION_KEY"), "base64");
    if (key.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY must be 32 bytes, base64-encoded (run `npm run setup`)");
    return key;
  },
  instagramAppId: process.env.INSTAGRAM_APP_ID?.trim() || null,
  instagramAppSecret: process.env.INSTAGRAM_APP_SECRET?.trim() || null,
  instagramRedirectUri: process.env.INSTAGRAM_REDIRECT_URI?.trim() || null,
  graphVersion: process.env.INSTAGRAM_GRAPH_VERSION?.trim() || "v27.0",
  isProduction: process.env.NODE_ENV === "production",
  /**
   * Set by `npm run local` / the Windows launcher: the server listens on 127.0.0.1 only,
   * so it is reachable from this computer alone and no password is needed.
   */
  localOnly: process.env.LOCAL_ONLY === "1",
  get secureCookies(): boolean {
    return this.isProduction && !this.localOnly;
  },
};

export type InstagramMode = "live" | "demo";

export function demoForced(): boolean {
  return process.env.INSTAGRAM_MODE === "demo";
}

/** App ID + secret present (needed only for the "Connect Instagram" sign-in button, not for a pasted token). */
export function credentialsConfigured(): boolean {
  return Boolean(env.instagramAppId && env.instagramAppSecret);
}

export function oauthConfigured(): boolean {
  return Boolean(env.instagramAppId && env.instagramAppSecret && env.instagramRedirectUri);
}
