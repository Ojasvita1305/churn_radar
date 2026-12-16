import { ROW_FAILURE_REASONS } from './constants';
import { todayUtc } from './dates';
import { getAllIssues, incrementDailyUsage } from './issues';
import { maskMessage } from './masking';
import { classifyMessages, type ClassifyInput, type ClassifyOptions } from './model';
import { applyCodeRules, findReactionIssue, hasReactionKeyword } from './rules';
import type {
  BatchResponse,
  CustomerRow,
  FailedRow,
  Finding,
  Issue,
  ModelCallOutcome,
  ModelResult,
  NewIssueFinding,
} from './types';

export interface AnalyzeDeps {
  getIssues: () => Promise<Issue[]>;
  incrementUsage: (day: string) => Promise<boolean>;
  classify: (options: ClassifyOptions) => Promise<ModelCallOutcome>;
  now: () => Date;
  log: (line: string) => void;
}

const defaultDeps: AnalyzeDeps = {
  getIssues: getAllIssues,
  incrementUsage: incrementDailyUsage,
  classify: classifyMessages,
  now: () => new Date(),
  log: (line: string) => console.warn(line),
};

export type AnalyzeBatchResult =
  | { ok: true; data: BatchResponse }
  | { ok: false; code: 'CAP_REACHED' };

const REACTION_REASON =
  'Message mentions a reaction symptom such as rash, burning or breakout (keyword safety check).';
const REACTION_ACTION = 'Contact the customer promptly and advise them to pause use of the product.';

/**
 * Processes one batch of up to 20 valid rows: active issues, code rules,
 * masking, one model call for every non-empty message, output checks/retry,
 * and a merge of rule and model findings.
 */
export async function analyzeBatch(
  rows: CustomerRow[],
  batchNumber = 0,
  overrides: Partial<AnalyzeDeps> = {},
): Promise<AnalyzeBatchResult> {
  const deps: AnalyzeDeps = { ...defaultDeps, ...overrides };
  const asOf = todayUtc(deps.now());

  const issues = await deps.getIssues();
  const priorityOf = new Map(issues.map((issue) => [issue.id, issue.priority]));

  // Active AI issues only. Priorities are not part of the model input.
  const activeAiIssues = issues
    .filter((issue) => issue.active && issue.detected_by === 'ai')
    .sort((a, b) => a.priority - b.priority || a.id - b.id);
  const activeAiIds = new Set(activeAiIssues.map((issue) => issue.id));

  // 1. Code rules for every row, independent of the model.
  const ruleFindingsByCustomer = new Map<string, Finding[]>();
  for (const row of rows) {
    ruleFindingsByCustomer.set(
      row.customer_id,
      applyCodeRules(row, issues, asOf).map((finding) => ({
        customer_id: row.customer_id,
        issue_id: finding.issue_id,
        reason: finding.reason,
        action: finding.action,
        source: 'rule' as const,
      })),
    );
  }

  // 2. Mask messages and build model input (only non-empty messages).
  const items: ClassifyInput[] = [];
  const maskedByCustomer = new Map<string, string>();
  for (const row of rows) {
    const message = (row.last_message ?? '').trim();
    if (!message) continue;
    const masked = maskMessage(message);
    items.push({ customer_id: row.customer_id, message: masked });
    maskedByCustomer.set(row.customer_id, masked);
  }

  // 3. Rows without a message never need the model: rules only.
  if (items.length === 0) {
    return {
      ok: true,
      data: assembleBatch({
        rows,
        issues,
        priorityOf,
        activeAiIds,
        reactionIssue: findReactionIssue(issues),
        ruleFindingsByCustomer,
        maskedByCustomer,
        resultsByCustomer: new Map(),
        sentToModel: new Set(),
        failureReason: null,
      }),
    };
  }

  // 4. Reserve a daily model batch, then call the model once for this batch.
  const allowed = await deps.incrementUsage(asOf);
  if (!allowed) return { ok: false, code: 'CAP_REACHED' };

  const outcome = await deps.classify({
    items,
    issues: activeAiIssues,
    coveredTopics: issues
      .filter((issue) => issue.active && issue.detected_by === 'code')
      .map((issue) => issue.name),
    batchNumber,
    log: deps.log,
  });

  const sentToModel = new Set(items.map((item) => item.customer_id));

  if (outcome.ok) {
    const resultsByCustomer = new Map<string, ModelResult>(
      outcome.results.map((result) => [result.customer_id, result]),
    );
    return {
      ok: true,
      data: assembleBatch({
        rows,
        issues,
        priorityOf,
        activeAiIds,
        reactionIssue: findReactionIssue(issues),
        ruleFindingsByCustomer,
        maskedByCustomer,
        resultsByCustomer,
        sentToModel,
        failureReason: null,
      }),
    };
  }

  const failureReason =
    outcome.reason === 'AI_INVALID'
      ? ROW_FAILURE_REASONS.AI_INVALID
      : ROW_FAILURE_REASONS.AI_UNAVAILABLE;

  return {
    ok: true,
    data: assembleBatch({
      rows,
      issues,
      priorityOf,
      activeAiIds,
      reactionIssue: findReactionIssue(issues),
      ruleFindingsByCustomer,
      maskedByCustomer,
      resultsByCustomer: new Map(),
      sentToModel,
      failureReason,
    }),
  };
}

