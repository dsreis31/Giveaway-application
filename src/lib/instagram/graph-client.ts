import type { RawComment } from "@/lib/core/types";
import { classifyMetaError, InstagramApiError } from "./errors";
import type { CommentFetchResult, IgMedia, IgProfile, InstagramSource } from "./types";

/**
 * Official Instagram API with Instagram Login (graph.instagram.com).
 *
 * Endpoints used (all read-only):
 *   GET /me                       fields=user_id,username,name,account_type,profile_picture_url
 *   GET /me/media                 the connected account's posts & Reels (cursor paginated)
 *   GET /{media-id}               a single post
 *   GET /{media-id}/comments      top-level comments (max 50 per page) + replies via field expansion
 *   GET /{comment-id}/replies     remaining replies when the expanded list is paginated
 *
 * Permissions: instagram_business_basic + instagram_business_manage_comments
 * (the latter is required to receive commenter usernames).
 */
const GRAPH_HOST = "graph.instagram.com";
const PAGE_LIMIT = 50;
const MAX_PAGES = 5000; // 250k comments: a guard against runaway loops, far above any real post
const MAX_RETRIES = 4;

const MEDIA_FIELDS =
  "id,caption,media_type,media_product_type,permalink,shortcode,timestamp,thumbnail_url,media_url,comments_count";
const COMMENT_BASE = "id,text,timestamp,username,parent_id,like_count";

type FetchLike = typeof fetch;

interface Paged<T> {
  data?: T[];
  paging?: { cursors?: { after?: string }; next?: string };
}

interface GraphComment {
  id: string;
  text?: string;
  timestamp?: string;
  username?: string;
  from?: { id?: string; username?: string };
  parent_id?: string;
  like_count?: number;
  replies?: Paged<GraphComment>;
}

export interface GraphClientOptions {
  accessToken: string;
  version: string;
  fetchImpl?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
}

export class InstagramGraphClient implements InstagramSource {
  readonly kind = "instagram" as const;
  private readonly fetchImpl: FetchLike;
  private readonly sleep: (ms: number) => Promise<void>;
  /** Some API versions/accounts don't expose `from` on comments; we then fall back to username only. */
  private fromFieldSupported = true;

  constructor(private readonly opts: GraphClientOptions) {
    this.fetchImpl = opts.fetchImpl ?? fetch;
    this.sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  private buildUrl(path: string, params: Record<string, string>): URL {
    const url = new URL(`https://${GRAPH_HOST}/${this.opts.version}/${path.replace(/^\//, "")}`);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    url.searchParams.set("access_token", this.opts.accessToken);
    return url;
  }

  /** Paging URLs come from Instagram; only ever follow them on the Graph host over HTTPS. */
  private checkNextUrl(next: string): URL {
    const url = new URL(next);
    if (url.protocol !== "https:" || url.hostname !== GRAPH_HOST) throw new Error("Unexpected pagination URL from Instagram");
    return url;
  }

  private async request<T>(url: URL): Promise<T> {
    let attempt = 0;
    for (;;) {
      let res: Response;
      try {
        res = await this.fetchImpl(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(30_000) });
      } catch (err) {
        if (attempt++ < MAX_RETRIES) {
          await this.sleep(1000 * 2 ** attempt);
          continue;
        }
        throw new InstagramApiError("Could not reach Instagram. Check the internet connection and try again.", {
          kind: "network",
          metaMessage: (err as Error).message,
        });
      }
      const body = await res.json().catch(() => ({}));
      if (res.ok && !(body as { error?: unknown }).error) return body as T;

      const error = classifyMetaError(res.status, body);
      const retryable = error.kind === "rate_limit" || error.kind === "server";
      if (retryable && attempt++ < MAX_RETRIES) {
        const retryAfter = Number(res.headers.get("retry-after"));
        const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2000 * 2 ** attempt;
        if (wait <= 60_000) {
          await this.sleep(wait);
          continue;
        }
      }
      throw error;
    }
  }

  async getProfile(): Promise<IgProfile> {
    type Me = {
      user_id?: string | number;
      id?: string;
      username: string;
      name?: string;
      account_type?: string;
      profile_picture_url?: string;
    };
    // Meta's "Get started" example shows /me wrapped as {"data":[{...}]}; other pages show a flat object. Accept both.
    const raw = await this.request<Me | { data: Me[] }>(
      this.buildUrl("me", { fields: "user_id,username,name,account_type,profile_picture_url" }),
    );
    const me: Me | undefined = "data" in raw && Array.isArray(raw.data) ? raw.data[0] : (raw as Me);
    if (!me?.username) throw new InstagramApiError("Instagram did not return the account's username.", { kind: "bad_request" });
    return {
      userId: String(me.user_id ?? me.id),
      username: me.username,
      name: me.name ?? null,
      accountType: me.account_type ?? null,
      profilePictureUrl: me.profile_picture_url ?? null,
    };
  }

