import { isValidDateString } from './validation';
import type {
  FailedRow,
  Finding,
  Issue,
  NewIssueFinding,
  Summary,
  SummaryByIssue,
  SummaryCustomer,
  SummaryCustomerIssue,
  SummaryRequest,
} from './types';

function cleanText(value: unknown, max = 200): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

/**
 * Builds the sorted summary from stored findings and the priorities read from
 * the database at request time. No model call and no figure is ever taken from
 * the client pre-computed.
 *
 * Sort: priority number, then number of issues (most first), then oldest order date.
 */
export function buildSummary(input: SummaryRequest, issues: Issue[], asOf: string): Summary {
  const issueById = new Map<number, Issue>(issues.map((issue) => [issue.id, issue]));
  const orderDates = input.orderDates ?? {};

  // Group findings per customer, deduplicated per issue.
  const grouped = new Map<string, Finding[]>();
  for (const finding of input.findings ?? []) {
    if (!finding || typeof finding.customer_id !== 'string' || !finding.customer_id) continue;
    const issueId = Number(finding.issue_id);
    const issue = issueById.get(issueId);
    if (!issue) continue; // unknown issue ids are ignored

    const customerId = finding.customer_id;
    const list = grouped.get(customerId) ?? [];
    if (list.some((existing) => existing.issue_id === issueId)) continue;
    list.push({
      customer_id: customerId,
      issue_id: issueId,
      reason: cleanText(finding.reason),
      action: cleanText(finding.action),
      source: finding.source === 'rule' ? 'rule' : 'ai',
    });
    grouped.set(customerId, list);
  }

  const customers: SummaryCustomer[] = [];
  for (const [customerId, list] of grouped) {
    const customerIssues: SummaryCustomerIssue[] = list.map((finding) => {
      const issue = issueById.get(finding.issue_id)!;
      return {
        issueId: issue.id,
        name: issue.name,
        priority: issue.priority,
        source: finding.source,
        reason: finding.reason,
        action: finding.action,
      };
    });
    customerIssues.sort((a, b) => a.priority - b.priority || a.issueId - b.issueId);

    const priority = Math.min(...customerIssues.map((issue) => issue.priority));
    const rawOrderDate = orderDates[customerId];
    const orderDate = isValidDateString(rawOrderDate) ? rawOrderDate : '';

    customers.push({
      customer_id: customerId,
      priority,
      order_date: orderDate,
      issueCount: customerIssues.length,
      issues: customerIssues,
    });
  }

  customers.sort(
    (a, b) =>
      a.priority - b.priority ||
      b.issueCount - a.issueCount ||
      (a.order_date || '9999-12-31').localeCompare(b.order_date || '9999-12-31') ||
      a.customer_id.localeCompare(b.customer_id),
  );

  const affectedIds = new Set(customers.map((customer) => customer.customer_id));

  // Priority counts: always the five numbered priorities, in order.
  const byPriority = [1, 2, 3, 4, 5].map((priority) => ({
    priority,
    customers: customers.filter((customer) => customer.priority === priority).length,
  }));

  // Per-issue counts: every active issue, plus any inactive issue still referenced
  // by stored findings (the UI marks that summary out of date).
  const referencedIssueIds = new Set<number>();
  for (const customer of customers) {
    for (const issue of customer.issues) referencedIssueIds.add(issue.issueId);
  }
  const byIssue: SummaryByIssue[] = issues
    .filter((issue) => issue.active || referencedIssueIds.has(issue.id))
    .map((issue) => ({
      issueId: issue.id,
      name: issue.name,
      priority: issue.priority,
      customers: customers.filter((customer) =>
        customer.issues.some((customerIssue) => customerIssue.issueId === issue.id),
      ).length,
    }))
    .sort((a, b) => a.priority - b.priority || a.issueId - b.issueId);

  // Failed rows. A customer with findings is never also counted as failed.
  const failed: FailedRow[] = [];
  const failedIds = new Set<string>();
  for (const row of input.failed ?? []) {
    if (!row || typeof row.customer_id !== 'string' || !row.customer_id) continue;
    if (affectedIds.has(row.customer_id) || failedIds.has(row.customer_id)) continue;
    const reason = cleanText(row.reason);
    failedIds.add(row.customer_id);
    failed.push({ customer_id: row.customer_id, reason: reason || 'Not analysed.' });
  }

  // No-issue customers: distinct, never overlapping findings or failed rows.
  const noIssue: string[] = [];
  const noIssueIds = new Set<string>();
  for (const customerId of input.noIssue ?? []) {
    if (typeof customerId !== 'string' || !customerId) continue;
    if (affectedIds.has(customerId) || failedIds.has(customerId) || noIssueIds.has(customerId)) continue;
    noIssueIds.add(customerId);
    noIssue.push(customerId);
  }

  // New issues: unnumbered, health risks first (G-5). Only for customers in this run.
  const newIssues: NewIssueFinding[] = [];
  for (const entry of input.newIssues ?? []) {
    if (!entry || typeof entry.customer_id !== 'string' || !entry.customer_id) continue;
    const customerId = entry.customer_id;
    if (failedIds.has(customerId)) continue;
    if (!affectedIds.has(customerId) && !noIssueIds.has(customerId)) continue;
    const name = cleanText(entry.name);
    const reason = cleanText(entry.reason);
    if (!name || !reason) continue;
    newIssues.push({
      customer_id: customerId,
      name,
      reason,
      health_risk: entry.health_risk === true,
    });
  }
  // Stable sort: health risks first, original order kept inside each group.
  newIssues.sort((a, b) => Number(b.health_risk) - Number(a.health_risk));

  return {
    asOf,
    totals: {
      rows: customers.length + noIssue.length + failed.length,
      customersAffected: customers.length,
      noIssue: noIssue.length,
      notAnalysed: failed.length,
    },
    byPriority,
    byIssue,
    customers,
    newIssues,
    failed,
  };
}
