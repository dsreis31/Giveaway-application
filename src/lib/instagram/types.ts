import type { RawComment } from "@/lib/core/types";

export interface IgProfile {
  /** Instagram professional account ID (`user_id`). */
  userId: string;
  username: string;
  name?: string | null;
  accountType?: string | null;
  profilePictureUrl?: string | null;
}

export interface IgMedia {
  id: string;
  caption?: string | null;
  mediaType?: string | null;
  mediaProductType?: string | null;
  permalink?: string | null;
  shortcode?: string | null;
  timestamp?: string | null;
  thumbnailUrl?: string | null;
  mediaUrl?: string | null;
  commentsCount?: number | null;
}

export interface CommentFetchResult {
  comments: RawComment[];
  pagesFetched: number;
  /** comments_count as reported by Instagram for the media (includes replies). */
  reportedCount: number | null;
  warnings: string[];
}

/** Implemented by the official Instagram API client and by the demo source. */
export interface InstagramSource {
  readonly kind: "instagram" | "demo";
  getProfile(): Promise<IgProfile>;
  listMedia(cursor?: string | null): Promise<{ items: IgMedia[]; nextCursor: string | null }>;
  getMedia(mediaId: string): Promise<IgMedia>;
  findMediaByShortcode(shortcode: string): Promise<IgMedia | null>;
  fetchComments(mediaId: string): Promise<CommentFetchResult>;
}
