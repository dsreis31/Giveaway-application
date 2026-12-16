/** Normalised Instagram / Meta API error with a plain-language message. */
export class InstagramApiError extends Error {
  constructor(
    message: string,
    public readonly opts: {
      status?: number;
      code?: number;
      subcode?: number;
      type?: string;
      kind: "auth" | "rate_limit" | "permission" | "not_found" | "bad_request" | "network" | "server";
      retryAfterSeconds?: number;
      metaMessage?: string;
    },
  ) {
    super(message);
  }
  get kind() {
    return this.opts.kind;
  }
}

const RATE_LIMIT_CODES = new Set([4, 17, 32, 613, 80002]);

export function classifyMetaError(status: number, body: unknown): InstagramApiError {
  const e = (body as { error?: { message?: string; code?: number; error_subcode?: number; type?: string } })?.error ?? {};
  const code = e.code;
  const metaMessage = e.message;
  const base = { status, code, subcode: e.error_subcode, type: e.type, metaMessage };
  if (code === 190 || status === 401 || e.type === "OAuthException" && /token/i.test(metaMessage ?? ""))
    return new InstagramApiError("Your Instagram connection has expired or was revoked. Please reconnect Instagram.", { ...base, kind: "auth" });
  if ((code !== undefined && RATE_LIMIT_CODES.has(code)) || status === 429)
    return new InstagramApiError("Instagram is rate-limiting requests right now. Wait a few minutes and try again.", { ...base, kind: "rate_limit" });
  if (code === 10 || code === 200 || (code !== undefined && code >= 200 && code < 300))
    return new InstagramApiError("Instagram refused this request: the app is missing a permission (instagram_business_manage_comments).", { ...base, kind: "permission" });
  if (code === 100 && /does not exist|cannot be loaded|Unsupported get request/i.test(metaMessage ?? ""))
    return new InstagramApiError("That post was not found on your connected Instagram account.", { ...base, kind: "not_found" });
  if (status >= 500)
    return new InstagramApiError("Instagram had a temporary problem. Please try again shortly.", { ...base, kind: "server" });
  return new InstagramApiError(`Instagram rejected the request${metaMessage ? `: ${metaMessage}` : "."}`, { ...base, kind: "bad_request" });
}
