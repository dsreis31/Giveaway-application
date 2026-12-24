import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { env } from "./env";
import { hmac, safeEqual } from "./crypto";

/**
 * Owner-only access. The whole app is behind one password (APP_PASSWORD).
 * Session = HMAC-signed cookie (httpOnly, SameSite=Lax, Secure in production).
 * Locally, if APP_PASSWORD is not set, the app is open and shows a warning;
 * in production it refuses to run without a password.
 */
export const SESSION_COOKIE = "dsgm_session";
const SESSION_DAYS = 14;

export function passwordRequired(): boolean {
  if (env.appPassword !== null) return true;
  return env.isProduction && !env.localOnly; // local-only (127.0.0.1) installs may run without one
}

export function createSessionValue(now = Date.now()): string {
  const exp = now + SESSION_DAYS * 86_400_000;
  const payload = `owner.${exp}`;
  return `${payload}.${hmac(payload)}`;
}

export function isValidSessionValue(value: string | undefined, now = Date.now()): boolean {
  if (!value) return false;
  const i = value.lastIndexOf(".");
  if (i < 0) return false;
  const payload = value.slice(0, i);
  const sig = value.slice(i + 1);
  const [who, exp] = payload.split(".");
  if (who !== "owner" || !/^\d+$/.test(exp ?? "")) return false;
  return safeEqual(sig, hmac(payload)) && Number(exp) > now;
}

export async function isOwner(): Promise<boolean> {
  if (!passwordRequired()) return true;
  if (!env.appPassword) return false; // production without a password: locked
  return isValidSessionValue((await cookies()).get(SESSION_COOKIE)?.value);
}

/** For pages and layouts. */
export async function requireOwnerPage(): Promise<void> {
  if (!(await isOwner())) redirect("/login");
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/**
 * For route handlers: owner session + same-origin check on state-changing requests
 * (defence in depth on top of SameSite cookies).
 */
export async function requireOwnerApi(method = "GET"): Promise<void> {
  if (!(await isOwner())) throw new HttpError(401, "Please sign in again.");
  if (method !== "GET" && method !== "HEAD") {
    const h = await headers();
    const origin = h.get("origin");
    const host = h.get("x-forwarded-host") ?? h.get("host");
    if (origin && host && new URL(origin).host !== host) throw new HttpError(403, "Cross-site request refused.");
  }
}

export function checkPassword(candidate: string): boolean {
  return env.appPassword !== null && safeEqual(candidate, env.appPassword);
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: env.secureCookies,
  path: "/",
  maxAge: SESSION_DAYS * 86_400,
};
