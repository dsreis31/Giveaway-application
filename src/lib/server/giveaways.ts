import "server-only";
import { randomUUID } from "node:crypto";
import { getDb } from "./db";
import { hashCanonicalSync } from "./crypto";
import { getInstagramSource } from "./account";
import { evaluateEligibility } from "@/lib/core/eligibility";
import { ALGORITHM_VERSION, DrawError, selectWinners, type RandomIntFn } from "@/lib/core/draw";
import { parseRules, DEFAULT_RULES, type GiveawayRules } from "@/lib/core/rules";
import type { EligibilityStats, Exclusion, RawComment } from "@/lib/core/types";
import {
  BUNDLE_FORMAT,
  CONFIG_FORMAT,
  RECORD_FORMAT,
  buildSnapshot,
  type ConfigRecord,
  type DrawRecord,
  type Snapshot,
  type VerificationBundle,
} from "@/lib/core/verification";
import { parseMediaReference } from "@/lib/instagram/url";
import type { IgMedia, InstagramSource } from "@/lib/instagram/types";

export class UserError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export type GiveawayStatus = "draft" | "ready" | "drawn";

export interface Giveaway {
  id: string;
  name: string;
  dataSource: "instagram" | "demo";
  mediaId: string;
  permalink: string | null;
  shortcode: string | null;
  caption: string | null;
  mediaType: string | null;
  mediaProductType: string | null;
  thumbnailUrl: string | null;
  mediaTimestamp: string | null;
  hostUsername: string | null;
  hostUserId: string | null;
  rules: GiveawayRules;
  status: GiveawayStatus;
  commentsImportedAt: string | null;
  commentsReportedCount: number | null;
  stats: EligibilityStats | null;
  createdAt: string;
  updatedAt: string;
}

interface GiveawayRow {
  id: string;
  name: string;
  data_source: "instagram" | "demo";
  media_id: string;
  permalink: string | null;
  shortcode: string | null;
  caption: string | null;
  media_type: string | null;
  media_product_type: string | null;
  thumbnail_url: string | null;
  media_timestamp: string | null;
  host_username: string | null;
  host_user_id: string | null;
  rules_json: string;
  status: GiveawayStatus;
  comments_imported_at: string | null;
  comments_reported_count: number | null;
  stats_json: string | null;
  created_at: string;
  updated_at: string;
}

