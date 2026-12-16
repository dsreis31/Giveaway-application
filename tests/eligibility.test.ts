import { describe, expect, it } from "vitest";
import { evaluateEligibility } from "@/lib/core/eligibility";
import { extractMentions, normalizeUsername, phraseMatcher } from "@/lib/core/normalize";
import { DEFAULT_RULES, parseRules, type GiveawayRules } from "@/lib/core/rules";
import type { RawComment } from "@/lib/core/types";

let n = 0;
function c(username: string, text: string, extra: Partial<RawComment> = {}): RawComment {
  n++;
  return {
    id: extra.id ?? `c${n}`,
    text,
    username,
    timestamp: extra.timestamp ?? new Date(Date.UTC(2026, 0, 1, 0, 0, n)).toISOString(),
    userId: extra.userId === undefined ? `uid_${username.toLowerCase()}` : extra.userId,
    parentId: extra.parentId ?? null,
  };
}
const host = { username: "diogoscents", userId: "uid_diogoscents" };
const rules = (r: Partial<GiveawayRules> = {}) => parseRules({ ...DEFAULT_RULES, ...r });

describe("one entry per unique account", () => {
  it("15 + 1 + 8 comments from three accounts = three participants", () => {
    const comments = [
      ...Array.from({ length: 15 }, (_, i) => c("john", `entry ${i}`)),
      c("maria", "me please"),
      ...Array.from({ length: 8 }, (_, i) => c("alex", `pick me ${i}`)),
    ];
    const r = evaluateEligibility(comments, rules(), host);
    expect(r.stats.totalComments).toBe(24);
    expect(r.stats.uniqueParticipants).toBe(3);
    expect(r.stats.eligibleParticipants).toBe(3);
    expect(r.stats.duplicateCommentsRemoved).toBe(21);
    expect(r.participants.find((p) => p.username === "john")!.commentCount).toBe(15);
  });

  it("dedupes by account ID even when the username changed between comments", () => {
    const r = evaluateEligibility(
      [c("old_name", "hi", { userId: "123" }), c("new_name", "hi again", { userId: "123" })],
      rules(),
      host,
    );
    expect(r.participants).toHaveLength(1);
    expect(r.participants[0].username).toBe("new_name");
    expect(r.participants[0].key).toBe("id:123");
  });

  it("falls back to case-insensitive username when no account ID is available", () => {
    const r = evaluateEligibility(
      [c("Maria", "a", { userId: null }), c("maria", "b", { userId: null }), c("@MARIA ", "c", { userId: null })],
      rules(),
      host,
    );
    expect(r.participants).toHaveLength(1);
    expect(r.participants[0].key).toBe("u:maria");
  });

  it("merges a comment without an ID into the same account when the username is known", () => {
    const r = evaluateEligibility([c("maria", "a", { userId: "9" }), c("maria", "b", { userId: null })], rules(), host);
    expect(r.participants).toHaveLength(1);
    expect(r.participants[0].key).toBe("id:9");
  });
});

