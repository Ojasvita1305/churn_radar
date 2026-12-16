'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { readApiError } from '@/lib/client-api';
import { BATCH_SIZE, MESSAGES, ROW_FAILURE_REASONS } from '@/lib/constants';
import { parseXlsxFile, SheetError } from '@/lib/sheet-import';
import type {
  AnalysisPhase,
  BatchResponse,
  CustomerRow,
  FailedRow,
  Finding,
  Issue,
  NewIssueFinding,
  RejectedRow,
  Summary,
  ValidationResponse,
} from '@/lib/types';
import { AnalysisPanel } from './AnalysisPanel';
import { IssuePriorityList } from './IssuePriorityList';
import { SummaryView } from './SummaryView';
import { UploadCard } from './UploadCard';

const NETWORK_BATCH_REASON = 'Sorry, this batch could not be analysed. Please retry the failed rows.';
const VALIDATE_NETWORK_ERROR = 'Sorry, the file could not be checked right now. Please try again.';

interface SummaryPayload {
  findings: Finding[];
  newIssues: NewIssueFinding[];
  noIssue: string[];
  failed: FailedRow[];
}

function RadarMark() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className="h-14 w-14 shrink-0 drop-shadow">
      <circle cx="32" cy="32" r="30" fill="#0f172a" stroke="#2dd4bf" strokeOpacity="0.45" strokeWidth="2" />
      <circle cx="32" cy="32" r="20" fill="none" stroke="#2dd4bf" strokeOpacity="0.35" />
      <circle cx="32" cy="32" r="10" fill="none" stroke="#2dd4bf" strokeOpacity="0.5" />
      <path d="M32 32 L54 18 A26 26 0 0 0 32 6 Z" fill="#14b8a6" fillOpacity="0.4" />
      <circle cx="40" cy="24" r="3" fill="#fbbf24" />
      <circle cx="32" cy="32" r="2" fill="#5eead4" />
    </svg>
  );
}