function toGiveaway(r: GiveawayRow): Giveaway {
  return {
    id: r.id,
    name: r.name,
    dataSource: r.data_source,
    mediaId: r.media_id,
    permalink: r.permalink,
    shortcode: r.shortcode,
    caption: r.caption,
    mediaType: r.media_type,
    mediaProductType: r.media_product_type,
    thumbnailUrl: r.thumbnail_url,
    mediaTimestamp: r.media_timestamp,
    hostUsername: r.host_username,
    hostUserId: r.host_user_id,
    rules: parseRules(JSON.parse(r.rules_json)),
    status: r.status,
    commentsImportedAt: r.comments_imported_at,
    commentsReportedCount: r.comments_reported_count,
    stats: r.stats_json ? (JSON.parse(r.stats_json) as EligibilityStats) : null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function audit(giveawayId: string | null, event: string, detail?: unknown) {
  getDb()
    .prepare("INSERT INTO audit_log (giveaway_id, at, event, detail) VALUES (?, ?, ?, ?)")
    .run(giveawayId, new Date().toISOString(), event, detail === undefined ? null : JSON.stringify(detail));
}

export function listGiveaways(): Giveaway[] {
  const rows = getDb().prepare("SELECT * FROM giveaways ORDER BY created_at DESC").all() as GiveawayRow[];
  return rows.map(toGiveaway);
}

export function getGiveaway(id: string): Giveaway | null {
  const r = getDb().prepare("SELECT * FROM giveaways WHERE id = ?").get(id) as GiveawayRow | undefined;
  return r ? toGiveaway(r) : null;
}

function mustGet(id: string): Giveaway {
  const g = getGiveaway(id);
  if (!g) throw new UserError("Giveaway not found.", 404);
  return g;
}

async function resolveMedia(source: InstagramSource, ref: string): Promise<IgMedia> {
  const parsed = parseMediaReference(ref);
  if (!parsed) throw new UserError("That doesn't look like an Instagram post or Reel link.");
  const media =
    parsed.kind === "mediaId" ? await source.getMedia(parsed.mediaId) : await source.findMediaByShortcode(parsed.shortcode);
  if (!media)
    throw new UserError(
      "That post wasn't found on your connected Instagram account. Only posts and Reels you own can be used.",
      404,
    );
  return media;
}

/** Create a giveaway for one of the connected account's posts and import its comments. */
export async function createGiveaway(input: { name: string; mediaRef: string }, source?: InstagramSource): Promise<string> {
  const name = input.name.trim();
  if (!name || name.length > 120) throw new UserError("Give the giveaway a name (up to 120 characters).");
  const src = source ?? (await getInstagramSource());
  const [profile, media] = await Promise.all([src.getProfile(), resolveMedia(src, input.mediaRef)]);
  const id = randomUUID();
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO giveaways (id, name, data_source, media_id, permalink, shortcode, caption, media_type, media_product_type,
        thumbnail_url, media_timestamp, host_username, host_user_id, rules_json, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)`,
    )
    .run(
      id,
      name,
      src.kind,
      media.id,
      media.permalink ?? null,
      media.shortcode ?? null,
      media.caption ?? null,
      media.mediaType ?? null,
      media.mediaProductType ?? null,
      media.thumbnailUrl ?? null,
      media.timestamp ?? null,
      profile.username,
      profile.userId,
      JSON.stringify(DEFAULT_RULES),
      now,
      now,
    );
  audit(id, "created", { mediaId: media.id, source: src.kind });
  await importComments(id, src);
  return id;
}

/** (Re)import all comments. Not allowed once drawn. */
export async function importComments(id: string, source?: InstagramSource) {
  const g = mustGet(id);
  if (g.status === "drawn") throw new UserError("This giveaway has already been drawn; its comments are frozen.", 409);
  const src = source ?? (await getInstagramSource());
  if (src.kind !== g.dataSource) throw new UserError("This giveaway was created with a different data source (demo vs Instagram).", 409);
  const result = await src.fetchComments(g.mediaId);
  const db = getDb();
  db.transaction(() => {
    db.prepare("DELETE FROM participants WHERE giveaway_id = ?").run(id);
    db.prepare("DELETE FROM comments WHERE giveaway_id = ?").run(id);
    db.prepare(
      "UPDATE giveaways SET comments_imported_at = ?, comments_reported_count = ?, updated_at = ? WHERE id = ?",
    ).run(new Date().toISOString(), result.reportedCount, new Date().toISOString(), id);
    writeEvaluation(id, result.comments, g.rules, { username: g.hostUsername, userId: g.hostUserId }, true);
  })();
  audit(id, "comments_imported", { count: result.comments.length, pages: result.pagesFetched, warnings: result.warnings });
  return { imported: result.comments.length, warnings: result.warnings };
}

function loadComments(id: string): RawComment[] {
  const rows = getDb()
    .prepare("SELECT comment_id, username, ig_user_id, text, timestamp, parent_id, like_count FROM comments WHERE giveaway_id = ?")
    .all(id) as { comment_id: string; username: string; ig_user_id: string | null; text: string; timestamp: string; parent_id: string | null; like_count: number | null }[];
  return rows.map((r) => ({
    id: r.comment_id,
    username: r.username,
    userId: r.ig_user_id,
    text: r.text,
    timestamp: r.timestamp,
    parentId: r.parent_id,
    likeCount: r.like_count,
  }));
}

/** Evaluates rules and writes participants (and, on import, the comments). Call inside a transaction. */
function writeEvaluation(
  id: string,
  comments: RawComment[],
  rules: GiveawayRules,
  host: { username: string | null; userId: string | null },
  insertComments: boolean,
) {
  const db = getDb();
  const result = evaluateEligibility(comments, rules, host);
  const keyByComment = new Map<string, string>();
  for (const p of result.participants) for (const cid of p.commentIds) keyByComment.set(cid, p.key);

  if (insertComments) {
    const ins = db.prepare(
      `INSERT INTO comments (giveaway_id, comment_id, participant_key, username, ig_user_id, text, timestamp, parent_id, like_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const c of comments)
      ins.run(id, c.id, keyByComment.get(c.id) ?? "unattributed", c.username, c.userId ?? null, c.text, c.timestamp, c.parentId ?? null, c.likeCount ?? null);
  }
  db.prepare("DELETE FROM participants WHERE giveaway_id = ?").run(id);
  const insP = db.prepare(
    `INSERT INTO participants (giveaway_id, participant_key, username, ig_user_id, comment_count, eligible, exclusions_json,
       representative_comment_id, representative_text, representative_timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  for (const p of result.participants)
    insP.run(id, p.key, p.username, p.userId, p.commentCount, p.eligible ? 1 : 0, JSON.stringify(p.exclusions), p.representativeCommentId, p.representativeText, p.representativeTimestamp);
  db.prepare("UPDATE giveaways SET stats_json = ?, status = 'ready', updated_at = ? WHERE id = ?").run(
    JSON.stringify(result.stats),
    new Date().toISOString(),
    id,
  );
  return result;
}

export function updateRules(id: string, input: unknown): Giveaway {
  const g = mustGet(id);
  if (g.status === "drawn") throw new UserError("This giveaway has already been drawn; its rules are final.", 409);
  const rules = parseRules(input);
  const db = getDb();
  db.transaction(() => {
    db.prepare("UPDATE giveaways SET rules_json = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(rules), new Date().toISOString(), id);
    writeEvaluation(id, loadComments(id), rules, { username: g.hostUsername, userId: g.hostUserId }, false);
  })();
  audit(id, "rules_updated", rules);
  return mustGet(id);
}

export function renameGiveaway(id: string, name: string) {
  const n = name.trim();
  if (!n || n.length > 120) throw new UserError("Give the giveaway a name (up to 120 characters).");
  getDb().prepare("UPDATE giveaways SET name = ?, updated_at = ? WHERE id = ?").run(n, new Date().toISOString(), id);
}

export function deleteGiveaway(id: string) {
  const g = mustGet(id);
  if (g.status === "drawn") throw new UserError("Drawn giveaways are kept permanently for the record.", 409);
  getDb().prepare("DELETE FROM giveaways WHERE id = ?").run(id);
  audit(id, "deleted");
}

export interface ParticipantRow {
  key: string;
  username: string;
  userId: string | null;
  commentCount: number;
  eligible: boolean;
  exclusions: Exclusion[];
  representativeCommentId: string;
  representativeText: string;
  representativeTimestamp: string;
}

export function listParticipants(id: string): ParticipantRow[] {
  const rows = getDb()
    .prepare("SELECT * FROM participants WHERE giveaway_id = ? ORDER BY eligible DESC, username COLLATE NOCASE")
    .all(id) as {
    participant_key: string;
    username: string;
    ig_user_id: string | null;
    comment_count: number;
    eligible: number;
    exclusions_json: string;
    representative_comment_id: string;
    representative_text: string;
    representative_timestamp: string;
  }[];
  return rows.map((r) => ({
    key: r.participant_key,
    username: r.username,
    userId: r.ig_user_id,
    commentCount: r.comment_count,
    eligible: r.eligible === 1,
    exclusions: JSON.parse(r.exclusions_json) as Exclusion[],
    representativeCommentId: r.representative_comment_id,
    representativeText: r.representative_text,
    representativeTimestamp: r.representative_timestamp,
  }));
}

export function listParticipantComments(id: string, key: string) {
  return getDb()
    .prepare("SELECT comment_id AS id, text, timestamp, parent_id AS parentId FROM comments WHERE giveaway_id = ? AND participant_key = ? ORDER BY timestamp")
    .all(id, key) as { id: string; text: string; timestamp: string; parentId: string | null }[];
}

function buildRecords(g: Giveaway, participants: ParticipantRow[], stats: EligibilityStats) {
  const snapshot: Snapshot = buildSnapshot(
    g.id,
    g.mediaId,
    participants.filter((p) => p.eligible).map((p) => ({ key: p.key, username: p.username, entryCommentId: p.representativeCommentId })),
  );
  const config: ConfigRecord = {
    format: CONFIG_FORMAT,
    giveawayId: g.id,
    giveawayName: g.name,
    mediaId: g.mediaId,
    postUrl: g.permalink,
    dataSource: g.dataSource,
    hostUsername: g.hostUsername,
    rules: g.rules,
    stats,
    commentsImportedAt: g.commentsImportedAt ?? "",
  };
  return { snapshot, config, snapshotHash: hashCanonicalSync(snapshot), configHash: hashCanonicalSync(config) };
}

/** What the draw screen shows before drawing, including the participant-list fingerprint. */
export function previewDraw(id: string) {
  const g = mustGet(id);
  if (!g.stats || !g.commentsImportedAt) throw new UserError("Import comments first.");
  const participants = listParticipants(id);
  const { snapshot, snapshotHash, configHash } = buildRecords(g, participants, g.stats);
  return { giveaway: g, eligibleCount: snapshot.participantCount, snapshotHash, configHash, sample: snapshot.participants.map((p) => p.username) };
}

export interface DrawResult {
  giveawayId: string;
  drawnAt: string;
  algorithm: string;
  snapshotHash: string;
  configHash: string;
  recordHash: string;
  winners: { position: number; key: string; username: string; entryCommentId: string; entryText: string }[];
  backups: { position: number; key: string; username: string; entryCommentId: string; entryText: string }[];
  eligibleCount: number;
}

export class AlreadyDrawnError extends UserError {
  constructor() {
    super("This giveaway has already been drawn. Each giveaway can only be drawn once.", 409);
  }
}

/**
 * The draw. One SQLite IMMEDIATE transaction:
 *  1. re-evaluate eligibility from the stored comments (source of truth);
 *  2. build the frozen snapshot and check it matches the fingerprint shown on screen;
 *  3. pick winners + backups with crypto.randomInt;
 *  4. write the immutable draw record and mark the giveaway drawn.
 * The PRIMARY KEY on draws.giveaway_id makes a second draw impossible.
 */
export function performDraw(id: string, expectedSnapshotHash: string | null, rng?: RandomIntFn): DrawResult {
  const db = getDb();
  const run = db.transaction(() => {
    const g = mustGet(id);
    if (g.status === "drawn") throw new AlreadyDrawnError();
    if (!g.commentsImportedAt) throw new UserError("Import comments first.");
    const evaluation = writeEvaluation(id, loadComments(id), g.rules, { username: g.hostUsername, userId: g.hostUserId }, false);
    const participants = listParticipants(id);
    const { snapshot, config, snapshotHash, configHash } = buildRecords(g, participants, evaluation.stats);
    if (expectedSnapshotHash && expectedSnapshotHash !== snapshotHash)
      throw new UserError("The participant list changed since this page was loaded. Reload and check it before drawing.", 409);

    let selection;
    try {
      selection = selectWinners(snapshot.participants.map((p) => p.key), g.rules.winnerCount, g.rules.backupCount, rng);
    } catch (err) {
      if (err instanceof DrawError) throw new UserError(err.message);
      throw err;
    }
    const drawnAt = new Date().toISOString();
    const record: DrawRecord = {
      format: RECORD_FORMAT,
      giveawayId: id,
      drawnAt,
      algorithm: ALGORITHM_VERSION,
      snapshotHash,
      configHash,
      winners: selection.winners,
      backups: selection.backups,
    };
    const recordHash = hashCanonicalSync(record);
    db.prepare(
      `INSERT INTO draws (giveaway_id, drawn_at, algorithm, snapshot_json, snapshot_hash, config_json, config_hash, record_json, record_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, drawnAt, ALGORITHM_VERSION, JSON.stringify(snapshot), snapshotHash, JSON.stringify(config), configHash, JSON.stringify(record), recordHash);
    const byKey = new Map(participants.map((p) => [p.key, p]));
    const ins = db.prepare(
      "INSERT INTO draw_results (giveaway_id, position, role, participant_key, username, entry_comment_id, entry_text) VALUES (?, ?, ?, ?, ?, ?, ?)",
    );
    [...selection.winners, ...selection.backups].forEach((key, i) => {
      const p = byKey.get(key)!;
      ins.run(id, i + 1, i < selection.winners.length ? "winner" : "backup", key, p.username, p.representativeCommentId, p.representativeText);
    });
    db.prepare("UPDATE giveaways SET status = 'drawn', updated_at = ? WHERE id = ?").run(drawnAt, id);
    audit(id, "drawn", { recordHash });
  });
  run.immediate();
  return getDrawResult(id)!;
}

