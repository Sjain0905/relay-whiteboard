import pg from "pg";

export type Query = (
  text: string,
  args?: any[],
) => Promise<{ rows: any[]; rowCount?: number | null }>;
export interface Store {
  query: Query;
  transaction<T>(f: (query: Query) => Promise<T>): Promise<T>;
}
let instance: Store | undefined;
export function db(): Store {
  if (instance) return instance;
  const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");
  const pool = new pg.Pool({
    connectionString,
    max: 4,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 8000,
    allowExitOnIdle: true,
  });
  pool.on("error", () => console.error("Idle database connection closed"));
  instance = {
    query: (text, args) => pool.query(text, args),
    async transaction(f) {
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        const out = await f((s, args) => c.query(s, args));
        await c.query("COMMIT");
        return out;
      } catch (e) {
        await c.query("ROLLBACK");
        throw e;
      } finally {
        c.release();
      }
    },
  };
  return instance;
}
export function useTestStore(store: Store) {
  if (process.env.VERCEL)
    throw new Error("Local driver is only available in tests");
  instance = store;
}
export const ddl = [
  "CREATE TABLE IF NOT EXISTS relay_rooms(id uuid PRIMARY KEY,name text NOT NULL,lookup text UNIQUE NOT NULL,salt text NOT NULL,verifier text NOT NULL,template int NOT NULL,created bigint NOT NULL,revision bigint NOT NULL DEFAULT 0)",
  "CREATE TABLE IF NOT EXISTS relay_passes(digest text PRIMARY KEY,room uuid NOT NULL REFERENCES relay_rooms(id) ON DELETE CASCADE,expires bigint NOT NULL)",
  "CREATE INDEX IF NOT EXISTS relay_expiry ON relay_passes(expires)",
  "CREATE TABLE IF NOT EXISTS relay_attempts(bucket text PRIMARY KEY,count int NOT NULL,expires bigint NOT NULL)",
  "CREATE INDEX IF NOT EXISTS relay_attempt_expiry ON relay_attempts(expires)",
  "CREATE TABLE IF NOT EXISTS relay_items(room uuid NOT NULL REFERENCES relay_rooms(id) ON DELETE CASCADE,id text NOT NULL,rev bigint NOT NULL,payload text,PRIMARY KEY(room,id))",
  "CREATE INDEX IF NOT EXISTS relay_updates ON relay_items(room,rev)",
  "CREATE TABLE IF NOT EXISTS relay_people(room uuid NOT NULL REFERENCES relay_rooms(id) ON DELETE CASCADE,id text NOT NULL,payload text NOT NULL,seen bigint NOT NULL,PRIMARY KEY(room,id))",
  "CREATE INDEX IF NOT EXISTS relay_seen ON relay_people(seen)",
];
export async function setup() {
  await db().transaction(async (query) => {
    for (const sql of ddl) await query(sql);
  });
}
