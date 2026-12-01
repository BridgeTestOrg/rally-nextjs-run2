import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

/**
 * SQLite access for Rally (RNL-6), on Node's built-in `node:sqlite`.
 *
 * Nothing here touches the disk at import time: the database is opened by
 * `getDb()` on first use, which only the waitlist server action (and tests)
 * call. This module never logs, and in particular never logs SQL parameters.
 */

const MIGRATION_FILE = /^(\d{3})_.+\.sql$/;
const FIRST_MIGRATION = "001_waitlist.sql";

type Migration = { version: number; file: string };

function migrationsDir(): string {
  return path.join(process.cwd(), "migrations");
}

function listMigrations(dir: string): Migration[] {
  let files: string[];
  try {
    files = readdirSync(dir);
  } catch {
    files = [];
  }
  return files
    .map((file) => {
      const match = MIGRATION_FILE.exec(file);
      return match ? { version: Number(match[1]), file } : null;
    })
    .filter((m): m is Migration => m !== null)
    .sort((a, b) => a.version - b.version);
}

/**
 * Bring `db` up to the newest `migrations/NNN_*.sql` file.
 *
 * Takes the write lock with `BEGIN IMMEDIATE` *before* reading
 * `PRAGMA user_version`, so a second process waits (up to the busy timeout)
 * and then sees the version the first one committed. Applies every file whose
 * number is above that version, in numeric order, setting `user_version` after
 * each, then commits. An up-to-date database runs no DDL.
 *
 * On failure it rolls back only a transaction this call started and that is
 * still active, and always rethrows the original error.
 */
export function migrate(db: DatabaseSync): void {
  let began = false;
  try {
    db.exec("BEGIN IMMEDIATE");
    began = true;

    const row = db.prepare("PRAGMA user_version").get() as
      | { user_version: number }
      | undefined;
    const current = Number(row?.user_version ?? 0);

    const dir = migrationsDir();
    const migrations = listMigrations(dir);
    if (current === 0 && !migrations.some((m) => m.file === FIRST_MIGRATION)) {
      throw new Error(
        `Database migration ${FIRST_MIGRATION} was not found in ${dir}; ` +
          "the waitlist table cannot be created.",
      );
    }

    for (const { version, file } of migrations) {
      if (version <= current) continue;
      db.exec(readFileSync(path.join(dir, file), "utf8"));
      // PRAGMA does not accept bound parameters; `version` is a parsed integer.
      db.exec(`PRAGMA user_version = ${version}`);
    }

    db.exec("COMMIT");
  } catch (error) {
    if (began && db.isTransaction) {
      try {
        db.exec("ROLLBACK");
      } catch {
        // Keep the original error.
      }
    }
    throw error;
  }
}

/**
 * Open (creating if needed) the SQLite file at `filePath` and migrate it.
 *
 * Creates the parent directory, sets `busy_timeout=5000` before switching to
 * WAL (so the journal-mode change itself waits for a lock), then runs
 * `migrate()` synchronously: once this returns, the schema is in place. If any
 * step fails the handle is closed and the original error is rethrown.
 */
export function openDb(filePath: string): DatabaseSync {
  mkdirSync(path.dirname(filePath), { recursive: true });
  const db = new DatabaseSync(filePath);
  try {
    db.exec("PRAGMA busy_timeout = 5000");
    db.exec("PRAGMA journal_mode = WAL");
    migrate(db);
    return db;
  } catch (error) {
    try {
      db.close();
    } catch {
      // Keep the original error.
    }
    throw error;
  }
}

let shared: DatabaseSync | undefined;

/**
 * The process-wide connection, opened lazily on first call (never at import).
 *
 * Reads `DATABASE_PATH` (default `data/rally.db`) on that first call. The
 * handle is cached only after `openDb` succeeds, so a failed setup is retried
 * on the next call.
 *
 * Deployment: `data/rally.db` is only the local default. Every process that
 * writes sign-ups must use the same durable file on persistent, writable,
 * SQLite-compatible storage, and its directory must be writable too (WAL keeps
 * `-wal` and `-shm` files beside it). Replicas on separate or ephemeral
 * filesystems need a storage decision before launch.
 */
export function getDb(): DatabaseSync {
  if (!shared) {
    shared = openDb(process.env.DATABASE_PATH ?? "data/rally.db");
  }
  return shared;
}
