/**
 * Username / text normalisation shared by the eligibility engine.
 */

/** Instagram usernames: letters, digits, periods, underscores; max 30 chars; case-insensitive. */
export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, "").toLowerCase();
}

const MENTION_RE = /(?<![\p{L}\p{N}_.@])@([A-Za-z0-9._]{1,30})/gu;

/**
 * Distinct accounts mentioned in a comment, normalised.
 * - Ignores e-mail-like strings (`me@site.com`) because the @ must not follow a word character.
 * - Drops trailing periods ("thanks @maria." → "maria"), since usernames can't end with one.
 */
export function extractMentions(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(MENTION_RE)) {
    const name = normalizeUsername(m[1].replace(/\.+$/, ""));
    if (name) out.add(name);
  }
  return [...out];
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const WORD_CHAR = /[\p{L}\p{N}_]/u;

/**
 * Builds a matcher that finds `phrase` as a whole token: "#giveaway" matches
 * "#giveaway!" but not "#giveaways"; "win" does not match "winter".
 */
export function phraseMatcher(phrase: string, caseInsensitive: boolean): (text: string) => boolean {
  const p = phrase.trim();
  if (!p) return () => true;
  const start = WORD_CHAR.test(p[0]) ? "(?<![\\p{L}\\p{N}_])" : "";
  const end = WORD_CHAR.test(p[p.length - 1]) ? "(?![\\p{L}\\p{N}_])" : "";
  const re = new RegExp(start + escapeRegExp(p) + end, caseInsensitive ? "iu" : "u");
  return (text: string) => re.test(text.normalize("NFC"));
}
