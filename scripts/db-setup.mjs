import { neon } from '@neondatabase/serverless';
import { BASE_ISSUES } from './base-issues.mjs';
import { loadEnvLocal } from './load-env.mjs';

loadEnvLocal();

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is missing. Add it to .env.local first.');
  process.exit(1);
}

const sql = neon(url);

await sql.query(`
  CREATE TABLE IF NOT EXISTS issues (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    priority INTEGER NOT NULL CHECK (priority BETWEEN 1 AND 5),
    detected_by TEXT NOT NULL CHECK (detected_by IN ('code', 'ai')),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    rule_key TEXT
  )
`);

await sql.query('CREATE UNIQUE INDEX IF NOT EXISTS issues_name_unique ON issues (lower(name))');
await sql.query(
  'CREATE UNIQUE INDEX IF NOT EXISTS issues_rule_key_unique ON issues (rule_key) WHERE rule_key IS NOT NULL',
);

await sql.query(`
  CREATE TABLE IF NOT EXISTS usage_daily (
    day DATE PRIMARY KEY,
    batches INTEGER NOT NULL DEFAULT 0 CHECK (batches >= 0)
  )
`);

for (const issue of BASE_ISSUES) {
  await sql.query(
    `INSERT INTO issues (id, name, description, priority, detected_by, active, rule_key)
     VALUES ($1, $2, $3, $4, $5, TRUE, $6)
     ON CONFLICT (id) DO NOTHING`,
    [issue.id, issue.name, issue.description, issue.priority, issue.detected_by, issue.rule_key],
  );
}

await sql.query(
  `SELECT setval(
     pg_get_serial_sequence('issues', 'id'),
     GREATEST(COALESCE((SELECT MAX(id) FROM issues), 1), 1),
     true
   )`,
);

const counts = await sql.query(
  "SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE active)::int AS active FROM issues",
);
console.log(
  `Database ready. ${counts[0].total} issues in the list (${counts[0].active} active).`,
);