export default function ChurnRadarApp() {
  const [issues, setIssues] = useState<Issue[] | null>(null);
  const [loadingIssues, setLoadingIssues] = useState(true);
  const [issuesError, setIssuesError] = useState<string | null>(null);
  const [savingIds, setSavingIds] = useState<number[]>([]);
  const [issueError, setIssueError] = useState<string | null>(null);
  const [issueNotice, setIssueNotice] = useState<string | null>(null);

  const [phase, setPhase] = useState<AnalysisPhase>('idle');
  const [fileName, setFileName] = useState<string | null>(null);
  const [validRows, setValidRows] = useState<CustomerRow[]>([]);
  const [rejected, setRejected] = useState<RejectedRow[]>([]);
  const [isValidating, setIsValidating] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [findings, setFindings] = useState<Finding[]>([]);
  const [newIssues, setNewIssues] = useState<NewIssueFinding[]>([]);
  const [noIssue, setNoIssue] = useState<string[]>([]);
  const [failed, setFailed] = useState<FailedRow[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [isSummaryLoading, setIsSummaryLoading] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);

  const loadIssues = useCallback(async () => {
    setLoadingIssues(true);
    setIssuesError(null);
    try {
      const response = await fetch('/api/issues', { cache: 'no-store' });
      if (!response.ok) throw new Error('load failed');
      const data = (await response.json()) as { issues?: Issue[] };
      setIssues(Array.isArray(data.issues) ? data.issues : []);
    } catch {
      setIssuesError(MESSAGES.ISSUES_LOAD_FAILED);
    } finally {
      setLoadingIssues(false);
    }
  }, []);

  useEffect(() => {
    void loadIssues();
  }, [loadIssues]);

  const refreshSummary = useCallback(
    async (payload: SummaryPayload, rows: CustomerRow[]): Promise<void> => {
      setIsSummaryLoading(true);
      setSummaryError(null);
      try {
        const orderDates: Record<string, string> = {};
        for (const row of rows) orderDates[row.customer_id] = row.order_date;
        const response = await fetch('/api/summary', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            findings: payload.findings,
            newIssues: payload.newIssues,
            noIssue: payload.noIssue,
            failed: payload.failed,
            warnings: [],
            orderDates,
          }),
        });
        if (!response.ok) {
          setSummaryError(MESSAGES.SUMMARY_REFRESH_FAILED);
          return;
        }
        const data = (await response.json()) as Summary;
        setSummary(data);
      } catch {
        setSummaryError(MESSAGES.SUMMARY_REFRESH_FAILED);
      } finally {
        setIsSummaryLoading(false);
      }
    },
    [],
  );

  const handleFile = async (file: File) => {
    if (phase === 'analysing' || isValidating) return;

    // A new upload resets everything from the previous run.
    setUploadError(null);
    setFileName(null);
    setValidRows([]);
    setRejected([]);
    setFindings([]);
    setNewIssues([]);
    setNoIssue([]);
    setFailed([]);
    setSummary(null);
    setSummaryError(null);
    setElapsedMs(null);
    setProgress(null);
    setIssueError(null);
    setIssueNotice(null);
    setPhase('idle');
    setIsValidating(true);

    try {
      const parsed = await parseXlsxFile(file);
      const response = await fetch('/api/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rows: parsed.rows,
          columns: parsed.columns,
          rowNumbers: parsed.rowNumbers,
        }),
      });
      if (!response.ok) {
        setUploadError(await readApiError(response, MESSAGES.FILE_INVALID));
        return;
      }
      const data = (await response.json()) as ValidationResponse;
      const valid = Array.isArray(data.valid) ? data.valid : [];
      const rejectedRows = Array.isArray(data.rejected) ? data.rejected : [];
      setValidRows(valid);
      setRejected(rejectedRows);
      setFileName(file.name);
      setPhase('validated');
    } catch (error) {
      if (error instanceof SheetError) setUploadError(error.userMessage);
      else setUploadError(VALIDATE_NETWORK_ERROR);
    } finally {
      setIsValidating(false);
    }
  };

  const runBatches = async (mode: 'full' | 'retry') => {
    if (phase === 'analysing' || validRows.length === 0) return;

    let rowsToRun: CustomerRow[];
    let accFindings: Finding[];
    let accNewIssues: NewIssueFinding[];
    let accNoIssue: string[];
    let accFailed: FailedRow[];

    if (mode === 'full') {
      rowsToRun = validRows;
      accFindings = [];
      accNewIssues = [];
      accNoIssue = [];
      accFailed = [];
    } else {
      const failedIds = new Set(failed.map((row) => row.customer_id));
      rowsToRun = validRows.filter((row) => failedIds.has(row.customer_id));
      if (rowsToRun.length === 0) return;
      accFindings = [...findings];
      accNewIssues = [...newIssues];
      accNoIssue = [...noIssue];
      accFailed = [];
    }

    setPhase('analysing');
    setElapsedMs(null);
    setSummary(null);
    setSummaryError(null);
    setFindings(accFindings);
    setNewIssues(accNewIssues);
    setNoIssue(accNoIssue);
    setFailed(accFailed);

    const batches: CustomerRow[][] = [];
    for (let i = 0; i < rowsToRun.length; i += BATCH_SIZE) {
      batches.push(rowsToRun.slice(i, i + BATCH_SIZE));
    }

    const startedAt = performance.now();
    setProgress({ done: 0, total: batches.length, label: `Analysing batch 1 of ${batches.length}.` });

    for (let index = 0; index < batches.length; index += 1) {
      const batch = batches[index];
      setProgress({
        done: index,
        total: batches.length,
        label: `Analysing batch ${index + 1} of ${batches.length}.`,
      });

      const markRemainingFailed = (fromIndex: number, reason: string) => {
        for (let j = fromIndex; j < batches.length; j += 1) {
          for (const row of batches[j]) {
            accFailed = [...accFailed, { customer_id: row.customer_id, reason }];
          }
        }
      };

      let response: Response;
      try {
        response = await fetch('/api/analyze-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rows: batch, batchNumber: index + 1 }),
        });
      } catch {
        markRemainingFailed(index, NETWORK_BATCH_REASON);
        break;
      }

      if (!response.ok) {
        let reason: string = MESSAGES.SERVER_ERROR;
        try {
          const data = (await response.json()) as { error?: { code?: string; message?: string } };
          if (response.status === 429) reason = data?.error?.message || MESSAGES.CAP_REACHED;
          else if (typeof data?.error?.message === 'string' && data.error.message) reason = data.error.message;
        } catch {
          // keep the fixed fallback text
        }
        markRemainingFailed(index, reason);
        break;
      }

      let data: BatchResponse;
      try {
        data = (await response.json()) as BatchResponse;
      } catch {
        markRemainingFailed(index, NETWORK_BATCH_REASON);
        break;
      }

      accFindings = [...accFindings, ...(data.findings ?? [])];
      accNewIssues = [...accNewIssues, ...(data.newIssues ?? [])];
      accNoIssue = [...accNoIssue, ...(data.noIssue ?? [])];
      accFailed = [...accFailed, ...(data.failed ?? [])];

      setProgress({
        done: index + 1,
        total: batches.length,
        label: `Analysed batch ${index + 1} of ${batches.length}.`,
      });
    }

    setFindings(accFindings);
    setNewIssues(accNewIssues);
    setNoIssue(accNoIssue);
    setFailed(accFailed);
    setElapsedMs(performance.now() - startedAt);
    setProgress(null);
    setPhase(accFailed.length > 0 ? 'partial' : 'done');

    await refreshSummary(
      {
        findings: accFindings,
        newIssues: accNewIssues,
        noIssue: accNoIssue,
        failed: accFailed,
      },
      validRows,
    );
  };

  const handleChangePriority = async (id: number, priority: number): Promise<void> => {
    setIssueError(null);
    setIssueNotice(null);
    setSavingIds((previous) => [...previous, id]);
    try {
      const response = await fetch(`/api/issues/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ priority }),
      });
      if (!response.ok) {
        // Previous value stays because the local issue is unchanged.
        setIssueError(await readApiError(response, MESSAGES.SAVE_FAILED));
        return;
      }
      const data = (await response.json()) as { issue: Issue };
      setIssues((previous) => (previous ?? []).map((issue) => (issue.id === id ? data.issue : issue)));
      setIssueNotice('Saved.');
      if (phase === 'done' || phase === 'partial') {
        // Re-sort with current priorities only; no new model call.
        await refreshSummary({ findings, newIssues, noIssue, failed }, validRows);
      }
    } catch {
      setIssueError(MESSAGES.SAVE_FAILED);
    } finally {
      setSavingIds((previous) => previous.filter((savingId) => savingId !== id));
    }
  };

  const handleAddIssue = async (input: {
    name: string;
    description: string;
    priority: number;
  }): Promise<string | null> => {
    setIssueNotice(null);
    try {
      const response = await fetch('/api/issues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!response.ok) return await readApiError(response, MESSAGES.SAVE_FAILED);
      const data = (await response.json()) as { issue: Issue };
      setIssues((previous) => [...(previous ?? []), data.issue]);
      setIssueError(null);
      setIssueNotice('Saved.');
      if (phase === 'done' || phase === 'partial') setPhase('stale');
      return null;
    } catch {
      return MESSAGES.SAVE_FAILED;
    }
  };

  const handleSetActive = async (id: number, active: boolean): Promise<void> => {
    setIssueError(null);
    setIssueNotice(null);
    setSavingIds((previous) => [...previous, id]);
    try {
      const response = await fetch(`/api/issues/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active }),
      });
      if (!response.ok) {
        setIssueError(await readApiError(response, MESSAGES.SAVE_FAILED));
        return;
      }
      const data = (await response.json()) as { issue: Issue };
      setIssues((previous) => (previous ?? []).map((issue) => (issue.id === id ? data.issue : issue)));
      setIssueNotice(active ? 'Restored.' : 'Removed.');
      if (phase === 'done' || phase === 'partial') setPhase('stale');
    } catch {
      setIssueError(MESSAGES.SAVE_FAILED);
    } finally {
      setSavingIds((previous) => previous.filter((savingId) => savingId !== id));
    }
  };

  const retrySummary = () => {
    void refreshSummary({ findings, newIssues, noIssue, failed }, validRows);
  };

  const activeFailed = useMemo(() => failed, [failed]);

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="relative overflow-hidden bg-slate-900 text-white">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full border border-teal-400/20" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-6 -top-10 h-52 w-52 rounded-full border border-teal-400/15" />
        <div className="relative mx-auto flex max-w-6xl flex-col gap-5 px-4 py-8 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <RadarMark />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] text-teal-300">Prototype v1.0</p>
              <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Churn Radar</h1>
              <p className="mt-2 max-w-xl text-sm text-slate-300 sm:text-base">
                See who needs attention first, and why.
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-amber-300/30 bg-amber-300/10 px-4 py-3 text-sm text-amber-100 lg:max-w-xs">
            <p className="font-semibold text-amber-200">Simulated data only</p>
            <p className="mt-1 text-amber-100/90">
              Prototype output for demonstration. Not affiliated with any brand. No customer data is stored.
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <UploadCard
          disabled={phase === 'analysing'}
          isValidating={isValidating}
          fileName={fileName}
          validCount={validRows.length}
          rejected={rejected}
          error={uploadError}
          onFile={(file) => void handleFile(file)}
        />

        <IssuePriorityList
          issues={issues}
          loading={loadingIssues}
          loadError={issuesError}
          onRetryLoad={() => void loadIssues()}
          disabled={phase === 'analysing'}
          savingIds={savingIds}
          error={issueError}
          notice={issueNotice}
          onChangePriority={handleChangePriority}
          onAdd={handleAddIssue}
          onSetActive={handleSetActive}
        />

        <AnalysisPanel
          phase={phase}
          validCount={validRows.length}
          failed={activeFailed}
          progress={progress}
          elapsedMs={elapsedMs}
          onAnalyse={() => void runBatches('full')}
          onRetryFailed={() => void runBatches('retry')}
        />

        <SummaryView
          summary={summary}
          phase={phase}
          loading={isSummaryLoading}
          error={summaryError}
          onRetry={retrySummary}
          onAnalyseAgain={() => void runBatches('full')}
        />
      </main>

      <footer className="mx-auto max-w-6xl px-4 pb-8 text-xs text-slate-500 sm:px-6">
        <p>
          Churn Radar prototype v1.0 · All data is simulated. Not affiliated with any brand. Uploaded customer data is not stored; reloading clears the summary.
        </p>
      </footer>
    </div>
  );
}