export function getDrawResult(id: string): DrawResult | null {
  const db = getDb();
  const d = db.prepare("SELECT * FROM draws WHERE giveaway_id = ?").get(id) as
    | { drawn_at: string; algorithm: string; snapshot_hash: string; config_hash: string; record_hash: string; snapshot_json: string }
    | undefined;
  if (!d) return null;
  const rows = db
    .prepare("SELECT * FROM draw_results WHERE giveaway_id = ? ORDER BY position")
    .all(id) as { position: number; role: string; participant_key: string; username: string; entry_comment_id: string; entry_text: string }[];
  const map = (r: (typeof rows)[number]) => ({
    position: r.position,
    key: r.participant_key,
    username: r.username,
    entryCommentId: r.entry_comment_id,
    entryText: r.entry_text,
  });
  return {
    giveawayId: id,
    drawnAt: d.drawn_at,
    algorithm: d.algorithm,
    snapshotHash: d.snapshot_hash,
    configHash: d.config_hash,
    recordHash: d.record_hash,
    winners: rows.filter((r) => r.role === "winner").map(map),
    backups: rows.filter((r) => r.role === "backup").map(map),
    eligibleCount: (JSON.parse(d.snapshot_json) as Snapshot).participantCount,
  };
}

export function getVerificationBundle(id: string): VerificationBundle | null {
  const d = getDb().prepare("SELECT * FROM draws WHERE giveaway_id = ?").get(id) as
    | { snapshot_json: string; config_json: string; record_json: string; snapshot_hash: string; config_hash: string; record_hash: string }
    | undefined;
  if (!d) return null;
  return {
    format: BUNDLE_FORMAT,
    snapshot: JSON.parse(d.snapshot_json),
    config: JSON.parse(d.config_json),
    record: JSON.parse(d.record_json),
    hashes: { snapshotHash: d.snapshot_hash, configHash: d.config_hash, recordHash: d.record_hash },
  };
}

export function getAuditLog(id: string) {
  return getDb()
    .prepare("SELECT at, event, detail FROM audit_log WHERE giveaway_id = ? ORDER BY id")
    .all(id) as { at: string; event: string; detail: string | null }[];
}
