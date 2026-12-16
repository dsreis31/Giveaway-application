import { effectiveMinTags, type GiveawayRules } from "./rules";
import { extractMentions, normalizeUsername, phraseMatcher } from "./normalize";
import type {
  CommentEvaluation,
  EligibilityResult,
  Exclusion,
  HostIdentity,
  ParticipantResult,
  RawComment,
} from "./types";

/**
 * Groups comments into unique participants and applies the giveaway rules.
 *
 * ONE ENTRY PER ACCOUNT: comments are grouped by Instagram account ID when the
 * API provides it (falling back to the normalised username). A participant is
 * eligible when AT LEAST ONE of their comments satisfies every comment-level
 * rule; the number of comments never changes their entry count.
 */
export function evaluateEligibility(
  comments: RawComment[],
  rules: GiveawayRules,
  host: HostIdentity,
): EligibilityResult {
  const hostName = host.username ? normalizeUsername(host.username) : null;
  const minTags = effectiveMinTags(rules);
  const keywordOk = phraseMatcher(rules.requiredKeyword, rules.keywordCaseInsensitive);
  const excludedWordMatchers = rules.excludedWords.map((w) => ({ word: w, test: phraseMatcher(w, true) }));
  const excludedNames = new Set(rules.excludedUsernames.map(normalizeUsername).filter(Boolean));

  // Chronological order makes "earliest qualifying comment" and "latest username" well defined.
  const ordered = [...comments].sort(
    (a, b) => a.timestamp.localeCompare(b.timestamp) || a.id.localeCompare(b.id),
  );

  // username -> account ID, so a comment missing `from.id` still merges with the same account.
  const idByUsername = new Map<string, string>();
  for (const c of ordered) if (c.userId) idByUsername.set(normalizeUsername(c.username), c.userId);

  const keyOf = (c: RawComment): { key: string; userId: string | null } => {
    const id = c.userId || idByUsername.get(normalizeUsername(c.username)) || null;
    return id ? { key: `id:${id}`, userId: id } : { key: `u:${normalizeUsername(c.username)}`, userId: null };
  };

  const groups = new Map<string, { userId: string | null; comments: RawComment[] }>();
  for (const c of ordered) {
    if (!normalizeUsername(c.username) && !c.userId) continue; // unattributable comment
    const { key, userId } = keyOf(c);
    const g = groups.get(key) ?? { userId, comments: [] };
    g.comments.push(c);
    groups.set(key, g);
  }

  let repliesIgnored = 0;
  const participants: ParticipantResult[] = [];

  for (const [key, g] of groups) {
    const latest = g.comments[g.comments.length - 1];
    const username = normalizeUsername(latest.username) || key;
    const isHost =
      (host.userId != null && g.userId === host.userId) || (hostName != null && username === hostName) ||
      g.comments.some((c) => hostName != null && normalizeUsername(c.username) === hostName);

    const evals: CommentEvaluation[] = g.comments.map((c) => {
      const isReply = Boolean(c.parentId);
      if (isReply && !rules.includeReplies) repliesIgnored++;
      const mentions = extractMentions(c.text).filter((m) => m !== username && m !== hostName);
      const failures: Exclusion[] = [];
      if (isReply && !rules.includeReplies)
        failures.push({ code: "replies_only", message: "Reply to another comment (replies don't count)" });
      if (rules.requiredKeyword && !keywordOk(c.text))
        failures.push({ code: "missing_keyword", message: `Missing "${rules.requiredKeyword}"` });
      if (mentions.length < minTags)
        failures.push({
          code: "not_enough_tags",
          message: `Tagged ${mentions.length} of ${minTags} required account${minTags === 1 ? "" : "s"}`,
        });
      const bad = excludedWordMatchers.find((m) => m.test(c.text));
      if (bad) failures.push({ code: "excluded_word", message: `Contains excluded word "${bad.word}"` });
      return { commentId: c.id, qualifies: failures.length === 0, isReply, tagCount: mentions.length, failures };
    });

    const byId = new Map(g.comments.map((c) => [c.id, c]));
    let exclusions: Exclusion[] = [];
    let representative: RawComment = g.comments[0];

    if (rules.excludeHost && isHost) {
      exclusions = [{ code: "host", message: "Giveaway host" }];
    } else if (excludedNames.has(username) || g.comments.some((c) => excludedNames.has(normalizeUsername(c.username)))) {
      exclusions = [{ code: "excluded_username", message: "On the excluded accounts list" }];
    } else {
      const firstOk = evals.find((e) => e.qualifies);
      if (firstOk) {
        representative = byId.get(firstOk.commentId)!;
      } else {
        // Closest to qualifying: fewest failures, top-level preferred, earliest first.
        const best = [...evals].sort(
          (a, b) => a.failures.length - b.failures.length || Number(a.isReply) - Number(b.isReply),
        )[0];
        representative = byId.get(best.commentId)!;
        exclusions = evals.every((e) => e.isReply) && !rules.includeReplies
          ? [{ code: "replies_only", message: "Only replied to other comments (replies don't count)" }]
          : best.failures;
      }
    }

    participants.push({
      key,
      username,
      userId: g.userId,
      commentCount: g.comments.length,
      commentIds: g.comments.map((c) => c.id),
      eligible: exclusions.length === 0,
      exclusions,
      representativeCommentId: representative.id,
      representativeText: representative.text,
      representativeTimestamp: representative.timestamp,
    });
  }

  participants.sort((a, b) => a.username.localeCompare(b.username) || a.key.localeCompare(b.key));
  const eligible = participants.filter((p) => p.eligible).length;
  const counted = [...groups.values()].reduce((n, g) => n + g.comments.length, 0);

  return {
    participants,
    stats: {
      totalComments: comments.length,
      uniqueParticipants: participants.length,
      eligibleParticipants: eligible,
      excludedParticipants: participants.length - eligible,
      duplicateCommentsRemoved: counted - participants.length,
      repliesIgnored,
    },
  };
}
