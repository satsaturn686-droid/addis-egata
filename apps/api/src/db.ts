import { Pool, type QueryResultRow } from "pg";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  console.warn(
    "DATABASE_URL is not configured. Database operations will be unavailable.",
  );
}

export const pool: Pool | null = databaseUrl
  ? new Pool({
      connectionString: databaseUrl,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl:
        process.env.NODE_ENV === "production"
          ? { rejectUnauthorized: false }
          : undefined,
    })
  : null;

/*
 * Neon drops idle connections when its compute
 * suspends. pg reports that as an "error" event on
 * the pool; without a listener Node would crash.
 * The pool discards the broken client and opens a
 * new one on the next query.
 */
if (pool) {
  pool.on("error", (error: Error) => {
    console.error(
      "Unexpected error on an idle database client:",
      error.message,
    );
  });
}

export async function query<
  T extends QueryResultRow = QueryResultRow,
>(
  text: string,
  values: unknown[] = [],
): Promise<T[]> {
  if (!pool) {
    throw new Error("DATABASE_URL is not configured");
  }

  const result = await pool.query<T>(text, values);
  return result.rows;
}

export async function checkDatabase(): Promise<boolean> {
  if (!pool) {
    return false;
  }

  try {
    await pool.query("SELECT 1");
    return true;
  } catch (error) {
    console.error("Database health check failed:", error);
    return false;
  }
}