describe("eligibility rules", () => {
  it("qualifies a participant if at least ONE comment satisfies the rules", () => {
    const r = evaluateEligibility(
      [c("ana", "love it"), c("ana", "@bob @carl done!")],
      rules({ requireTagging: true, minTags: 2 }),
      host,
    );
    const ana = r.participants[0];
    expect(ana.eligible).toBe(true);
    expect(ana.representativeText).toBe("@bob @carl done!");
  });

  it("excludes the host by default and allows them when turned off", () => {
    const comments = [c("DiogoScents", "Good luck everyone!"), c("fan", "yay")];
    expect(evaluateEligibility(comments, rules(), host).participants.find((p) => p.username === "diogoscents")!.eligible).toBe(false);
    expect(evaluateEligibility(comments, rules({ excludeHost: false }), host).stats.eligibleParticipants).toBe(2);
  });

  it("ignores replies by default; counts them when enabled", () => {
    const top = c("fan", "@a nice");
    const reply = c("replier", "@x me", { parentId: top.id });
    const r1 = evaluateEligibility([top, reply], rules(), host);
    const rep = r1.participants.find((p) => p.username === "replier")!;
    expect(rep.eligible).toBe(false);
    expect(rep.exclusions[0].code).toBe("replies_only");
    expect(r1.stats.repliesIgnored).toBe(1);
    expect(evaluateEligibility([top, reply], rules({ includeReplies: true }), host).stats.eligibleParticipants).toBe(2);
  });

  it("requires a keyword/hashtag as a whole token, case-insensitive by default", () => {
    const cs = [c("a", "Entering #GiveAway!"), c("b", "#giveaways rock"), c("d", "no tag")];
    const r = evaluateEligibility(cs, rules({ requiredKeyword: "#giveaway" }), host);
    expect(r.participants.filter((p) => p.eligible).map((p) => p.username)).toEqual(["a"]);
    const strict = evaluateEligibility(cs, rules({ requiredKeyword: "#giveaway", keywordCaseInsensitive: false }), host);
    expect(strict.stats.eligibleParticipants).toBe(0);
  });

  it("counts distinct tagged accounts, ignoring self-tags, host tags, repeats and e-mails", () => {
    const r = evaluateEligibility(
      [
        c("ana", "@ana @diogoscents @bob @bob"), // only bob counts
        c("ben", "me@mail.com @carl. @dora"), // carl + dora
      ],
      rules({ requireTagging: true, minTags: 2 }),
      host,
    );
    expect(r.participants.find((p) => p.username === "ana")!.eligible).toBe(false);
    expect(r.participants.find((p) => p.username === "ana")!.exclusions[0].message).toMatch(/Tagged 1 of 2/);
    expect(r.participants.find((p) => p.username === "ben")!.eligible).toBe(true);
  });

  it("requireTagging means at least one tag even if minTags is 0", () => {
    const r = evaluateEligibility([c("x", "no tags")], rules({ requireTagging: true, minTags: 0 }), host);
    expect(r.stats.eligibleParticipants).toBe(0);
  });

  it("excludes comments containing excluded words, but another clean comment still qualifies", () => {
    const r = evaluateEligibility(
      [c("spammy", "follow4follow"), c("mixed", "Follow4Follow"), c("mixed", "love this")],
      rules({ excludedWords: ["follow4follow"] }),
      host,
    );
    expect(r.participants.find((p) => p.username === "spammy")!.eligible).toBe(false);
    expect(r.participants.find((p) => p.username === "mixed")!.eligible).toBe(true);
  });

  it("excludes listed usernames regardless of @ or case", () => {
    const r = evaluateEligibility([c("Cousin_Joe", "hi"), c("pal", "hi")], rules({ excludedUsernames: ["@cousin_joe"] }), host);
    const joe = r.participants.find((p) => p.username === "cousin_joe")!;
    expect(joe.eligible).toBe(false);
    expect(joe.exclusions[0].code).toBe("excluded_username");
  });

  it("keeps every original comment ID for audit", () => {
    const r = evaluateEligibility([c("a", "1", { id: "x1" }), c("a", "2", { id: "x2" })], rules(), host);
    expect(r.participants[0].commentIds).toEqual(["x1", "x2"]);
  });
});

describe("rules schema", () => {
  it("has the required defaults", () => {
    expect(DEFAULT_RULES).toMatchObject({
      oneEntryPerParticipant: true,
      excludeHost: true,
      includeReplies: false,
      requireTagging: false,
      requiredKeyword: "",
      excludedUsernames: [],
      winnerCount: 1,
      backupCount: 2,
    });
  });
  it("cannot turn off one-entry-per-participant", () => {
    expect(() => parseRules({ oneEntryPerParticipant: false })).toThrow();
  });
});

describe("normalisation helpers", () => {
  it("normalises usernames", () => expect(normalizeUsername("  @@DiogoScents ")).toBe("diogoscents"));
  it("extracts mentions", () => expect(extractMentions("hey @A.b_c, @x.. and @A.B_C")).toEqual(["a.b_c", "x"]));
  it("phrase matcher respects word boundaries", () => {
    expect(phraseMatcher("win", true)("I want to WIN!")).toBe(true);
    expect(phraseMatcher("win", true)("winter scents")).toBe(false);
  });
});
