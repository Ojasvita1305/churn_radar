import { neon } from '@neondatabase/serverless';
import { BASE_ISSUES } from './base-issues.mjs';
import { loadEnvLocal } from './load-env.mjs';

/**
 * Restores the base priority list: base issues get their original name,
 * description, priority and active state; any user-added issues are removed.
 * The daily usage counter is not touched.
 */
loadEnvLocal();

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is missing. Add it to .env.local first.');
  process.exit(1);
}

const sql = neon(url);

for (const issue of BASE_ISSUES) {
  await sql.query(
    `INSERT INTO issues (id, name, description, priority, detected_by, active, rule_key)
     VALUES ($1, $2, $3, $4, $5, TRUE, $6)
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name,
       description = EXCLUDED.description,
       priority = EXCLUDED.priority,
       detected_by = EXCLUDED.detected_by,
       active = TRUE,
       rule_key = EXCLUDED.rule_key,
       updated_at = NOW()`,
    [issue.id, issue.name, issue.description, issue.priority, issue.detected_by, issue.rule_key],
  );
}

await sql.query('DELETE FROM issues WHERE id <> ALL($1::int[])', [BASE_ISSUES.map((i) => i.id)]);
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
console.log(`Base priority list restored. ${counts[0].total} issues (${counts[0].active} active).`);
