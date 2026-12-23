import pg from "pg";
import { logger } from "../logger";

/** Runs one SQL statement. The real one is a pg pool; tests pass a small fake. */
export type Sql = (text: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;

/** Every statement the app runs, so the test fake can recognise each one. */
export const SQL = {
  schema: `create table if not exists seigai_presentations (
      id text primary key,
      data jsonb not null,
      updated_at timestamptz not null default now()
    );
    create table if not exists seigai_usage_events (
      id bigserial primary key,
      t bigint not null,
      data jsonb not null
    );
    create index if not exists seigai_usage_events_t on seigai_usage_events (t);`,
  listPresentations: "select data from seigai_presentations",
  upsertPresentation:
    "insert into seigai_presentations (id, data, updated_at) values ($1, $2, now()) on conflict (id) do update set data = excluded.data, updated_at = now()",
  deletePresentation: "delete from seigai_presentations where id = $1",
  insertEvent: "insert into seigai_usage_events (t, data) values ($1, $2)",
  readEvents: "select data from seigai_usage_events where t >= $1 order by t, id",
} as const;

/** The database host, for logs. Never log the full URL: it holds the password. */
export function databaseHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "(unreadable DATABASE_URL)";
  }
}

/**
 * A small pool for a free Postgres (Neon, Supabase…). Such databases close idle
 * connections and sleep; the pool reconnects on the next query.
 */
export async function connectPostgres(url: string): Promise<{ sql: Sql; close: () => Promise<void> }> {
  // pg 8 already treats sslmode=require as verify-full and warns about it; ask for that by name.
  const connectionString = url.replace(/([?&])sslmode=(?:require|prefer|verify-ca)(?=&|$)/, "$1sslmode=verify-full");
  const pool = new pg.Pool({ connectionString, max: 3, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 15_000 });
  // A connection the server closed while idle must not crash the app.
  pool.on("error", (error) => logger.warn("Database connection dropped:", error.message));
  const sql: Sql = async (text, params) => {
    const result = await pool.query(text, params);
    return { rows: result.rows as Record<string, unknown>[] };
  };
  await sql(SQL.schema);
  return { sql, close: () => pool.end() };
}
