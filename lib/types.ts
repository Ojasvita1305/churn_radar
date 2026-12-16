export type DetectedBy = 'code' | 'ai';
export type Source = 'rule' | 'ai';

export interface Issue {
  id: number;
  name: string;
  description: string;
  priority: number;
  detected_by: DetectedBy;
  active: boolean;
  updated_at: string;
  rule_key: string | null;
}

export type PaymentStatus = 'paid' | 'cod' | 'refund_pending';
export type RefillStatus = 'reordered' | 'skipped' | 'paused' | 'none';
export type ComplaintStatus = 'open' | 'resolved';

/** A validated customer row. Raw uploaded rows never leave the browser except through the API calls. */
export interface CustomerRow {
  customer_id: string;
  product: string;
  order_date: string;
  expected_delivery_date?: string;
  delivery_date: string;
  payment_status: PaymentStatus;
  refill_status?: RefillStatus;
  rating?: number;
  last_message?: string;
  complaint_count?: number;
  complaint_status?: ComplaintStatus;
}

export interface RejectedRow {
  rowNumber: number;
  reasons: string[];
}

export interface ValidationResponse {
  valid: CustomerRow[];
  rejected: RejectedRow[];
}

export interface Finding {
  customer_id: string;
  issue_id: number;
  reason: string;
  action: string;
  source: Source;
}

export interface NewIssueFinding {
  customer_id: string;
  name: string;
  reason: string;
  health_risk: boolean;
}

export interface FailedRow {
  customer_id: string;
  reason: string;
}

export interface BatchResponse {
  findings: Finding[];
  newIssues: NewIssueFinding[];
  noIssue: string[];
  failed: FailedRow[];
}

export interface SummaryRequest {
  findings: Finding[];
  newIssues: NewIssueFinding[];
  noIssue: string[];
  failed: FailedRow[];
  warnings?: unknown[];
  /** customer_id -> YYYY-MM-DD. Supplied by the browser so the sort can use the oldest order date. */
  orderDates?: Record<string, string>;
}

export interface SummaryCustomerIssue {
  issueId: number;
  name: string;
  priority: number;
  source: Source;
  reason: string;
  action: string;
}

export interface SummaryCustomer {
  customer_id: string;
  priority: number;
  order_date: string;
  issueCount: number;
  issues: SummaryCustomerIssue[];
}

export interface SummaryByIssue {
  issueId: number;
  name: string;
  priority: number;
  customers: number;
}

export interface Summary {
  asOf: string;
  totals: {
    rows: number;
    customersAffected: number;
    noIssue: number;
    notAnalysed: number;
  };
  byPriority: { priority: number; customers: number }[];
  byIssue: SummaryByIssue[];
  customers: SummaryCustomer[];
  newIssues: NewIssueFinding[];
  failed: FailedRow[];
}

export interface ApiErrorBody {
  error: { code: string; message: string };
}

export type AnalysisPhase = 'idle' | 'validated' | 'analysing' | 'done' | 'partial' | 'stale';

/** Shape returned by the model for each customer message. */
export interface ModelResult {
  customer_id: string;
  issues: { issue_id: number; reason: string; action: string }[];
  new_issues: { name: string; reason: string; health_risk: boolean }[];
}

export type ModelCallOutcome =
  | { ok: true; results: ModelResult[]; attempts: number }
  | { ok: false; reason: 'AI_UNAVAILABLE' | 'AI_INVALID' | 'CAP_REACHED' | 'CONFIG'; attempts: number; detail?: string };
