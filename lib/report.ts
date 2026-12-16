import type { Summary } from './types';

/**
 * Shared report rows derived only from the summary object. The screen and all
 * three downloads use the same summary figures; nothing here recomputes a count.
 */
export type ReportCell = string | number;

export const REPORT_NOTICE = 'Simulated data only. Not affiliated with any brand.';
export const REPORT_SUBTITLE = 'Churn Radar summary — prototype output, not real customer data.';

export const TOTALS_HEAD = ['Metric', 'Value'];
export const PRIORITY_HEAD = ['Priority', 'Customers'];
export const BY_ISSUE_HEAD = ['Issue', 'Priority', 'Customers'];
export const CUSTOMERS_HEAD = [
  'Customer',
  'Customer priority',
  'Issue count',
  'Issue',
  'Issue priority',
  'Source',
  'Reason',
  'Suggested action',
];
export const NEW_ISSUES_HEAD = ['Customer', 'New issue', 'Health risk', 'Reason'];
export const FAILED_HEAD = ['Customer', 'Reason'];

export function totalsRows(summary: Summary): ReportCell[][] {
  return [
    ['Rows analysed', summary.totals.rows],
    ['Customers affected', summary.totals.customersAffected],
    ['No issue', summary.totals.noIssue],
    ['Not analysed', summary.totals.notAnalysed],
  ];
}

export function priorityRows(summary: Summary): ReportCell[][] {
  return summary.byPriority.map((row) => [`Priority ${row.priority}`, row.customers]);
}

export function byIssueRows(summary: Summary): ReportCell[][] {
  return summary.byIssue.map((row) => [row.name, `P${row.priority}`, row.customers]);
}

export function customerRows(summary: Summary): ReportCell[][] {
  return summary.customers.flatMap((customer) =>
    customer.issues.map((issue) => [
      customer.customer_id,
      `P${customer.priority}`,
      customer.issueCount,
      issue.name,
      `P${issue.priority}`,
      issue.source === 'ai' ? 'AI' : 'Code',
      issue.reason,
      issue.action,
    ]),
  );
}

export function newIssueRows(summary: Summary): ReportCell[][] {
  return summary.newIssues.map((row) => [row.customer_id, row.name, row.health_risk ? 'Yes' : 'No', row.reason]);
}

export function failedRows(summary: Summary): ReportCell[][] {
  return summary.failed.map((row) => [row.customer_id, row.reason]);
}
