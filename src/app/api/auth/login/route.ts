import { NextResponse } from "next/server";
import { checkPassword, createSessionValue, SESSION_COOKIE, sessionCookieOptions } from "@/lib/server/auth";
import { env } from "@/lib/server/env";

// Simple in-memory brute-force brake: 10 attempts per 15 minutes per client.
const attempts = new Map<string, { n: number; since: number }>();
const WINDOW = 15 * 60_000;

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const now = Date.now();
  const a = attempts.get(ip);
  if (a && now - a.since < WINDOW && a.n >= 10)
    return NextResponse.json({ error: "Too many attempts. Try again in 15 minutes." }, { status: 429 });
  if (!env.appPassword)
    return NextResponse.json({ error: "APP_PASSWORD is not set on the server. Add it to the environment and restart." }, { status: 503 });

  const form = await req.formData().catch(() => null);
  const password = String(form?.get("password") ?? "");
  if (!checkPassword(password)) {
    attempts.set(ip, a && now - a.since < WINDOW ? { n: a.n + 1, since: a.since } : { n: 1, since: now });
    await new Promise((r) => setTimeout(r, 400));
    return NextResponse.json({ error: "That password isn't right." }, { status: 401 });
  }
  attempts.delete(ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, createSessionValue(), sessionCookieOptions);
  return res;
}
