import { DatabaseSync, type StatementSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

process.umask(0o077);
const dir = process.env.LOCAL_STORE || join(homedir(), ".relay-whiteboard");
export const file =
  dir === "memory://" ? ":memory:" : resolve(dir, "boards.sqlite");
if (file !== ":memory:") mkdirSync(dir, { recursive: true, mode: 0o700 });
export const database = new DatabaseSync(file);
database.exec(`
PRAGMA foreign_keys=ON;
PRAGMA journal_mode=WAL;
PRAGMA synchronous=FULL;
PRAGMA busy_timeout=4000;
CREATE TABLE IF NOT EXISTS rooms(
 id TEXT PRIMARY KEY, name TEXT NOT NULL, lookup TEXT UNIQUE NOT NULL, salt TEXT NOT NULL,
 verifier TEXT NOT NULL, template INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS passes(
 digest TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS expiry ON passes(expires);
CREATE TABLE IF NOT EXISTS items(
 room TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, id TEXT NOT NULL,
 rev INTEGER NOT NULL, payload TEXT, PRIMARY KEY(room,id));
CREATE INDEX IF NOT EXISTS updates ON items(room,rev);
`);
const statements = new Map<string, StatementSync>();
export function sql(text: string) {
  let s = statements.get(text);
  if (!s) {
    s = database.prepare(text);
    statements.set(text, s);
  }
  return s;
}
export function transaction<T>(write: () => T): T {
  database.exec("BEGIN IMMEDIATE");
  try {
    const result = write();
    database.exec("COMMIT");
    return result;
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
}

// Combine simultaneous writes into one durable commit. Nothing gets
// acknowledged until SQLite has committed the entire group.
type PendingWrite = {
  write: () => void;
  done: () => void;
  fail: (error: unknown) => void;
};
let queue: PendingWrite[] = [];
export function commit(write: () => void) {
  return new Promise<void>((done, fail) => {
    queue.push({ write, done, fail });
    if (queue.length === 1) setTimeout(flush, 5);
  });
}
function flush() {
  const pending = queue;
  queue = [];
  try {
    transaction(() => {
      for (const entry of pending) entry.write();
    });
    for (const entry of pending) entry.done();
  } catch (err) {
    for (const entry of pending) entry.fail(err);
  }
}
