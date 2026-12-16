import { DAILY_BATCH_CAP } from './constants';
import { getSql } from './db';
import type { Issue } from './types';

export class DuplicateIssueError extends Error {
  constructor() {
    super('Duplicate issue name');
    this.name = 'DuplicateIssueError';
  }
}

interface IssueRow {
  id: number | string;
  name: string;
  description: string;
  priority: number | string;
  detected_by: string;
  active: boolean;
  updated_at: string | Date;
  rule_key: string | null;
}

function mapIssue(row: IssueRow): Issue {
  const updated = row.updated_at instanceof Date ? row.updated_at : new Date(row.updated_at);
  return {
    id: Number(row.id),
    name: String(row.name),
    description: String(row.description),
    priority: Number(row.priority),
    detected_by: row.detected_by === 'code' ? 'code' : 'ai',
    active: row.active === true,
    updated_at: Number.isNaN(updated.getTime()) ? new Date(0).toISOString() : updated.toISOString(),
    rule_key: row.rule_key ?? null,
  };
}

function isUniqueViolation(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { code?: unknown; cause?: { code?: unknown } };
  return candidate.code === '23505' || candidate.cause?.code === '23505';
}

const ISSUE_COLUMNS =
  'id, name, description, priority, detected_by, active, updated_at, rule_key';

export async function getAllIssues(): Promise<Issue[]> {
  const sql = getSql();
  const rows = (await sql.query(
    `SELECT ${ISSUE_COLUMNS} FROM issues ORDER BY active DESC, priority ASC, id ASC`,
  )) as IssueRow[];
  return rows.map(mapIssue);
}

export async function createIssue(input: {
  name: string;
  description: string;
  priority: number;
}): Promise<Issue> {
  const sql = getSql();
  const existing = (await sql.query('SELECT id FROM issues WHERE lower(name) = lower($1) LIMIT 1', [
    input.name,
  ])) as { id: number }[];
  if (existing.length > 0) throw new DuplicateIssueError();

  try {
    const rows = (await sql.query(
      `INSERT INTO issues (name, description, priority, detected_by, active, rule_key)
       VALUES ($1, $2, $3, 'ai', TRUE, NULL)
       RETURNING ${ISSUE_COLUMNS}`,
      [input.name, input.description, input.priority],
    )) as IssueRow[];
    return mapIssue(rows[0]);
  } catch (error) {
    if (isUniqueViolation(error)) throw new DuplicateIssueError();
    throw error;
  }
}

export async function updateIssue(
  id: number,
  patch: { priority?: number; active?: boolean },
): Promise<Issue | null> {
  const sql = getSql();
  let rows: IssueRow[];

  if (patch.priority !== undefined && patch.active !== undefined) {
    rows = (await sql.query(
      `UPDATE issues SET priority = $2, active = $3, updated_at = NOW()
       WHERE id = $1 RETURNING ${ISSUE_COLUMNS}`,
      [id, patch.priority, patch.active],
    )) as IssueRow[];
  } else if (patch.priority !== undefined) {
    rows = (await sql.query(
      `UPDATE issues SET priority = $2, updated_at = NOW()
       WHERE id = $1 RETURNING ${ISSUE_COLUMNS}`,
      [id, patch.priority],
    )) as IssueRow[];
  } else if (patch.active !== undefined) {
    rows = (await sql.query(
      `UPDATE issues SET active = $2, updated_at = NOW()
       WHERE id = $1 RETURNING ${ISSUE_COLUMNS}`,
      [id, patch.active],
    )) as IssueRow[];
  } else {
    const found = (await sql.query(`SELECT ${ISSUE_COLUMNS} FROM issues WHERE id = $1`, [id])) as IssueRow[];
    return found.length > 0 ? mapIssue(found[0]) : null;
  }

  return rows.length > 0 ? mapIssue(rows[0]) : null;
}

/**
 * Atomically reserves one model batch for the UTC day. Returns false when the
 * daily cap has already been reached.
 */
export async function incrementDailyUsage(day: string): Promise<boolean> {
  const sql = getSql();
  const rows = (await sql.query(
    `INSERT INTO usage_daily (day, batches) VALUES ($1::date, 1)
     ON CONFLICT (day) DO UPDATE SET batches = usage_daily.batches + 1
     WHERE usage_daily.batches < $2
     RETURNING batches`,
    [day, DAILY_BATCH_CAP],
  )) as { batches: number }[];
  return rows.length > 0;
}
