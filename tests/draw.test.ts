import { describe, expect, it } from "vitest";
import { DrawError, selectWinners } from "@/lib/core/draw";
import { canonicalJson, hashCanonical } from "@/lib/core/canonical";
import {
  BUNDLE_FORMAT,
  CONFIG_FORMAT,
  RECORD_FORMAT,
  buildSnapshot,
  verifyBundle,
  type ConfigRecord,
  type DrawRecord,
  type VerificationBundle,
} from "@/lib/core/verification";
import { DEFAULT_RULES } from "@/lib/core/rules";

const pool = (k: number) => Array.from({ length: k }, (_, i) => `id:${String(i).padStart(4, "0")}`);

describe("selectWinners", () => {
  it("picks distinct winners and backups from the pool", () => {
    for (let t = 0; t < 200; t++) {
      const p = pool(10);
      const { winners, backups } = selectWinners(p, 3, 4);
      const all = [...winners, ...backups];
      expect(winners).toHaveLength(3);
      expect(backups).toHaveLength(4);
      expect(new Set(all).size).toBe(7);
      all.forEach((k) => expect(p).toContain(k));
    }
  });

  it("caps backups at the remaining pool size", () => {
    const r = selectWinners(pool(3), 2, 5);
    expect(r.winners).toHaveLength(2);
    expect(r.backups).toHaveLength(1);
  });

  it("refuses when there are fewer eligible participants than winners", () => {
    expect(() => selectWinners(pool(1), 2, 0)).toThrow(DrawError);
    expect(() => selectWinners([], 1, 0)).toThrow(DrawError);
  });

  it("refuses a pool with duplicate entries (one entry per participant)", () => {
    expect(() => selectWinners(["id:1", "id:1", "id:2"], 1, 0)).toThrow(/duplicates/);
  });

  it("rejects an out-of-range random source", () => {
    expect(() => selectWinners(pool(5), 1, 0, () => 99)).toThrow(/out-of-range/);
  });

  it("uses only the injected RNG range [i, n) — deterministic with a fixed source", () => {
    // Always pick the last element: winners come from the end of the pool.
    const r = selectWinners(pool(5), 1, 2, (_min, max) => max - 1);
    expect(r.winners).toEqual(["id:0004"]);
    expect(r.backups).toEqual(["id:0000", "id:0001"]);
  });

  it("is uniform: every participant wins about equally often (chi-square)", () => {
    const k = 8;
    const trials = 40_000;
    const p = pool(k);
    const wins = new Map(p.map((x) => [x, 0]));
    for (let t = 0; t < trials; t++) {
      const { winners } = selectWinners(p, 1, 0);
      wins.set(winners[0], wins.get(winners[0])! + 1);
    }
    const expected = trials / k;
    const chi2 = [...wins.values()].reduce((s, o) => s + (o - expected) ** 2 / expected, 0);
    // df = 7; p = 0.001 critical value ≈ 24.32. A fair RNG fails this ~0.1% of runs.
    expect(chi2).toBeLessThan(24.32);
  });

  it("is uniform for the 2nd pick too (no position bias for multiple winners)", () => {
    const k = 6;
    const trials = 30_000;
    const p = pool(k);
    const second = new Map(p.map((x) => [x, 0]));
    for (let t = 0; t < trials; t++) {
      const { winners } = selectWinners(p, 2, 0);
      second.set(winners[1], second.get(winners[1])! + 1);
    }
    const expected = trials / k;
    const chi2 = [...second.values()].reduce((s, o) => s + (o - expected) ** 2 / expected, 0);
    expect(chi2).toBeLessThan(20.52); // df = 5, p = 0.001
  });
});

describe("canonical hashing", () => {
  it("is independent of key order", async () => {
    expect(canonicalJson({ b: 1, a: [2, { d: 1, c: 2 }] })).toBe('{"a":[2,{"c":2,"d":1}],"b":1}');
    expect(await hashCanonical({ a: 1, b: 2 })).toBe(await hashCanonical({ b: 2, a: 1 }));
  });
  it("matches a known SHA-256 value", async () => {
    // sha256('{"a":1}')
    expect(await hashCanonical({ a: 1 })).toBe("015abd7f5cc57a2dd94b7590f04ad8084273905ee33ec5cebeae62276a97f862");
  });
});

async function makeBundle(): Promise<VerificationBundle> {
  const snapshot = buildSnapshot("g1", "m1", [
    { key: "id:3", username: "c", entryCommentId: "c3" },
    { key: "id:1", username: "a", entryCommentId: "c1" },
    { key: "id:2", username: "b", entryCommentId: "c2" },
  ]);
  const config: ConfigRecord = {
    format: CONFIG_FORMAT,
    giveawayId: "g1",
    giveawayName: "Test",
    mediaId: "m1",
    postUrl: null,
    dataSource: "demo",
    hostUsername: "diogoscents",
    rules: { ...DEFAULT_RULES, winnerCount: 1, backupCount: 2 },
    stats: { totalComments: 5, uniqueParticipants: 3, eligibleParticipants: 3, excludedParticipants: 0, duplicateCommentsRemoved: 2, repliesIgnored: 0 },
    commentsImportedAt: "2026-01-01T00:00:00.000Z",
  };
  const record: DrawRecord = {
    format: RECORD_FORMAT,
    giveawayId: "g1",
    drawnAt: "2026-01-01T00:00:01.000Z",
    algorithm: "test",
    snapshotHash: await hashCanonical(snapshot),
    configHash: await hashCanonical(config),
    winners: ["id:2"],
    backups: ["id:3", "id:1"],
  };
  return {
    format: BUNDLE_FORMAT,
    snapshot,
    config,
    record,
    hashes: { snapshotHash: record.snapshotHash, configHash: record.configHash, recordHash: await hashCanonical(record) },
  };
}

describe("verification bundle", () => {
  it("snapshot is sorted by key", async () => {
    const b = await makeBundle();
    expect(b.snapshot.participants.map((p) => p.key)).toEqual(["id:1", "id:2", "id:3"]);
  });
  it("verifies an untouched bundle", async () => {
    const r = await verifyBundle(await makeBundle());
    expect(r.checks.filter((c) => !c.ok)).toEqual([]);
    expect(r.ok).toBe(true);
  });
  it("detects a participant added after the draw", async () => {
    const b = await makeBundle();
    b.snapshot.participants.push({ key: "id:4", username: "sneaky", entryCommentId: "c9" });
    b.snapshot.participantCount = 4;
    const r = await verifyBundle(b);
    expect(r.ok).toBe(false);
    expect(r.checks.find((c) => c.label.startsWith("Participant list matches"))!.ok).toBe(false);
  });
  it("detects a changed winner", async () => {
    const b = await makeBundle();
    b.record.winners = ["id:1"];
    expect((await verifyBundle(b)).ok).toBe(false);
  });
  it("detects changed rules", async () => {
    const b = await makeBundle();
    b.config.rules.requiredKeyword = "secret";
    expect((await verifyBundle(b)).ok).toBe(false);
  });
});
