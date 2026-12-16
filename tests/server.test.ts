import { beforeEach, describe, expect, it } from "vitest";
import { openDatabase, setDbForTests } from "@/lib/server/db";
import {
  createGiveaway,
  getDrawResult,
  getVerificationBundle,
  importComments,
  listParticipants,
  performDraw,
  previewDraw,
  updateRules,
  deleteGiveaway,
  getGiveaway,
} from "@/lib/server/giveaways";
import { DemoInstagramSource } from "@/lib/instagram/demo-source";
import { verifyBundle } from "@/lib/core/verification";
import { decryptSecret, encryptSecret } from "@/lib/server/crypto";
import { csvCell } from "@/lib/core/csv";
import type { InstagramSource } from "@/lib/instagram/types";
import type { RawComment } from "@/lib/core/types";

const demo = new DemoInstagramSource();
let db: ReturnType<typeof openDatabase>;

beforeEach(() => {
  db = openDatabase(":memory:");
  setDbForTests(db);
});

/** A fake source returning a fixed comment list. */
function fixedSource(comments: RawComment[]): InstagramSource {
  return {
    kind: "demo",
    getProfile: async () => ({ userId: "host", username: "diogoscents" }),
    listMedia: async () => ({ items: [], nextCursor: null }),
    getMedia: async (id) => ({ id }),
    findMediaByShortcode: async () => ({ id: "555", shortcode: "ABCDE" }),
    fetchComments: async () => ({ comments, pagesFetched: 1, reportedCount: comments.length, warnings: [] }),
  };
}
const cm = (id: string, username: string, text = "hi", userId: string | null = `u_${username}`): RawComment => ({
  id,
  username,
  text,
  userId,
  timestamp: `2026-01-01T00:00:${id.padStart(2, "0")}.000Z`,
});

