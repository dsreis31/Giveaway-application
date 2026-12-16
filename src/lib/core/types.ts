/**
 * Core domain types. Everything in src/lib/core is pure (no I/O) so it can be
 * unit-tested and, for the hashing parts, run identically in the browser.
 */

/** A single Instagram comment as retrieved (or as produced by the mock source). */
export interface RawComment {
  /** Instagram comment ID (stable, unique per comment). */
  id: string;
  text: string;
  /** ISO-8601 timestamp from Instagram. */
  timestamp: string;
  /** Commenter username as Instagram returned it. */
  username: string;
  /** Commenter's Instagram-scoped account ID (`from.id`), when the API provides it. */
  userId?: string | null;
  /** Parent comment ID when this comment is a reply. */
  parentId?: string | null;
  likeCount?: number | null;
}

/** Why a participant (or one of their comments) does not qualify. */
export type ExclusionCode =
  | "host"
  | "excluded_username"
  | "replies_only"
  | "missing_keyword"
  | "not_enough_tags"
  | "excluded_word";

export interface Exclusion {
  code: ExclusionCode;
  message: string;
}

export interface CommentEvaluation {
  commentId: string;
  qualifies: boolean;
  isReply: boolean;
  /** Number of distinct accounts tagged (self and host tags don't count). */
  tagCount: number;
  failures: Exclusion[];
}

export interface ParticipantResult {
  /** Stable dedupe key: `id:<igUserId>` or `u:<normalized username>`. */
  key: string;
  username: string;
  userId: string | null;
  commentCount: number;
  commentIds: string[];
  eligible: boolean;
  /** Empty when eligible. */
  exclusions: Exclusion[];
  /** Earliest qualifying comment, or the "closest to qualifying" one when excluded. */
  representativeCommentId: string;
  representativeText: string;
  representativeTimestamp: string;
}

export interface EligibilityStats {
  totalComments: number;
  uniqueParticipants: number;
  eligibleParticipants: number;
  excludedParticipants: number;
  /** Comments that did not create an extra entry because their author already had one. */
  duplicateCommentsRemoved: number;
  repliesIgnored: number;
}

export interface EligibilityResult {
  participants: ParticipantResult[];
  stats: EligibilityStats;
}

export interface HostIdentity {
  username: string | null;
  userId: string | null;
}
