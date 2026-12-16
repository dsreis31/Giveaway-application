#!/usr/bin/env node
/**
 * Independent verifier for a giveaway verification file.
 * Deliberately self-contained (no app code, no dependencies): anyone with Node.js can run
 *   node scripts/verify.mjs path/to/…-verification.json
 *
 * Canonical JSON: object keys sorted, no whitespace, arrays in order. Fingerprint: SHA-256 hex.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const canonical = (v) => {
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  return "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + canonical(v[k])).join(",") + "}";
};
const sha = (v) => createHash("sha256").update(canonical(v), "utf8").digest("hex");

const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/verify.mjs <verification.json>");
  process.exit(2);
}
const b = JSON.parse(readFileSync(file, "utf8"));
const { snapshot, config, record, hashes } = b;
const keys = snapshot.participants.map((p) => p.key);
const picked = [...record.winners, ...record.backups];
const names = new Map(snapshot.participants.map((p) => [p.key, p.username]));
const checks = [
  ["Participant list fingerprint", sha(snapshot) === record.snapshotHash && sha(snapshot) === hashes.snapshotHash, sha(snapshot)],
  ["Configuration fingerprint", sha(config) === record.configHash && sha(config) === hashes.configHash, sha(config)],
  ["Draw record fingerprint", sha(record) === hashes.recordHash, sha(record)],
  ["Each participant appears once", new Set(keys).size === keys.length && keys.length === snapshot.participantCount],
  ["Participant list sorted (draw input order)", keys.every((k, i) => i === 0 || keys[i - 1] < k)],
  ["Winners and backups are on the list", picked.every((k) => names.has(k))],
  ["Nobody picked twice", new Set(picked).size === picked.length],
  ["Winner count matches rules", record.winners.length === config.rules.winnerCount],
];
console.log(`${config.giveawayName}${config.dataSource === "demo" ? " (DEMO DATA)" : ""} — drawn ${record.drawnAt}`);
console.log(`Eligible participants: ${snapshot.participantCount}`);
console.log(`Winners: ${record.winners.map((k) => "@" + names.get(k)).join(", ")}`);
console.log(`Backups: ${record.backups.map((k) => "@" + names.get(k)).join(", ") || "none"}\n`);
for (const [label, ok, detail] of checks) console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? `  ${detail}` : ""}`);
const ok = checks.every((c) => c[1]);
console.log(ok ? "\nVERIFIED: the file is intact." : "\nNOT VERIFIED: the file was modified or is incomplete.");
process.exit(ok ? 0 : 1);
