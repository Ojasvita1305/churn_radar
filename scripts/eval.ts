/**
 * Evaluation harness (PRD section 11).
 *
 *   npm run eval
 *
 * Runs the test set in eval/test-set.csv against the same classifier used by
 * the app (masking + Groq JSON call + output check + reaction keyword safety
 * check), runs the code-rule fixtures, checks every threshold and writes
 * eval-results.json and eval-results.md at the project root.
 *
 * Keys are read from .env.local (never printed). Results contain only case
 * ids, issue ids/names and generated new-issue names.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { BATCH_SIZE } from '../lib/constants';
import { maskMessage } from '../lib/masking';
import { classifyMessages } from '../lib/model';
import { applyCodeRules, hasReactionKeyword } from '../lib/rules';
import type { CustomerRow, Issue, ModelCallOutcome, ModelResult } from '../lib/types';

const ROOT = resolve(__dirname, '..');
const TEST_SET_PATH = resolve(ROOT, 'eval/test-set.csv');
const FIXTURES_PATH = resolve(ROOT, 'eval/code-rules-fixtures.json');
const RESULTS_JSON_PATH = resolve(ROOT, 'eval-results.json');
const RESULTS_MD_PATH = resolve(ROOT, 'eval-results.md');

// Fixed constants so the harness runs the same classifier input as the app.
const SKIN_REACTION_ISSUE_ID = 1;
const NEW_ISSUE_THRESHOLD = 0.8;
const PRECISION_THRESHOLD = 0.85;
const RECALL_THRESHOLD = 0.85;
const INVALID_THRESHOLD = 0.02;

const BASE_AI_ISSUES: Issue[] = [
  {
    id: 1,
    name: 'Skin reaction: rash, burning, breakout',
    description:
      'Customer reports a skin reaction such as rash, burning, itching, redness, swelling or a breakout after using a product.',
    priority: 1,
    detected_by: 'ai',
    active: true,
    updated_at: '',
    rule_key: null,
  },
  {
    id: 3,
    name: 'Switching brand or cancelling',
    description:
      'Customer says they are switching to another brand, cancelling their subscription or stopping their orders.',
    priority: 2,
    detected_by: 'ai',
    active: true,
    updated_at: '',
    rule_key: null,
  },
  {
    id: 4,
    name: 'Damaged, wrong or suspected fake product',
    description:
      'Customer received a damaged, leaking, wrong or suspected counterfeit product.',
    priority: 2,
    detected_by: 'ai',
    active: true,
    updated_at: '',
    rule_key: null,
  },
  {
    id: 6,
    name: 'Product did not work: dryness, oiliness, no tan removal',
    description:
      'Customer says the product did not deliver its result, such as dryness, oiliness or no tan removal.',
    priority: 3,
    detected_by: 'ai',
    active: true,
    updated_at: '',
    rule_key: null,
  },
  {
    id: 10,
    name: 'Dislikes fragrance, lather, texture or packaging',
    description:
      'Customer complains about the fragrance, lather, texture or packaging of the product.',
    priority: 5,
    detected_by: 'ai',
    active: true,
    updated_at: '',
    rule_key: null,
  },
];

// Active code-detected issues from the base list (PRD section 7). Only the
// names are shared with the model so it does not repeat them as new issues.
const BASE_CODE_ISSUES: Issue[] = [
  {
    id: 2,
    name: 'Paid with no delivery after the expected date, or refund pending',
    description:
      'Payment is marked refund pending, or a paid order is still undelivered after its expected delivery date.',
    priority: 1,
    detected_by: 'code',
    active: true,
    updated_at: '',
    rule_key: 'no_delivery_or_refund',
  },
  {
    id: 5,
    name: 'Two or more complaints, or one still open',
    description:
      'The customer has two or more complaints recorded, or one complaint that is still open.',
    priority: 2,
    detected_by: 'code',
    active: true,
    updated_at: '',
    rule_key: 'complaints',
  },
  {
    id: 7,
    name: 'Rating of 1 to 3',
    description: 'The customer gave an order rating of 1, 2 or 3 out of 5.',
    priority: 3,
    detected_by: 'code',
    active: true,
    updated_at: '',
    rule_key: 'low_rating',
  },
  {
    id: 8,
    name: 'Delivered later than expected',
    description: 'The order was delivered after its expected delivery date.',
    priority: 4,
    detected_by: 'code',
    active: true,
    updated_at: '',
    rule_key: 'late_delivery',
  },
  {
    id: 9,
    name: 'Refill skipped, paused or overdue by 7 days',
    description:
      'The refill was skipped or paused, or it is at least 7 days past the due date based on product usage days.',
    priority: 4,
    detected_by: 'code',
    active: true,
    updated_at: '',
    rule_key: 'refill',
  },
];

const ALL_BASE_ISSUES = [...BASE_AI_ISSUES, ...BASE_CODE_ISSUES];
const ISSUE_NAME = new Map(ALL_BASE_ISSUES.map((issue) => [issue.id, issue.name]));

interface TestCase {
  id: string;
  message: string;
  expectedIds: number[];
  expectedNew: boolean;
  category: string;
}

function loadEnvLocal(): void {
  const file = resolve(ROOT, '.env.local');
  if (!existsSync(file)) return;
  for (const rawLine of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      if (row.some((cell) => cell.trim() !== '')) rows.push(row);
      row = [];
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    if (row.some((cell) => cell.trim() !== '')) rows.push(row);
  }
  return rows;
}

function loadTestSet(): TestCase[] {
  const table = parseCsv(readFileSync(TEST_SET_PATH, 'utf8'));
  const header = table[0].map((cell) => cell.trim());
  const col = (name: string) => {
    const index = header.indexOf(name);
    if (index < 0) throw new Error(`test-set.csv is missing the "${name}" column`);
    return index;
  };
  const iId = col('id');
  const iMessage = col('message');
  const iExpected = col('expected_issue_ids');
  const iNew = col('expected_new');
  const iCategory = col('category');

  return table.slice(1).map((cells) => {
    const expectedRaw = (cells[iExpected] ?? '').trim();
    const expectedIds = expectedRaw
      ? expectedRaw
          .split(/[;|]/)
          .map((part) => Number(part.trim()))
          .filter((value) => Number.isInteger(value))
      : [];
    return {
      id: (cells[iId] ?? '').trim(),
      message: (cells[iMessage] ?? '').trim(),
      expectedIds,
      expectedNew: (cells[iNew] ?? '').trim().toLowerCase() === 'yes',
      category: (cells[iCategory] ?? '').trim(),
    };
  });
}

interface CaseResult {
  id: string;
  category: string;
  expectedIds: number[];
  modelIds: number[];
  safetyNetAdded: boolean;
  predictedIds: number[];
  expectedNew: boolean;
  newIssues: string[];
  failed: boolean;
  failureReason: string;
  issueMatch: boolean;
  newMatch: boolean;
}

interface RuleFixture {
  name: string;
  row: CustomerRow;
  expected: number[];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

function formatPct(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function sortNumbers(values: number[]): number[] {
  return [...values].sort((a, b) => a - b);
}

async function runRulesFixtures(): Promise<{ name: string; expected: number[]; actual: number[]; pass: boolean }[]> {
  const data = JSON.parse(readFileSync(FIXTURES_PATH, 'utf8')) as {
    asOf: string;
    fixtures: RuleFixture[];
  };
  return data.fixtures.map((fixture) => {
    const actual = sortNumbers(
      applyCodeRules(fixture.row, ALL_BASE_ISSUES, data.asOf).map((finding) => finding.issue_id),
    );
    const expected = sortNumbers(fixture.expected);
    return {
      name: fixture.name,
      expected,
      actual,
      pass: expected.length === actual.length && expected.every((id, index) => id === actual[index]),
    };
  });
}

async function main(): Promise<void> {
  loadEnvLocal();
  const modelName = process.env.GROQ_MODEL || '(GROQ_MODEL not set)';
  if (!process.env.GROQ_API_KEY || !process.env.GROQ_MODEL) {
    throw new Error('GROQ_API_KEY and GROQ_MODEL must be set (for example in .env.local).');
  }

  const cases = loadTestSet();
  if (cases.length < 40) throw new Error(`Expected at least 40 test cases, found ${cases.length}.`);

  // 1. Code rules: deterministic, must be 100%.
  const ruleResults = await runRulesFixtures();
  const rulesPassed = ruleResults.filter((r) => r.pass).length;
  const codeRulesAccuracy = ruleResults.length > 0 ? rulesPassed / ruleResults.length : 0;

  // 2. Message classification in batches of 20, sequential like the app.
  const modelResults = new Map<string, ModelResult>();
  const failureByCase = new Map<string, string>();
  const coveredTopics = BASE_CODE_ISSUES.map((issue) => issue.name);
  const batchLog: {
    batch: number;
    rows: number;
    ok: boolean;
    attempts: number;
    reason: string;
    durationMs: number;
  }[] = [];

  const startedAt = Date.now();
  const batches: TestCase[][] = [];
  for (let i = 0; i < cases.length; i += BATCH_SIZE) batches.push(cases.slice(i, i + BATCH_SIZE));

  const harnessLog = (line: string) => console.log(`  ${line}`);

  for (let index = 0; index < batches.length; index += 1) {
    const batch = batches[index];
    const batchNumber = index + 1;
    const items = batch.map((testCase) => ({
      customer_id: testCase.id,
      message: maskMessage(testCase.message),
    }));

    const batchStarted = Date.now();
    let outcome: ModelCallOutcome | null = null;
    // The harness retries a whole batch after a pause if the free tier is busy,
    // so an evaluation run is not lost to a temporary rate limit. The
    // classifier itself already made its one automatic retry.
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      outcome = await classifyMessages({
        items,
        issues: BASE_AI_ISSUES,
        coveredTopics,
        batchNumber,
        log: (line) => console.log(`  ${line}`),
      });
      if (outcome.ok) break;
      if (attempt < 3) {
        console.log(`  batch ${batchNumber} not ok (${outcome.reason}); waiting 20 s before retrying the batch`);
        await sleep(20_000);
      }
    }
    const durationMs = Date.now() - batchStarted;

    if (outcome && outcome.ok) {
      for (const result of outcome.results) modelResults.set(result.customer_id, result);
      batchLog.push({
        batch: batchNumber,
        rows: batch.length,
        ok: true,
        attempts: outcome.attempts,
        reason: '',
        durationMs,
      });
      console.log(`batch ${batchNumber}: ${batch.length} rows classified in ${(durationMs / 1000).toFixed(1)} s`);
    } else {
      const reason = outcome ? outcome.reason : 'AI_UNAVAILABLE';
      for (const testCase of batch) failureByCase.set(testCase.id, reason);
      batchLog.push({
        batch: batchNumber,
        rows: batch.length,
        ok: false,
        attempts: outcome?.attempts ?? 0,
        reason,
        durationMs,
      });
      console.log(`batch ${batchNumber}: failed after retries (${reason})`);
    }
    if (index < batches.length - 1) await sleep(3_000);
  }
  const modelDurationMs = Date.now() - startedAt;

  // 3. Per-case predictions: model issue ids plus the reaction keyword safety check.
  const caseResults: CaseResult[] = cases.map((testCase) => {
    const result = modelResults.get(testCase.id);
    const failed = !result;
    const masked = maskMessage(testCase.message);
    const modelIds = sortNumbers(
      result
        ? [...new Set(result.issues.map((issue) => issue.issue_id))].filter((id) =>
            BASE_AI_ISSUES.some((issue) => issue.id === id),
          )
        : [],
    );
    const safetyNetAdded =
      !failed && hasReactionKeyword(masked) && !modelIds.includes(SKIN_REACTION_ISSUE_ID);
    const predictedIds = safetyNetAdded
      ? sortNumbers([...modelIds, SKIN_REACTION_ISSUE_ID])
      : modelIds;
    const newIssues = result ? result.new_issues.map((entry) => entry.name) : [];
    const expectedSorted = sortNumbers(testCase.expectedIds);
    const issueMatch =
      expectedSorted.length === predictedIds.length &&
      expectedSorted.every((id, i) => id === predictedIds[i]);
    return {
      id: testCase.id,
      category: testCase.category,
      expectedIds: expectedSorted,
      modelIds,
      safetyNetAdded,
      predictedIds,
      expectedNew: testCase.expectedNew,
      newIssues,
      failed,
      failureReason: failureByCase.get(testCase.id) ?? '',
      issueMatch,
      newMatch: testCase.expectedNew ? newIssues.length > 0 : newIssues.length === 0,
    };
  });

  // 4. Metrics.
  let tp = 0;
  let fp = 0;
  let fn = 0;
  for (const result of caseResults) {
    const expected = new Set(result.expectedIds);
    const predicted = new Set(result.predictedIds);
    for (const id of predicted) {
      if (expected.has(id)) tp += 1;
      else fp += 1;
    }
    for (const id of expected) {
      if (!predicted.has(id)) fn += 1;
    }
  }
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;

  const skinCases = caseResults.filter((result) => result.expectedIds.includes(SKIN_REACTION_ISSUE_ID));
  const skinDetected = skinCases.filter((result) => result.predictedIds.includes(SKIN_REACTION_ISSUE_ID));
  const skinRawModel = skinCases.filter((result) => result.modelIds.includes(SKIN_REACTION_ISSUE_ID));
  const skinRate = skinCases.length > 0 ? skinDetected.length / skinCases.length : 1;

  const newCases = caseResults.filter((result) => result.expectedNew);
  const newDetected = newCases.filter((result) => result.newIssues.length > 0);
  const newRate = newCases.length > 0 ? newDetected.length / newCases.length : 1;

  const invalidRows = caseResults.filter((result) => result.failureReason === 'AI_INVALID').length;
  const unavailableRows = caseResults.filter((result) => result.failureReason === 'AI_UNAVAILABLE').length;
  const failedRows = caseResults.filter((result) => result.failed).length;
  const invalidRate = caseResults.length > 0 ? invalidRows / caseResults.length : 0;

  const exactMatches = caseResults.filter((result) => result.issueMatch).length;
  const issueStats = BASE_AI_ISSUES.map((issue) => ({
    issueId: issue.id,
    name: issue.name,
    expected: caseResults.filter((result) => result.expectedIds.includes(issue.id)).length,
    predicted: caseResults.filter((result) => result.predictedIds.includes(issue.id)).length,
    truePositives: caseResults.filter(
      (result) => result.expectedIds.includes(issue.id) && result.predictedIds.includes(issue.id),
    ).length,
  }));

  const thresholds = [
    { name: 'Correct issue tags - precision', value: formatPct(precision), threshold: 'at least 85%', pass: precision >= PRECISION_THRESHOLD },
    { name: 'Correct issue tags - recall', value: formatPct(recall), threshold: 'at least 85%', pass: recall >= RECALL_THRESHOLD },
    { name: 'Skin reactions detected', value: `${skinDetected.length}/${skinCases.length} (${formatPct(skinRate)})`, threshold: '100%', pass: skinCases.length > 0 && skinDetected.length === skinCases.length },
    { name: 'New issues recognised as new', value: `${newDetected.length}/${newCases.length} (${formatPct(newRate)})`, threshold: 'at least 80%', pass: newCases.length > 0 && newRate >= NEW_ISSUE_THRESHOLD },
    { name: 'Invalid output after one retry', value: `${invalidRows}/${caseResults.length} rows (${formatPct(invalidRate)})`, threshold: 'at most 2% of rows', pass: invalidRate <= INVALID_THRESHOLD },
    { name: 'Code rules correct', value: `${rulesPassed}/${ruleResults.length} (${formatPct(codeRulesAccuracy)})`, threshold: '100%', pass: ruleResults.length > 0 && rulesPassed === ruleResults.length },
  ];
  const failures = caseResults.filter((result) => !result.issueMatch || !result.newMatch || result.failed);

  const output = {
    generatedAt: new Date().toISOString(),
    model: modelName,
    testSet: 'eval/test-set.csv',
    caseCount: cases.length,
    categories: [...new Set(cases.map((testCase) => testCase.category))].map((category) => ({
      category,
      cases: cases.filter((testCase) => testCase.category === category).length,
    })),
    thresholds,
    allThresholdsMet: thresholds.every((threshold) => threshold.pass),
    metrics: {
      issueTags: {
        truePositives: tp,
        falsePositives: fp,
        falseNegatives: fn,
        precision,
        recall,
        exactCaseMatches: exactMatches,
        cases: caseResults.length,
        perIssue: issueStats,
      },
      skinReactions: {
        expected: skinCases.length,
        detectedAfterSafetyNet: skinDetected.length,
        detectedByModelAlone: skinRawModel.length,
        safetyNetAdditions: caseResults.filter((result) => result.safetyNetAdded).length,
        missed: skinCases
          .filter((result) => !result.predictedIds.includes(SKIN_REACTION_ISSUE_ID))
          .map((result) => result.id),
        rawModelMisses: skinCases
          .filter((result) => !result.modelIds.includes(SKIN_REACTION_ISSUE_ID))
          .map((result) => result.id),
      },
      newIssues: {
        expected: newCases.length,
        recognised: newDetected.length,
        rate: newRate,
        cases: newCases.map((result) => ({
          id: result.id,
          expected: result.expectedNew,
          newIssues: result.newIssues,
          pass: result.newIssues.length > 0,
        })),
        falseNewIssueCases: caseResults
          .filter((result) => !result.expectedNew && result.newIssues.length > 0)
          .map((result) => ({ id: result.id, newIssues: result.newIssues })),
      },
      invalidOutput: {
        rows: caseResults.length,
        invalidRowsAfterRetry: invalidRows,
        unavailableRowsAfterHarnessRetries: unavailableRows,
        failedRows,
        rate: invalidRate,
      },
      codeRules: {
        fixtures: ruleResults.length,
        passed: rulesPassed,
        results: ruleResults,
      },
      timing: {
        modelDurationMs,
        modelDurationSeconds: Math.round(modelDurationMs / 100) / 10,
        batches: batchLog,
      },
    },
    cases: caseResults,
    failures: failures.map((result) => ({
      id: result.id,
      category: result.category,
      expectedIds: result.expectedIds,
      predictedIds: result.predictedIds,
      expectedNew: result.expectedNew,
      newIssues: result.newIssues,
      failed: result.failed,
      failureReason: result.failureReason,
    })),
    notes: [] as string[],
  };

  // Plain-language notes for gaps (used by the README).
  for (const threshold of thresholds) {
    if (!threshold.pass) {
      output.notes.push(`${threshold.name}: ${threshold.value} (threshold ${threshold.threshold}).`);
    }
  }
  if (skinCases.length > skinRawModel.length) {
    const missed = skinCases
      .filter((result) => !result.modelIds.includes(SKIN_REACTION_ISSUE_ID))
      .map((result) => result.id);
    output.notes.push(
      `Model alone missed skin reaction wording on ${missed.join(', ')}; the reaction keyword safety check raised the skin-reaction issue for ${caseResults.filter((r) => r.safetyNetAdded).length} case(s).`,
    );
  }
  if (unavailableRows > 0) {
    output.notes.push(
      `${unavailableRows} row(s) were still not classified after harness retries because the free tier stayed busy; see the batch log.`,
    );
  }
  if (output.notes.length === 0) output.notes.push('No gaps found against the PRD section 11 thresholds in this run.');

  writeFileSync(RESULTS_JSON_PATH, `${JSON.stringify(output, null, 2)}\n`, 'utf8');

  const md: string[] = [];
  md.push('# Churn Radar evaluation results');
  md.push('');
  md.push(`- Generated: ${output.generatedAt}`);
  md.push(`- Model: \`${modelName}\` via Groq`);
  md.push(`- Test set: \`eval/test-set.csv\` (${cases.length} cases, ${batches.length} batch${batches.length === 1 ? '' : 'es'} of up to ${BATCH_SIZE})`);
  md.push(`- Code-rule fixtures: \`eval/code-rules-fixtures.json\` (${ruleResults.length} fixtures)`);
  md.push(`- Run by: \`npm run eval\``);
  md.push('');
  md.push('## Thresholds');
  md.push('');
  md.push('| Metric | Result | Threshold | Status |');
  md.push('| --- | --- | --- | --- |');
  for (const threshold of thresholds) {
    md.push(`| ${threshold.name} | ${threshold.value} | ${threshold.threshold} | ${threshold.pass ? 'PASS' : 'GAP'} |`);
  }
  md.push('');
  md.push(`Overall: **${output.allThresholdsMet ? 'all thresholds met in this run' : 'some thresholds not met - see gaps below'}**.`);
  md.push('');
  md.push('## Issue-tag detail');
  md.push('');
  md.push(`- True positives: ${tp}, false positives: ${fp}, false negatives: ${fn}`);
  md.push(`- Precision: ${formatPct(precision)}, recall: ${formatPct(recall)}`);
  md.push(`- Exact case matches (all expected issues, nothing extra): ${exactMatches}/${caseResults.length}`);
  md.push('');
  md.push('| Issue | Expected cases | Predicted cases | True positives |');
  md.push('| --- | --- | --- | --- |');
  for (const stat of issueStats) {
    md.push(`| ${stat.issueId}: ${stat.name} | ${stat.expected} | ${stat.predicted} | ${stat.truePositives} |`);
  }
  md.push('');
  md.push('## Skin reactions');
  md.push('');
  md.push(`- Expected: ${skinCases.length} cases`);
  md.push(`- Detected in final output (model or reaction keyword safety check): ${skinDetected.length}/${skinCases.length}`);
  md.push(`- Detected by the model alone: ${skinRawModel.length}/${skinCases.length}`);
  md.push(`- Safety check added the skin-reaction issue on: ${caseResults.filter((r) => r.safetyNetAdded).map((r) => r.id).join(', ') || 'no cases'}`);
  md.push(`- Missed: ${output.metrics.skinReactions.missed.join(', ') || 'none'}`);
  md.push('');
  md.push('## New issues');
  md.push('');
  md.push(`- Recognised as new: ${newDetected.length}/${newCases.length}`);
  md.push('');
  md.push('| Case | Expected new | New issue names proposed | Counted |');
  md.push('| --- | --- | --- | --- |');
  for (const entry of output.metrics.newIssues.cases) {
    md.push(`| ${entry.id} | ${entry.expected ? 'yes' : 'no'} | ${entry.newIssues.join('; ') || 'none'} | ${entry.pass ? 'yes' : 'no'} |`);
  }
  md.push('');
  md.push(`- Cases outside the new-issue category that also produced a new issue: ${output.metrics.newIssues.falseNewIssueCases.map((entry) => `${entry.id} (${entry.newIssues.join('; ')})`).join(', ') || 'none'}`);
  md.push('');
  md.push('## Invalid output, availability and timing');
  md.push('');
  md.push(`- Rows: ${caseResults.length}`);
  md.push(`- Invalid output after one retry: ${invalidRows} row(s) (${formatPct(invalidRate)})`);
  md.push(`- Rows still unavailable after harness batch retries: ${unavailableRows}`);
  md.push(`- Total model time: ${(modelDurationMs / 1000).toFixed(1)} s`);
  md.push('');
  md.push('| Batch | Rows | Result | Classifier attempts | Batch time |');
  md.push('| --- | --- | --- | --- | --- |');
  for (const batch of batchLog) {
    md.push(`| ${batch.batch} | ${batch.rows} | ${batch.ok ? 'ok' : `failed (${batch.reason})`} | ${batch.attempts} | ${(batch.durationMs / 1000).toFixed(1)} s |`);
  }
  md.push('');
  md.push('## Code rules');
  md.push('');
  md.push(`Passed ${rulesPassed}/${ruleResults.length} fixtures.`);
  md.push('');
  md.push('| Fixture | Expected issue ids | Actual issue ids | Status |');
  md.push('| --- | --- | --- | --- |');
  for (const rule of ruleResults) {
    md.push(`| ${rule.name} | ${rule.expected.join(', ') || 'none'} | ${rule.actual.join(', ') || 'none'} | ${rule.pass ? 'PASS' : 'FAIL'} |`);
  }
  md.push('');
  md.push('## Per-case results');
  md.push('');
  md.push('| Case | Category | Expected issues | Model issues | Safety check added | Final issues | New issues proposed | Failed | Match |');
  md.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const result of caseResults) {
    md.push(
      `| ${result.id} | ${result.category} | ${result.expectedIds.join(', ') || 'none'} | ${result.modelIds.join(', ') || 'none'} | ${result.safetyNetAdded ? 'yes (1)' : 'no'} | ${result.predictedIds.join(', ') || 'none'} | ${result.newIssues.join('; ') || 'none'} | ${result.failed ? result.failureReason || 'yes' : 'no'} | ${result.issueMatch && result.newMatch && !result.failed ? 'yes' : 'no'} |`,
    );
  }
  md.push('');
  md.push('## Gaps and notes');
  md.push('');
  for (const note of output.notes) md.push(`- ${note}`);
  md.push('');
  writeFileSync(RESULTS_MD_PATH, md.join('\n'), 'utf8');

  console.log('');
  console.log('Evaluation summary');
  for (const threshold of thresholds) {
    console.log(`  ${threshold.pass ? 'PASS' : 'GAP '} ${threshold.name}: ${threshold.value} (${threshold.threshold})`);
  }
  for (const note of output.notes) console.log(`  note: ${note}`);
  console.log(`  wrote ${RESULTS_JSON_PATH}`);
  console.log(`  wrote ${RESULTS_MD_PATH}`);
}

main().catch((error: unknown) => {
  // Only print our own safe message; never dump environment values.
  console.error(error instanceof Error ? error.message : 'Evaluation failed.');
  process.exit(1);
});
