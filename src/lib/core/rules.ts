import { z } from "zod";

/**
 * Giveaway rules. Validated on every write (API) and every read (DB).
 *
 * `oneEntryPerParticipant` is a literal `true`: the app cannot be configured to
 * give anyone more than one entry. It is stored so it appears in the hashed
 * configuration and on the certificate.
 */
const usernameList = z
  .array(z.string().trim().min(1).max(64))
  .max(500)
  .default([]);

export const RulesSchema = z.object({
  oneEntryPerParticipant: z.literal(true).default(true),
  excludeHost: z.boolean().default(true),
  includeReplies: z.boolean().default(false),
  requireTagging: z.boolean().default(false),
  /** Minimum distinct accounts tagged. Only enforced when requireTagging is on (then at least 1). */
  minTags: z.number().int().min(0).max(20).default(1),
  requiredKeyword: z.string().trim().max(100).default(""),
  keywordCaseInsensitive: z.boolean().default(true),
  excludedUsernames: usernameList,
  excludedWords: z.array(z.string().trim().min(1).max(64)).max(200).default([]),
  winnerCount: z.number().int().min(1).max(50).default(1),
  backupCount: z.number().int().min(0).max(50).default(2),
});

export type GiveawayRules = z.infer<typeof RulesSchema>;

export const DEFAULT_RULES: GiveawayRules = RulesSchema.parse({});

export function parseRules(input: unknown): GiveawayRules {
  return RulesSchema.parse(input ?? {});
}

/** Tag minimum actually applied by the engine. */
export function effectiveMinTags(rules: GiveawayRules): number {
  return rules.requireTagging ? Math.max(1, rules.minTags) : 0;
}

/** Human-readable rule list (results page, certificate). */
export function describeRules(rules: GiveawayRules): string[] {
  const out = ["One entry per unique Instagram account, no matter how many comments"];
  out.push(rules.excludeHost ? "Giveaway host excluded" : "Giveaway host allowed to enter");
  out.push(rules.includeReplies ? "Replies to other comments count" : "Replies to other comments do not count");
  const tags = effectiveMinTags(rules);
  if (tags > 0) out.push(`Must tag at least ${tags} other account${tags === 1 ? "" : "s"} in one comment`);
  if (rules.requiredKeyword)
    out.push(
      `Must include "${rules.requiredKeyword}"${rules.keywordCaseInsensitive ? " (any capitalisation)" : " (exact capitalisation)"}`,
    );
  if (rules.excludedWords.length) out.push(`Comments containing ${rules.excludedWords.map((w) => `"${w}"`).join(", ")} don't count`);
  if (rules.excludedUsernames.length)
    out.push(`Excluded accounts: ${rules.excludedUsernames.map((u) => "@" + u.replace(/^@/, "")).join(", ")}`);
  out.push(`${rules.winnerCount} winner${rules.winnerCount === 1 ? "" : "s"} · ${rules.backupCount} backup${rules.backupCount === 1 ? "" : "s"}`);
  return out;
}
