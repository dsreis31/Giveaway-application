import { describe, expect, it } from "vitest";
import { InstagramGraphClient } from "@/lib/instagram/graph-client";
import { parseMediaReference } from "@/lib/instagram/url";
import { buildAuthorizeUrl, exchangeCodeForToken } from "@/lib/instagram/oauth";
import { InstagramApiError } from "@/lib/instagram/errors";

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}

describe("parseMediaReference", () => {
  it.each([
    ["https://www.instagram.com/p/DAbC123xYz/", "DAbC123xYz"],
    ["https://instagram.com/reel/DAbC123xYz?igsh=abc", "DAbC123xYz"],
    ["instagram.com/reels/DAbC123xYz", "DAbC123xYz"],
    ["https://www.instagram.com/diogoscents/reel/DAbC123xYz/", "DAbC123xYz"],
    ["https://www.instagram.com/tv/DAbC123xYz", "DAbC123xYz"],
  ])("%s", (input, code) => expect(parseMediaReference(input)).toEqual({ kind: "shortcode", shortcode: code }));
  it("accepts a numeric media ID", () => expect(parseMediaReference("17912345678901234")).toEqual({ kind: "mediaId", mediaId: "17912345678901234" }));
  it.each(["", "hello", "https://example.com/p/DAbC123xYz", "https://instagram.com.evil.com/p/DAbC123xYz", "https://www.instagram.com/diogoscents/", "javascript:alert(1)"])(
    "rejects %s",
    (input) => expect(parseMediaReference(input)).toBeNull(),
  );
});

describe("InstagramGraphClient.fetchComments", () => {
  it("follows comment pagination and reply pagination, keeping every comment once", async () => {
    const calls: string[] = [];
    const fetchImpl = (async (input: URL | string) => {
      const url = new URL(String(input));
      calls.push(url.pathname + (url.searchParams.get("after") ? `?after=${url.searchParams.get("after")}` : ""));
      if (url.pathname === "/v24.0/111") return json({ id: "111", comments_count: 5 });
      if (url.pathname === "/v24.0/111/comments" && !url.searchParams.get("after"))
        return json({
          data: [
            {
              id: "c1", text: "first", timestamp: "2026-01-01T00:00:00+0000", username: "ana", from: { id: "1", username: "ana" },
              replies: { data: [{ id: "r1", text: "reply", timestamp: "2026-01-01T00:01:00+0000", username: "bob", from: { id: "2", username: "bob" } }],
                paging: { next: "https://graph.instagram.com/v24.0/c1/replies?after=R1&access_token=t" } },
            },
          ],
          paging: { next: "https://graph.instagram.com/v24.0/111/comments?after=P2&access_token=t" },
        });
      if (url.pathname === "/v24.0/c1/replies")
        return json({ data: [{ id: "r2", text: "reply 2", timestamp: "2026-01-01T00:02:00+0000", username: "cy", from: { id: "3", username: "cy" } }] });
      if (url.pathname === "/v24.0/111/comments" && url.searchParams.get("after") === "P2")
        return json({ data: [{ id: "c2", text: "again", timestamp: "2026-01-01T00:03:00+0000", username: "ana", from: { id: "1", username: "ana" } }] });
      throw new Error("unexpected " + url);
    }) as typeof fetch;
    const client = new InstagramGraphClient({ accessToken: "t", version: "v24.0", fetchImpl, sleep: async () => {} });
    const r = await client.fetchComments("111");
    expect(r.comments.map((c) => c.id).sort()).toEqual(["c1", "c2", "r1", "r2"]);
    expect(r.comments.find((c) => c.id === "r2")!.parentId).toBe("c1");
    expect(r.comments.find((c) => c.id === "c1")!.userId).toBe("1");
    expect(r.warnings.join(" ")).toMatch(/reports 5 comments but returned 4/);
  });

  it("refuses to follow a pagination URL on another host", async () => {
    const fetchImpl = (async (input: URL | string) => {
      const url = new URL(String(input));
      if (url.pathname === "/v24.0/111") return json({ id: "111" });
      return json({ data: [], paging: { next: "https://evil.example.com/steal" } });
    }) as typeof fetch;
    const client = new InstagramGraphClient({ accessToken: "t", version: "v24.0", fetchImpl, sleep: async () => {} });
    await expect(client.fetchComments("111")).rejects.toThrow(/Unexpected pagination URL/);
  });

  it("retries on rate limits, then reports a friendly error", async () => {
    let n = 0;
    const fetchImpl = (async () => {
      n++;
      return json({ error: { message: "Application request limit reached", code: 4 } }, 400);
    }) as unknown as typeof fetch;
    const client = new InstagramGraphClient({ accessToken: "t", version: "v24.0", fetchImpl, sleep: async () => {} });
    const err = await client.getProfile().catch((e) => e);
    expect(err).toBeInstanceOf(InstagramApiError);
    expect(err.kind).toBe("rate_limit");
    expect(n).toBe(5);
  });

  it("maps expired tokens to an auth error without retrying", async () => {
    let n = 0;
    const fetchImpl = (async () => {
      n++;
      return json({ error: { message: "Error validating access token", type: "OAuthException", code: 190 } }, 400);
    }) as unknown as typeof fetch;
    const client = new InstagramGraphClient({ accessToken: "t", version: "v24.0", fetchImpl, sleep: async () => {} });
    const err = await client.getProfile().catch((e) => e);
    expect(err.kind).toBe("auth");
    expect(n).toBe(1);
  });

  it("falls back to username-only when the `from` field is not available", async () => {
    let first = true;
    const fetchImpl = (async (input: URL | string) => {
      const url = new URL(String(input));
      if (url.pathname === "/v24.0/111") return json({ id: "111" });
      if (first && url.searchParams.get("fields")!.includes("from")) {
        first = false;
        return json({ error: { message: "(#100) Tried accessing nonexisting field (from)", code: 100 } }, 400);
      }
      return json({ data: [{ id: "c1", text: "x", timestamp: "2026-01-01T00:00:00+0000", username: "ana" }] });
    }) as typeof fetch;
    const client = new InstagramGraphClient({ accessToken: "t", version: "v24.0", fetchImpl, sleep: async () => {} });
    const r = await client.fetchComments("111");
    expect(r.comments[0].userId).toBeNull();
    expect(r.warnings[0]).toMatch(/merged by username/);
  });
});