  private mapMedia(m: Record<string, unknown>): IgMedia {
    return {
      id: String(m.id),
      caption: (m.caption as string) ?? null,
      mediaType: (m.media_type as string) ?? null,
      mediaProductType: (m.media_product_type as string) ?? null,
      permalink: (m.permalink as string) ?? null,
      shortcode: (m.shortcode as string) ?? null,
      timestamp: (m.timestamp as string) ?? null,
      thumbnailUrl: (m.thumbnail_url as string) ?? (m.media_type !== "VIDEO" ? (m.media_url as string) : null) ?? null,
      mediaUrl: (m.media_url as string) ?? null,
      commentsCount: typeof m.comments_count === "number" ? m.comments_count : null,
    };
  }

  async listMedia(cursor?: string | null) {
    const params: Record<string, string> = { fields: MEDIA_FIELDS, limit: "24" };
    if (cursor) params.after = cursor;
    const page = await this.request<Paged<Record<string, unknown>>>(this.buildUrl("me/media", params));
    return {
      items: (page.data ?? []).map((m) => this.mapMedia(m)),
      nextCursor: page.paging?.next ? page.paging.cursors?.after ?? null : null,
    };
  }

  async getMedia(mediaId: string): Promise<IgMedia> {
    if (!/^\d+$/.test(mediaId)) throw new InstagramApiError("Invalid media ID.", { kind: "bad_request" });
    return this.mapMedia(await this.request<Record<string, unknown>>(this.buildUrl(mediaId, { fields: MEDIA_FIELDS })));
  }

  /** There is no shortcode lookup endpoint, so we walk the account's own media (newest first). */
  async findMediaByShortcode(shortcode: string): Promise<IgMedia | null> {
    let cursor: string | null = null;
    for (let page = 0; page < 200; page++) {
      const { items, nextCursor } = await this.listMedia(cursor);
      const hit = items.find(
        (m) => m.shortcode === shortcode || (m.permalink ?? "").includes(`/${shortcode}/`),
      );
      if (hit) return hit;
      if (!nextCursor) return null;
      cursor = nextCursor;
    }
    return null;
  }

  private commentFields(): string {
    const base = this.fromFieldSupported ? `${COMMENT_BASE},from` : COMMENT_BASE;
    return `${base},replies.limit(${PAGE_LIMIT}){${base}}`;
  }

  private toRaw(c: GraphComment, parentId?: string): RawComment {
    return {
      id: String(c.id),
      text: c.text ?? "",
      timestamp: c.timestamp ?? new Date(0).toISOString(),
      username: c.username ?? c.from?.username ?? "",
      userId: c.from?.id ? String(c.from.id) : null,
      parentId: c.parent_id ?? parentId ?? null,
      likeCount: c.like_count ?? null,
    };
  }

  async fetchComments(mediaId: string): Promise<CommentFetchResult> {
    const media = await this.getMedia(mediaId);
    const warnings: string[] = [];
    let firstPage: Paged<GraphComment>;
    let url = this.buildUrl(`${mediaId}/comments`, { fields: this.commentFields(), limit: String(PAGE_LIMIT) });
    try {
      firstPage = await this.request<Paged<GraphComment>>(url);
    } catch (err) {
      if (err instanceof InstagramApiError && err.opts.code === 100 && /from/i.test(err.opts.metaMessage ?? "")) {
        this.fromFieldSupported = false;
        warnings.push("Instagram did not provide account IDs for commenters; duplicates were merged by username.");
        url = this.buildUrl(`${mediaId}/comments`, { fields: this.commentFields(), limit: String(PAGE_LIMIT) });
        firstPage = await this.request<Paged<GraphComment>>(url);
      } else throw err;
    }

    const byId = new Map<string, RawComment>();
    let pages = 0;
    let page: Paged<GraphComment> | null = firstPage;
    while (page) {
      pages++;
      for (const c of page.data ?? []) {
        byId.set(String(c.id), this.toRaw(c));
        for (const r of c.replies?.data ?? []) byId.set(String(r.id), this.toRaw(r, String(c.id)));
        // Expanded replies are paginated separately.
        let replyNext = c.replies?.paging?.next;
        while (replyNext) {
          pages++;
          const rp: Paged<GraphComment> = await this.request<Paged<GraphComment>>(this.checkNextUrl(replyNext));
          for (const r of rp.data ?? []) byId.set(String(r.id), this.toRaw(r, String(c.id)));
          replyNext = rp.paging?.next;
          if (pages > MAX_PAGES) break;
        }
      }
      if (pages > MAX_PAGES) {
        warnings.push(`Stopped after ${MAX_PAGES} pages as a safety limit.`);
        break;
      }
      page = page.paging?.next ? await this.request<Paged<GraphComment>>(this.checkNextUrl(page.paging.next)) : null;
    }

    const comments = [...byId.values()];
    const missingUsernames = comments.filter((c) => !c.username).length;
    if (missingUsernames)
      warnings.push(
        `${missingUsernames} comment${missingUsernames === 1 ? "" : "s"} came back without a username (Instagram withholds these without the instagram_business_manage_comments permission). They cannot be entered.`,
      );
    const reported = media.commentsCount ?? null;
    if (reported !== null && comments.length < reported)
      warnings.push(
        `Instagram reports ${reported} comments but returned ${comments.length}. Instagram's API does not return every comment (for example hidden, deleted or restricted ones).`,
      );
    return { comments, pagesFetched: pages, reportedCount: reported, warnings };
  }
}
