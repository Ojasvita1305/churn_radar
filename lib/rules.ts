import { PRODUCT_USAGE_DAYS } from './constants';
import type { CustomerRow, Issue } from './types';

export type RuleKey =
  | 'no_delivery_or_refund'
  | 'complaints'
  | 'low_rating'
  | 'late_delivery'
  | 'refill';

export interface TriggeredRule {
  rule_key: RuleKey;
  reason: string;
  action: string;
}

export interface CodeFinding {
  rule_key: RuleKey;
  issue_id: number;
  reason: string;
  action: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/** Whole days from `earlier` to `later` (both YYYY-MM-DD). */
export function diffDays(later: string, earlier: string): number {
  const a = Date.parse(`${later}T00:00:00Z`);
  const b = Date.parse(`${earlier}T00:00:00Z`);
  return Math.round((a - b) / DAY_MS);
}

/**
 * Pure code rules. Dates, ratings and counts are evaluated here, never by the
 * model. A rule only reports when its issue is active.
 */
export function evaluateRules(row: CustomerRow, asOf: string): TriggeredRule[] {
  const triggered: TriggeredRule[] = [];

  // Priority 1: paid with no delivery after the expected date, or refund pending.
  if (row.payment_status === 'refund_pending') {
    triggered.push({
      rule_key: 'no_delivery_or_refund',
      reason: 'Refund is pending for this order.',
      action: 'Confirm the refund status and give the customer a clear timeline.',
    });
  } else if (
    row.payment_status === 'paid' &&
    row.expected_delivery_date &&
    row.expected_delivery_date < asOf &&
    row.delivery_date > asOf
  ) {
    triggered.push({
      rule_key: 'no_delivery_or_refund',
      reason: `Paid order was expected on ${row.expected_delivery_date} and has not been delivered as of ${asOf}.`,
      action: 'Trace the parcel and send the customer a delivery update today.',
    });
  }

  // Priority 2: two or more complaints, or one still open.
  const complaints = row.complaint_count ?? 0;
  if (complaints >= 2) {
    const openPart = row.complaint_status === 'open' ? ', at least one still open' : '';
    triggered.push({
      rule_key: 'complaints',
      reason: `${complaints} complaints recorded${openPart}.`,
      action: 'Review the complaint history and follow up on anything unresolved.',
    });
  } else if (complaints === 1 && row.complaint_status === 'open') {
    triggered.push({
      rule_key: 'complaints',
      reason: '1 complaint is still open.',
      action: 'Resolve the open complaint and reply to the customer.',
    });
  }

  // Priority 3: rating of 1 to 3.
  if (typeof row.rating === 'number' && row.rating >= 1 && row.rating <= 3) {
    triggered.push({
      rule_key: 'low_rating',
      reason: `Customer gave a rating of ${row.rating} out of 5.`,
      action: 'Reach out to understand what went wrong and offer a fix.',
    });
  }

  // Priority 4: delivered later than expected.
  if (
    row.expected_delivery_date &&
    row.delivery_date > row.expected_delivery_date &&
    row.delivery_date <= asOf
  ) {
    const days = diffDays(row.delivery_date, row.expected_delivery_date);
    triggered.push({
      rule_key: 'late_delivery',
      reason: `Delivered on ${row.delivery_date}, ${days} ${days === 1 ? 'day' : 'days'} after the expected date ${row.expected_delivery_date}.`,
      action: 'Apologise for the delay and share accurate delivery updates next time.',
    });
  }

  // Priority 4: refill skipped, paused or overdue by 7 days.
  const refillStatus = row.refill_status ?? 'none';
  const cycleDays = PRODUCT_USAGE_DAYS[row.product];
  if (refillStatus === 'skipped') {
    triggered.push({
      rule_key: 'refill',
      reason: 'Refill was skipped.',
      action: 'Check in and help the customer restart their refill.',
    });
  } else if (refillStatus === 'paused') {
    triggered.push({
      rule_key: 'refill',
      reason: 'Refill is paused.',
      action: 'Check in to see why the refill is paused and how you can help.',
    });
  } else if (refillStatus !== 'reordered' && cycleDays && row.order_date) {
    const dueDate = addDays(row.order_date, cycleDays);
    const overdueDays = diffDays(asOf, dueDate);
    if (overdueDays >= 7) {
      triggered.push({
        rule_key: 'refill',
        reason: `Refill was due on ${dueDate} and is overdue by ${overdueDays} days.`,
        action: 'Check in about the refill and make reordering easy.',
      });
    }
  }

  return triggered;
}

/** Maps triggered rules onto the active code-detected issues that own them. */
export function applyCodeRules(row: CustomerRow, issues: Issue[], asOf: string): CodeFinding[] {
  const codeIssues = new Map<string, Issue>();
  for (const issue of issues) {
    if (issue.active && issue.detected_by === 'code' && issue.rule_key) {
      codeIssues.set(issue.rule_key, issue);
    }
  }
  const priorityOf = new Map<number, number>(issues.map((i) => [i.id, i.priority]));

  const findings: CodeFinding[] = [];
  for (const rule of evaluateRules(row, asOf)) {
    const issue = codeIssues.get(rule.rule_key);
    if (!issue) continue;
    findings.push({
      rule_key: rule.rule_key,
      issue_id: issue.id,
      reason: rule.reason,
      action: rule.action,
    });
  }
  findings.sort(
    (a, b) =>
      (priorityOf.get(a.issue_id) ?? 9) - (priorityOf.get(b.issue_id) ?? 9) ||
      a.issue_id - b.issue_id,
  );
  return findings;
}

const REACTION_KEYWORDS =
  /\b(rash|rashes|burning|breakout|breakouts|itching|itchy|hives|swollen|swelling|redness|skin reaction|allergic reaction)\b/i;

/** Keyword safety check for reaction words (risk mitigation in the PRD). */
export function hasReactionKeyword(message: string): boolean {
  return REACTION_KEYWORDS.test(message);
}

/** The base skin-reaction issue is identified by its name; it has no rule_key by design. */
export function findReactionIssue(issues: Issue[]): Issue | undefined {
  return issues.find(
    (issue) =>
      issue.active &&
      issue.detected_by === 'ai' &&
      issue.name.trim().toLowerCase().startsWith('skin reaction'),
  );
}
