import "server-only";
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./env";

/**
 * SQLite database (one file: DATA_DIR/giveaways.db).
 *
 * Integrity is enforced by the database itself, not just the UI:
 *  - participants: PRIMARY KEY (giveaway_id, participant_key) + UNIQUE account ID
 *    => one row (= one entry) per Instagram account per giveaway;
 *  - draws: PRIMARY KEY giveaway_id => a giveaway can be drawn only once;
 *  - triggers make draw records immutable and freeze comments/participants
 *    once a giveaway has been drawn.
 */
const MIGRATIONS: string[] = [
  /* 1 */ `
  CREATE TABLE instagram_account (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    ig_user_id TEXT NOT NULL,
    username TEXT NOT NULL,
    name TEXT,
    account_type TEXT,
    profile_picture_url TEXT,
    token_ciphertext TEXT NOT NULL,
    token_expires_at TEXT,
    token_refreshed_at TEXT NOT NULL,
    connected_via TEXT NOT NULL CHECK (connected_via IN ('oauth','manual_token')),
    connected_at TEXT NOT NULL,
    last_error TEXT
  );

  CREATE TABLE giveaways (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
    data_source TEXT NOT NULL CHECK (data_source IN ('instagram','demo')),
    media_id TEXT NOT NULL,
    permalink TEXT,
    shortcode TEXT,
    caption TEXT,
    media_type TEXT,
    media_product_type TEXT,
    thumbnail_url TEXT,
    media_timestamp TEXT,
    host_username TEXT,
    host_user_id TEXT,
    rules_json TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('draft','ready','drawn')),
    comments_imported_at TEXT,
    comments_reported_count INTEGER,
    stats_json TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE comments (
    giveaway_id TEXT NOT NULL REFERENCES giveaways(id) ON DELETE CASCADE,
    comment_id TEXT NOT NULL,
    participant_key TEXT NOT NULL,
    username TEXT NOT NULL,
    ig_user_id TEXT,
    text TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    parent_id TEXT,
    like_count INTEGER,
    PRIMARY KEY (giveaway_id, comment_id)
  );
  CREATE INDEX comments_by_participant ON comments(giveaway_id, participant_key);

  CREATE TABLE participants (
    giveaway_id TEXT NOT NULL REFERENCES giveaways(id) ON DELETE CASCADE,
    participant_key TEXT NOT NULL,
    username TEXT NOT NULL,
    ig_user_id TEXT,
    comment_count INTEGER NOT NULL CHECK (comment_count >= 1),
    eligible INTEGER NOT NULL CHECK (eligible IN (0,1)),
    exclusions_json TEXT NOT NULL,
    representative_comment_id TEXT NOT NULL,
    representative_text TEXT NOT NULL,
    representative_timestamp TEXT NOT NULL,
    PRIMARY KEY (giveaway_id, participant_key)
  );
  CREATE UNIQUE INDEX participants_one_per_account
    ON participants(giveaway_id, ig_user_id) WHERE ig_user_id IS NOT NULL;
  CREATE UNIQUE INDEX participants_one_per_username
    ON participants(giveaway_id, username) WHERE ig_user_id IS NULL;

  CREATE TABLE draws (
    giveaway_id TEXT PRIMARY KEY REFERENCES giveaways(id),
    drawn_at TEXT NOT NULL,
    algorithm TEXT NOT NULL,
    snapshot_json TEXT NOT NULL,
    snapshot_hash TEXT NOT NULL,
    config_json TEXT NOT NULL,
    config_hash TEXT NOT NULL,
    record_json TEXT NOT NULL,
    record_hash TEXT NOT NULL
  );

  CREATE TABLE draw_results (
    giveaway_id TEXT NOT NULL REFERENCES draws(giveaway_id),
    position INTEGER NOT NULL CHECK (position >= 1),
    role TEXT NOT NULL CHECK (role IN ('winner','backup')),
    participant_key TEXT NOT NULL,
    username TEXT NOT NULL,
    entry_comment_id TEXT NOT NULL,
    entry_text TEXT NOT NULL,
    PRIMARY KEY (giveaway_id, position),
    UNIQUE (giveaway_id, participant_key)
  );

  CREATE TABLE audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    giveaway_id TEXT,
    at TEXT NOT NULL,
    event TEXT NOT NULL,
    detail TEXT
  );

  -- Draw records can never be changed or removed.
  CREATE TRIGGER draws_immutable_update BEFORE UPDATE ON draws
    BEGIN SELECT RAISE(ABORT, 'Draw records are immutable'); END;
  CREATE TRIGGER draws_immutable_delete BEFORE DELETE ON draws
    BEGIN SELECT RAISE(ABORT, 'Draw records are immutable'); END;
  CREATE TRIGGER draw_results_immutable_update BEFORE UPDATE ON draw_results
    BEGIN SELECT RAISE(ABORT, 'Draw results are immutable'); END;
  CREATE TRIGGER draw_results_immutable_delete BEFORE DELETE ON draw_results
    BEGIN SELECT RAISE(ABORT, 'Draw results are immutable'); END;

  -- Once drawn, the giveaway's data is frozen.
  CREATE TRIGGER participants_frozen_ins BEFORE INSERT ON participants
    WHEN (SELECT status FROM giveaways WHERE id = NEW.giveaway_id) = 'drawn'
    BEGIN SELECT RAISE(ABORT, 'Giveaway already drawn: participants are frozen'); END;
  CREATE TRIGGER participants_frozen_upd BEFORE UPDATE ON participants
    WHEN (SELECT status FROM giveaways WHERE id = OLD.giveaway_id) = 'drawn'
    BEGIN SELECT RAISE(ABORT, 'Giveaway already drawn: participants are frozen'); END;
  CREATE TRIGGER participants_frozen_del BEFORE DELETE ON participants
    WHEN (SELECT status FROM giveaways WHERE id = OLD.giveaway_id) = 'drawn'
    BEGIN SELECT RAISE(ABORT, 'Giveaway already drawn: participants are frozen'); END;
  CREATE TRIGGER comments_frozen_ins BEFORE INSERT ON comments
    WHEN (SELECT status FROM giveaways WHERE id = NEW.giveaway_id) = 'drawn'
    BEGIN SELECT RAISE(ABORT, 'Giveaway already drawn: comments are frozen'); END;
  CREATE TRIGGER comments_frozen_del BEFORE DELETE ON comments
    WHEN (SELECT status FROM giveaways WHERE id = OLD.giveaway_id) = 'drawn'
    BEGIN SELECT RAISE(ABORT, 'Giveaway already drawn: comments are frozen'); END;
  CREATE TRIGGER giveaways_drawn_is_final BEFORE UPDATE OF status, rules_json, media_id ON giveaways
    WHEN OLD.status = 'drawn'
    BEGIN SELECT RAISE(ABORT, 'Giveaway already drawn: it can no longer be changed'); END;
  CREATE TRIGGER giveaways_drawn_no_delete BEFORE DELETE ON giveaways
    WHEN OLD.status = 'drawn'
    BEGIN SELECT RAISE(ABORT, 'Drawn giveaways are kept for the record'); END;
  `,
];

function migrate(db: Database.Database) {
  const current = db.pragma("user_version", { simple: true }) as number;
  for (let v = current; v < MIGRATIONS.length; v++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[v]);
      db.pragma(`user_version = ${v + 1}`);
    })();
  }
}

export function openDatabase(file: string): Database.Database {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");
  migrate(db);
  return db;
}

const globalForDb = globalThis as unknown as { __giveawayDb?: Database.Database };

export function getDb(): Database.Database {
  globalForDb.__giveawayDb ??= openDatabase(path.join(DATA_DIR, "giveaways.db"));
  return globalForDb.__giveawayDb;
}

/** Tests only: replace the database (e.g. with an in-memory one). */
export function setDbForTests(db: Database.Database) {
  globalForDb.__giveawayDb = db;
}
