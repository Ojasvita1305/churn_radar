import { neon } from '@neondatabase/serverless';

type SqlClient = ReturnType<typeof neon>;

let cached: SqlClient | null = null;

/** Raw SQL through @neondatabase/serverless. No ORM. */
export function getSql(): SqlClient {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not configured');
  if (!cached) cached = neon(url);
  return cached;
}
