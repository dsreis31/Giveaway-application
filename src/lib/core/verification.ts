import { hashCanonical } from "./canonical";
import type { EligibilityStats } from "./types";
import type { GiveawayRules } from "./rules";

/**
 * Verification record formats. Isomorphic: runs in Node (server) and in the
 * browser (the /verify page), so a bundle can be checked without trusting the server.
 *
 *   snapshotHash = SHA-256(canonical(snapshot))   — the frozen eligible list
 *   configHash   = SHA-256(canonical(config))     — rules + post + counts
 *   recordHash   = SHA-256(canonical(record))     — ties both hashes to the timestamp, algorithm and winners
 */
export const SNAPSHOT_FORMAT = "dsgm-snapshot/1";
export const CONFIG_FORMAT = "dsgm-config/1";
export const RECORD_FORMAT = "dsgm-draw/1";
export const BUNDLE_FORMAT = "dsgm-verification-bundle/1";

export interface SnapshotEntry {
  /** Participant identifier (`id:<instagram account id>` or `u:<username>`). */
  key: string;
  username: string;
  /** The comment that earned the entry. */
  entryCommentId: string;
}

export interface Snapshot {
  format: typeof SNAPSHOT_FORMAT;
  giveawayId: string;
  mediaId: string;
  participantCount: number;
  /** Sorted by key: this order is the input to the draw. */
  participants: SnapshotEntry[];
}

export interface ConfigRecord {
  format: typeof CONFIG_FORMAT;
  giveawayId: string;
  giveawayName: string;
  mediaId: string;
  postUrl: string | null;
  dataSource: "instagram" | "demo";
  hostUsername: string | null;
  rules: GiveawayRules;
  stats: EligibilityStats;
  commentsImportedAt: string;
}

export interface DrawRecord {
  format: typeof RECORD_FORMAT;
  giveawayId: string;
  drawnAt: string;
  algorithm: string;
  snapshotHash: string;
  configHash: string;
  /** Participant keys, in the order drawn. */
  winners: string[];
  backups: string[];
}

export interface VerificationBundle {
  format: typeof BUNDLE_FORMAT;
  snapshot: Snapshot;
  config: ConfigRecord;
  record: DrawRecord;
  hashes: { snapshotHash: string; configHash: string; recordHash: string };
}

/**
 * The snapshot deliberately has no timestamp: its fingerprint can be shown
 * BEFORE the draw (and checked by the server at draw time), so anyone watching
 * can confirm the list that was drawn from is the list that was shown.
 */
export function buildSnapshot(giveawayId: string, mediaId: string, eligible: SnapshotEntry[]): Snapshot {
  const participants = [...eligible].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return { format: SNAPSHOT_FORMAT, giveawayId, mediaId, participantCount: participants.length, participants };
}

export interface VerificationCheck {
  label: string;
  ok: boolean;
  detail?: string;
}

export async function verifyBundle(bundle: VerificationBundle): Promise<{ ok: boolean; checks: VerificationCheck[] }> {
  const checks: VerificationCheck[] = [];
  const add = (label: string, ok: boolean, detail?: string) => checks.push({ label, ok, detail });

  const formatsOk =
    bundle?.format === BUNDLE_FORMAT &&
    bundle.snapshot?.format === SNAPSHOT_FORMAT &&
    bundle.config?.format === CONFIG_FORMAT &&
    bundle.record?.format === RECORD_FORMAT;
  add("File is a DiogoScents verification bundle", formatsOk);
  if (!formatsOk) return { ok: false, checks };

  const { snapshot, config, record, hashes } = bundle;
  const snapshotHash = await hashCanonical(snapshot);
  const configHash = await hashCanonical(config);
  const recordHash = await hashCanonical(record);

  add("Participant list matches its fingerprint", snapshotHash === record.snapshotHash && snapshotHash === hashes.snapshotHash, snapshotHash);
  add("Rules & settings match their fingerprint", configHash === record.configHash && configHash === hashes.configHash, configHash);
  add("Draw record matches its fingerprint", recordHash === hashes.recordHash, recordHash);

  const keys = snapshot.participants.map((p) => p.key);
  const keySet = new Set(keys);
  add("Every participant appears exactly once", keySet.size === keys.length && keys.length === snapshot.participantCount);
  const sorted = keys.every((k, i) => i === 0 || keys[i - 1] < k);
  add("Participant list is in the recorded draw order (sorted)", sorted);

  const picked = [...record.winners, ...record.backups];
  add("Every winner and backup is in the participant list", picked.every((k) => keySet.has(k)));
  add("Nobody was picked twice", new Set(picked).size === picked.length);
  add(
    "Number of winners matches the rules",
    record.winners.length === config.rules.winnerCount &&
      record.backups.length === Math.min(config.rules.backupCount, keys.length - record.winners.length),
  );
  add("Eligible count matches the participant list", config.stats.eligibleParticipants === keys.length);
  add(
    "Same giveaway in every part",
    snapshot.giveawayId === config.giveawayId && config.giveawayId === record.giveawayId && snapshot.mediaId === config.mediaId,
  );
  add("Comments were imported before the draw", config.commentsImportedAt <= record.drawnAt);

  return { ok: checks.every((c) => c.ok), checks };
}