function assembleBatch(input: {
  rows: CustomerRow[];
  issues: Issue[];
  priorityOf: Map<number, number>;
  activeAiIds: Set<number>;
  reactionIssue: Issue | undefined;
  ruleFindingsByCustomer: Map<string, Finding[]>;
  maskedByCustomer: Map<string, string>;
  resultsByCustomer: Map<string, ModelResult>;
  sentToModel: Set<string>;
  failureReason: string | null;
}): BatchResponse {
  const {
    rows,
    priorityOf,
    activeAiIds,
    reactionIssue,
    ruleFindingsByCustomer,
    maskedByCustomer,
    resultsByCustomer,
    sentToModel,
    failureReason,
  } = input;

  const findings: Finding[] = [];
  const newIssues: NewIssueFinding[] = [];
  const noIssue: string[] = [];
  const failed: FailedRow[] = [];

  for (const row of rows) {
    const customerId = row.customer_id;

    // Every row sent to the model appears in results, or here in failed. G-3.
    if (sentToModel.has(customerId) && !resultsByCustomer.has(customerId)) {
      failed.push({
        customer_id: customerId,
        reason: failureReason ?? ROW_FAILURE_REASONS.AI_UNAVAILABLE,
      });
      continue;
    }

    const rowFindings: Finding[] = [...(ruleFindingsByCustomer.get(customerId) ?? [])];
    const result = resultsByCustomer.get(customerId);

    if (result) {
      for (const issue of result.issues) {
        if (!activeAiIds.has(issue.issue_id)) continue;
        rowFindings.push({
          customer_id: customerId,
          issue_id: issue.issue_id,
          reason: issue.reason,
          action: issue.action,
          source: 'ai',
        });
      }

      for (const newIssue of result.new_issues) {
        newIssues.push({
          customer_id: customerId,
          name: newIssue.name,
          reason: newIssue.reason,
          health_risk: newIssue.health_risk,
        });
      }

      // Risk mitigation: clear reaction words always raise the active skin-reaction issue.
      const maskedMessage = maskedByCustomer.get(customerId) ?? '';
      if (reactionIssue && hasReactionKeyword(maskedMessage)) {
        const alreadyRaised = rowFindings.some((finding) => finding.issue_id === reactionIssue.id);
        if (!alreadyRaised) {
          rowFindings.push({
            customer_id: customerId,
            issue_id: reactionIssue.id,
            reason: REACTION_REASON,
            action: REACTION_ACTION,
            source: 'rule',
          });
        }
      }
    }

    if (rowFindings.length === 0) {
      noIssue.push(customerId);
    } else {
      rowFindings.sort(
        (a, b) =>
          (priorityOf.get(a.issue_id) ?? 9) - (priorityOf.get(b.issue_id) ?? 9) ||
          a.issue_id - b.issue_id,
      );
      findings.push(...rowFindings);
    }
  }

  return { findings, newIssues, noIssue, failed };
}
