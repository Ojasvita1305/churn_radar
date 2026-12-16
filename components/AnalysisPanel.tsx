'use client';

import { BATCH_SIZE, MESSAGES, ROW_FAILURE_REASONS } from '@/lib/constants';
import { formatElapsed } from '@/lib/format';
import type { AnalysisPhase, FailedRow } from '@/lib/types';
import { SectionHeader } from './SectionHeader';

const PRIMARY_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

const SECONDARY_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

interface AnalysisPanelProps {
  phase: AnalysisPhase;
  validCount: number;
  failed: FailedRow[];
  progress: { done: number; total: number; label: string } | null;
  elapsedMs: number | null;
  onAnalyse: () => void;
  onRetryFailed: () => void;
}

export function AnalysisPanel({
  phase,
  validCount,
  failed,
  progress,
  elapsedMs,
  onAnalyse,
  onRetryFailed,
}: AnalysisPanelProps) {
  const failedCount = failed.length;
  const totalBatches = Math.ceil(validCount / BATCH_SIZE);

  let partialMessage = `${failedCount} ${failedCount === 1 ? 'row was' : 'rows were'} not analysed. Retry the failed rows, or analyse again.`;
  if (failed.some((row) => row.reason === ROW_FAILURE_REASONS.AI_UNAVAILABLE)) {
    partialMessage = `${MESSAGES.AI_UNAVAILABLE} Retry the failed rows, or analyse again.`;
  } else if (failed.some((row) => /analysis limit is reached/i.test(row.reason))) {
    partialMessage = MESSAGES.CAP_REACHED;
  } else if (failed.length > 0 && failed.every((row) => row.reason === ROW_FAILURE_REASONS.AI_INVALID)) {
    partialMessage = 'Some rows were not analysed because the AI response was invalid. Retry the failed rows, or analyse again.';
  }

  return (
    <section aria-labelledby="analysis-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <SectionHeader step={3} title="Analyse" titleId="analysis-heading">
        Code rules check every valid row. Customer messages are classified by the AI model in batches of 20, one batch at a time.
        Analysis does not predict churn probability.
      </SectionHeader>

      {phase === 'idle' ? (
        <p className="text-sm text-slate-600">Upload a data sheet to enable analysis.</p>
      ) : null}

      {phase === 'validated' ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-600">
            {validCount > 0
              ? `${validCount} valid ${validCount === 1 ? 'row' : 'rows'} will run in ${totalBatches} ${totalBatches === 1 ? 'batch' : 'batches'}. Priorities are taken from the list above at the moment you click Analyse.`
              : 'No valid rows to analyse. Fix the rejected rows and upload again.'}
          </p>
          <button type="button" onClick={onAnalyse} disabled={validCount === 0} className={`${PRIMARY_BUTTON} shrink-0`}>
            {validCount > 0 ? `Analyse ${validCount} ${validCount === 1 ? 'row' : 'rows'}` : 'Analyse'}
          </button>
        </div>
      ) : null}

      {phase === 'analysing' ? (
        <div aria-busy="true" className="rounded-xl border border-teal-200 bg-teal-50/60 p-4">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-teal-200 border-t-teal-700" />
            <p role="status" aria-live="polite" className="text-sm font-semibold text-teal-900">
              {progress ? progress.label : 'Starting analysis…'}
            </p>
          </div>
          <div
            role="progressbar"
            aria-label="Analysis progress"
            aria-valuemin={0}
            aria-valuemax={progress?.total ?? totalBatches}
            aria-valuenow={progress?.done ?? 0}
            className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-teal-100"
          >
            <div
              className="h-full rounded-full bg-teal-600 transition-all duration-500"
              style={{ width: `${progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-teal-800">
            Batches run in order. On the free tier a 100-row run can take about 3 minutes; your actual time is reported when it finishes.
          </p>
        </div>
      ) : null}

      {phase === 'done' ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-teal-900">Analysis complete. All {validCount} valid {validCount === 1 ? 'row was' : 'rows were'} analysed.</p>
            {elapsedMs !== null ? <p className="mt-1 text-xs text-slate-600">Finished in {formatElapsed(elapsedMs)}.</p> : null}
          </div>
          <button type="button" onClick={onAnalyse} className={`${SECONDARY_BUTTON} shrink-0`}>
            Analyse again
          </button>
        </div>
      ) : null}

      {phase === 'partial' ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <p>{partialMessage}</p>
            {elapsedMs !== null ? <p className="mt-1 text-xs text-amber-800">Run time: {formatElapsed(elapsedMs)}.</p> : null}
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <button type="button" onClick={onRetryFailed} className={PRIMARY_BUTTON}>
              Retry failed rows ({failedCount})
            </button>
            <button type="button" onClick={onAnalyse} className={SECONDARY_BUTTON}>
              Analyse again
            </button>
          </div>
        </div>
      ) : null}

      {phase === 'stale' ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            The priority list changed after this analysis. The summary is marked out of date until you analyse again.
          </div>
          <button type="button" onClick={onAnalyse} className={`${PRIMARY_BUTTON} shrink-0`}>
            Analyse again
          </button>
        </div>
      ) : null}
    </section>
  );
}