describe("giveaway lifecycle (demo data)", () => {
  it("creates, imports, previews, draws once, and verifies", async () => {
    const id = await createGiveaway({ name: "Holiday", mediaRef: "https://www.instagram.com/reel/DEMOgift2026/" }, demo);
    const g = getGiveaway(id)!;
    expect(g.dataSource).toBe("demo");
    expect(g.stats!.uniqueParticipants).toBeLessThan(g.stats!.totalComments);
    const preview = previewDraw(id);
    const result = performDraw(id, preview.snapshotHash);
    expect(result.winners).toHaveLength(1);
    expect(result.backups).toHaveLength(2);
    expect(result.snapshotHash).toBe(preview.snapshotHash);

    // Second draw refused (app check + DB primary key).
    expect(() => performDraw(id, null)).toThrow(/already been drawn/);
    expect(() =>
      db.prepare("INSERT INTO draws (giveaway_id, drawn_at, algorithm, snapshot_json, snapshot_hash, config_json, config_hash, record_json, record_hash) VALUES (?,?,?,?,?,?,?,?,?)").run(id, "x", "x", "{}", "x", "{}", "x", "{}", "x"),
    ).toThrow(/UNIQUE|PRIMARY/);

    const bundle = getVerificationBundle(id)!;
    const v = await verifyBundle(bundle);
    expect(v.checks.filter((c) => !c.ok)).toEqual([]);
    expect(getDrawResult(id)!.recordHash).toBe(bundle.hashes.recordHash);
  });

  it("freezes everything after the draw (database triggers)", async () => {
    const id = await createGiveaway({ name: "Freeze", mediaRef: "DEMOtiny".replace(/^/, "https://instagram.com/p/") }, demo);
    performDraw(id, null);
    expect(() => db.prepare("UPDATE draws SET record_hash = 'x' WHERE giveaway_id = ?").run(id)).toThrow(/immutable/);
    expect(() => db.prepare("DELETE FROM draws").run()).toThrow(/immutable/);
    expect(() => db.prepare("DELETE FROM participants WHERE giveaway_id = ?").run(id)).toThrow(/frozen/);
    expect(() => db.prepare("UPDATE giveaways SET rules_json = '{}' WHERE id = ?").run(id)).toThrow(/already drawn/);
    expect(() => updateRules(id, {})).toThrow(/already been drawn/);
    await expect(importComments(id, demo)).rejects.toThrow(/already been drawn/);
    expect(() => deleteGiveaway(id)).toThrow(/kept permanently/);
  });

  it("refuses to draw if the participant list changed after it was shown", async () => {
    const id = await createGiveaway({ name: "Changed", mediaRef: "https://instagram.com/p/DEMOsampler/" }, demo);
    const before = previewDraw(id).snapshotHash;
    updateRules(id, { requiredKeyword: "#DSgiveaway" });
    expect(() => performDraw(id, before)).toThrow(/changed since/);
  });

  it("rejects links to posts the account does not own", async () => {
    await expect(createGiveaway({ name: "x", mediaRef: "https://www.instagram.com/p/NOTMINE123/" }, demo)).rejects.toThrow(/wasn't found/);
    await expect(createGiveaway({ name: "x", mediaRef: "https://evil.example.com/p/DEMOtiny/" }, demo)).rejects.toThrow(/doesn't look like/);
  });
});

describe("one entry per account at the database level", () => {
  it("stores one participant row per account however many comments", async () => {
    const comments = [
      ...Array.from({ length: 15 }, (_, i) => cm(String(i + 1), "john")),
      cm("16", "maria"),
      ...Array.from({ length: 8 }, (_, i) => cm(String(17 + i), "alex")),
    ];
    const id = await createGiveaway({ name: "Dedupe", mediaRef: "https://instagram.com/p/ABCDE/" }, fixedSource(comments));
    const ps = listParticipants(id);
    expect(ps).toHaveLength(3);
    expect(getGiveaway(id)!.stats!.totalComments).toBe(24);
    expect((db.prepare("SELECT count(*) AS n FROM comments WHERE giveaway_id = ?").get(id) as { n: number }).n).toBe(24);
    // A manual duplicate insert is rejected by the unique constraints.
    expect(() =>
      db.prepare("INSERT INTO participants (giveaway_id, participant_key, username, ig_user_id, comment_count, eligible, exclusions_json, representative_comment_id, representative_text, representative_timestamp) VALUES (?,?,?,?,?,?,?,?,?,?)")
        .run(id, "id:other", "john2", "u_john", 1, 1, "[]", "x", "x", "x"),
    ).toThrow(/UNIQUE/);
  });

  it("refuses to draw more winners than eligible participants", async () => {
    const id = await createGiveaway({ name: "Small", mediaRef: "https://instagram.com/p/ABCDE/" }, fixedSource([cm("1", "solo")]));
    updateRules(id, { winnerCount: 2 });
    expect(() => performDraw(id, null)).toThrow(/Only 1 eligible participant for 2 winners/);
    expect(getGiveaway(id)!.status).toBe("ready"); // nothing was written
  });

  it("winners and backups are all distinct with many winners", async () => {
    const comments = Array.from({ length: 40 }, (_, i) => cm(String(i + 1), `user${i % 20}`));
    const id = await createGiveaway({ name: "Multi", mediaRef: "https://instagram.com/p/ABCDE/" }, fixedSource(comments));
    updateRules(id, { winnerCount: 5, backupCount: 5 });
    const r = performDraw(id, null);
    const keys = [...r.winners, ...r.backups].map((w) => w.key);
    expect(new Set(keys).size).toBe(10);
    expect(r.eligibleCount).toBe(20);
  });
});

describe("security helpers", () => {
  it("encrypts tokens with authenticated encryption", () => {
    const key = Buffer.alloc(32, 7);
    const enc = encryptSecret("IGAA-secret-token", key);
    expect(enc).not.toContain("IGAA");
    expect(decryptSecret(enc, key)).toBe("IGAA-secret-token");
    const tampered = enc.slice(0, -2) + (enc.endsWith("A") ? "B" : "A") + enc.slice(-1);
    expect(() => decryptSecret(tampered, key)).toThrow();
  });
  it("neutralises spreadsheet formulas in CSV", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("@john")).toBe("'@john");
    expect(csvCell("a,b")).toBe('"a,b"');
  });
});