describe("getProfile", () => {
  it.each([
    ["flat", { user_id: "178", username: "diogoscents", account_type: "MEDIA_CREATOR" }],
    ["data[] (as in Meta's Get started example)", { data: [{ user_id: "178", username: "diogoscents", account_type: "MEDIA_CREATOR" }] }],
  ])("accepts the %s response shape", async (_n, body) => {
    const fetchImpl = (async () => json(body)) as unknown as typeof fetch;
    const client = new InstagramGraphClient({ accessToken: "t", version: "v27.0", fetchImpl, sleep: async () => {} });
    expect(await client.getProfile()).toMatchObject({ userId: "178", username: "diogoscents", accountType: "MEDIA_CREATOR" });
  });
});

describe("OAuth helpers", () => {
  it("builds the Instagram Login authorize URL with the business scopes", () => {
    const u = new URL(buildAuthorizeUrl("123", "https://app.example.com/api/auth/instagram/callback", "st"));
    expect(u.origin + u.pathname).toBe("https://www.instagram.com/oauth/authorize");
    expect(u.searchParams.get("scope")).toBe("instagram_business_basic,instagram_business_manage_comments");
    expect(u.searchParams.get("response_type")).toBe("code");
    expect(u.searchParams.get("state")).toBe("st");
  });
  it("exchanges a code (handles the data[] response shape and strips #_)", async () => {
    let body = "";
    const fetchImpl = (async (_u: unknown, init?: RequestInit) => {
      body = String(init!.body);
      return json({ data: [{ access_token: "short", user_id: "42", permissions: "instagram_business_basic,instagram_business_manage_comments" }] });
    }) as typeof fetch;
    const r = await exchangeCodeForToken({ appId: "a", appSecret: "s", redirectUri: "https://x/cb", code: "CODE#_" }, fetchImpl);
    expect(r).toEqual({ accessToken: "short", userId: "42", permissions: ["instagram_business_basic", "instagram_business_manage_comments"] });
    expect(body).toMatch(/(^|&)code=CODE$/);
    expect(body).not.toContain("%23_");
  });
});
