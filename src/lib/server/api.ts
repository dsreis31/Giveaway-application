import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { HttpError, requireOwnerApi } from "./auth";
import { UserError } from "./giveaways";
import { InstagramApiError } from "@/lib/instagram/errors";
import { markAuthError } from "./account";

/** Wraps a route handler: owner check, consistent JSON errors, no stack traces or tokens leaked. */
export function api<C>(handler: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C): Promise<Response> => {
    try {
      await requireOwnerApi(req.method);
      return await handler(req, ctx);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export function errorResponse(err: unknown): Response {
  if (err instanceof HttpError || err instanceof UserError)
    return NextResponse.json({ error: err.message }, { status: err.status });
  if (err instanceof InstagramApiError) {
    markAuthError(err);
    const status = err.kind === "auth" ? 401 : err.kind === "rate_limit" ? 429 : err.kind === "not_found" ? 404 : 502;
    return NextResponse.json({ error: err.message, kind: err.kind }, { status });
  }
  if (err instanceof ZodError)
    return NextResponse.json({ error: "Some settings are not valid: " + err.issues.map((i) => i.path.join(".") + " " + i.message).join("; ") }, { status: 400 });
  console.error("[api] unexpected error:", err instanceof Error ? err.message : err);
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

export async function readJson(req: Request, maxBytes = 64_000): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) throw new UserError("Request too large.", 413);
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new UserError("Invalid request body.");
  }
}

export function download(body: string, filename: string, type: string): Response {
  const safe = filename.replace(/[^A-Za-z0-9._-]+/g, "-");
  return new Response(body, {
    headers: {
      "Content-Type": `${type}; charset=utf-8`,
      "Content-Disposition": `attachment; filename="${safe}"`,
      "Cache-Control": "no-store",
    },
  });
}
