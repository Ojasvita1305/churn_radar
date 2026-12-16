'use client';

import { useState } from 'react';
import { MESSAGES } from '@/lib/constants';
import { downloadSummary, type DownloadFormat } from '@/lib/downloads';
import type { AnalysisPhase, Summary } from '@/lib/types';
import { PriorityBadge } from './PriorityBadge';
import { SectionHeader } from './SectionHeader';

const DOWNLOAD_BUTTON =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

const DOWNLOAD_FORMATS: { format: DownloadFormat; label: string }[] = [
  { format: 'docx', label: 'Word (.docx)' },
  { format: 'xlsx', label: 'Excel (.xlsx)' },
  { format: 'pdf', label: 'PDF (.pdf)' },
];

interface SummaryViewProps {
  summary: Summary | null;
  phase: AnalysisPhase;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onAnalyseAgain: () => void;
}

export function SummaryView({
  summary,
  phase,
  loading,
  error,
  onRetry,
  onAnalyseAgain,
}: SummaryViewProps) {
  const [busyFormat, setBusyFormat] = useState<DownloadFormat | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  if (!summary && !loading && !error) return null;

  const stale = phase === 'stale';

  const handleDownload = async (format: DownloadFormat) => {
    if (!summary || stale) return;
    setDownloadError(null);
    setBusyFormat(format);
    try {
      await downloadSummary(format, summary);
    } catch {
      setDownloadError(MESSAGES.DOWNLOAD_FAILED);
    } finally {
      setBusyFormat(null);
    }
  };

  return (
    <section
      aria-labelledby="summary-heading"
      aria-busy={loading}
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <SectionHeader step={4} title="Summary" titleId="summary-heading">
          {summary ? (
            <>
              Sorted by priority number, then number of issues, then oldest order date.{' '}
              <span className="font-medium text-slate-800">As of {summary.asOf}.</span>
            </>
          ) : (
            'Building the summary from the stored findings and current priorities.'
          )}
        </SectionHeader>
        {loading && summary ? (
          <span role="status" aria-live="polite" className="flex items-center gap-2 text-xs font-medium text-slate-600">
            <span aria-hidden="true" className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-300 border-t-teal-700" />
            Updating summary…
          </span>
        ) : null}
      </div>

      {stale ? (
        <div role="status" className="mb-4 flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-amber-900">Out of date</p>
            <p className="mt-0.5 text-sm text-amber-900">
              The priority list changed after this analysis. Analyse again to apply the change. Downloads are disabled until then.
            </p>
          </div>
          <button
            type="button"
            onClick={onAnalyseAgain}
            className="shrink-0 self-start rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 sm:self-center"
          >
            Analyse again
          </button>
        </div>
      ) : null}

      {error ? (
        <div role="alert" className="mb-4 flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 sm:flex-row sm:items-center sm:justify-between">
          <p>{error}</p>
          <button
            type="button"
            onClick={onRetry}
            disabled={loading}
            className="shrink-0 self-start rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-sm font-semibold text-rose-800 hover:bg-rose-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2 disabled:opacity-50 sm:self-center"
          >
            {loading ? 'Trying again…' : 'Try again'}
          </button>
        </div>
      ) : null}

      {!summary && loading ? (
        <div role="status" aria-live="polite" className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
          <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-teal-700" />
          Building summary…
        </div>
      ) : null}

      {summary ? (
        <div className="space-y-8">
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Rows analysed</dt>
              <dd className="mt-1 text-3xl font-bold tabular-nums text-slate-900">{summary.totals.rows}</dd>
              <p className="mt-1 text-xs text-slate-500">including rows not analysed</p>
            </div>
            <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-teal-800">Customers affected</dt>
              <dd className="mt-1 text-3xl font-bold tabular-nums text-teal-900">{summary.totals.customersAffected}</dd>
              <p className="mt-1 text-xs text-teal-800">customers with at least one listed issue</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">No issue</dt>
              <dd className="mt-1 text-3xl font-bold tabular-nums text-slate-900">{summary.totals.noIssue}</dd>
              <p className="mt-1 text-xs text-slate-500">no listed issue found</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Not analysed</dt>
              <dd className="mt-1 text-3xl font-bold tabular-nums text-slate-900">{summary.totals.notAnalysed}</dd>
              <p className="mt-1 text-xs text-slate-500">failed rows, shown below</p>
            </div>
          </dl>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-800">Download summary</h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Built in your browser from this summary. Same figures as the screen, a simulated-data notice and no customer messages.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {DOWNLOAD_FORMATS.map(({ format, label }) => (
                  <button
                    key={format}
                    type="button"
                    onClick={() => void handleDownload(format)}
                    disabled={stale || loading || busyFormat !== null}
                    className={DOWNLOAD_BUTTON}
                    title={stale ? 'Analyse again to refresh the summary before downloading.' : undefined}
                  >
                    {busyFormat === format ? 'Preparing…' : label}
                  </button>
                ))}
              </div>
            </div>
            {downloadError ? (
              <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                {downloadError}
              </p>
            ) : null}
          </div>

          <div>
            <h3 className="text-base font-semibold text-slate-900">Customers by priority</h3>
            <p className="mt-0.5 text-sm text-slate-600">
              Each affected customer is counted once, at the lowest priority number among their issues.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {summary.byPriority.map((row) => (
                <div
                  key={row.priority}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5"
                >
                  <PriorityBadge priority={row.priority} />
                  <span>
                    <span className="text-xl font-bold tabular-nums text-slate-900">{row.customers}</span>
                    <span className="ml-1 text-xs text-slate-500">customers</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-base font-semibold text-slate-900">Count by issue</h3>
            <p className="mt-0.5 text-sm text-slate-600">Number of affected customers with each listed issue.</p>
            {summary.byIssue.length === 0 ? (
              <p className="mt-3 text-sm text-slate-600">No issues in the priority list.</p>
            ) : (
              <>
                <div className="mt-3 hidden md:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <caption className="sr-only">Affected customers per listed issue, ordered by priority.</caption>
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <th scope="col" className="py-2 pr-3">Issue</th>
                        <th scope="col" className="w-24 py-2 pr-3">Priority</th>
                        <th scope="col" className="w-28 py-2 text-right">Customers</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {summary.byIssue.map((row) => (
                        <tr key={row.issueId}>
                          <td className="py-2.5 pr-3 text-slate-800">{row.name}</td>
                          <td className="py-2.5 pr-3"><PriorityBadge priority={row.priority} /></td>
                          <td className={`py-2.5 text-right font-semibold tabular-nums ${row.customers === 0 ? 'text-slate-400' : 'text-slate-900'}`}>
                            {row.customers}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ul className="mt-3 space-y-2 md:hidden">
                  {summary.byIssue.map((row) => (
                    <li key={row.issueId} className="rounded-xl border border-slate-200 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-medium text-slate-800">{row.name}</span>
                        <PriorityBadge priority={row.priority} />
                      </div>
                      <p className="mt-1.5 text-xs text-slate-600">
                        <span className="font-semibold text-slate-800">{row.customers}</span> {row.customers === 1 ? 'customer' : 'customers'}
                      </p>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div>
            <h3 className="text-base font-semibold text-slate-900">Customers to contact, in order</h3>
            <p className="mt-0.5 text-sm text-slate-600">
              Priority first, then customers with more issues, then the oldest order date.
            </p>
            {summary.customers.length === 0 ? (
              <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                No affected customers.
              </p>
            ) : (
              <ol className="mt-3 space-y-3">
                {summary.customers.map((customer, index) => (
                  <li key={customer.customer_id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-xs font-semibold text-slate-400">#{index + 1}</span>
                      <span className="font-mono text-sm font-bold text-slate-900">{customer.customer_id}</span>
                      <PriorityBadge priority={customer.priority} />
                      <span className="text-xs text-slate-600">
                        {customer.issueCount} {customer.issueCount === 1 ? 'issue' : 'issues'}
                      </span>
                      {customer.order_date ? (
                        <span className="ml-auto text-xs text-slate-500">Order date {customer.order_date}</span>
                      ) : null}
                    </div>
                    <ul className="mt-3 space-y-2">
                      {customer.issues.map((issue) => (
                        <li key={issue.issueId} className="rounded-lg bg-slate-50 p-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <PriorityBadge priority={issue.priority} />
                            <span className="text-sm font-semibold text-slate-900">{issue.name}</span>
                            <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
                              {issue.source === 'ai' ? 'AI' : 'Code'}
                            </span>
                          </div>
                          <p className="mt-1.5 text-sm text-slate-700">{issue.reason}</p>
                          <p className="mt-1 text-sm text-slate-600">
                            <span className="font-semibold text-slate-800">Suggested action:</span> {issue.action}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div>
            <h3 className="text-base font-semibold text-slate-900">New issues</h3>
            <p className="mt-0.5 text-sm text-slate-600">
              Problems that matched no listed issue. They are unnumbered and health risks are listed first.
            </p>
            {summary.newIssues.length === 0 ? (
              <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                No new issues found.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {summary.newIssues.map((newIssue, index) => (
                  <li key={`${newIssue.customer_id}-${index}`} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {newIssue.health_risk ? (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-bold text-rose-800 ring-1 ring-inset ring-rose-300">
                          Health risk
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 ring-1 ring-inset ring-slate-200">
                          New issue
                        </span>
                      )}
                      <span className="font-mono text-sm font-semibold text-slate-900">{newIssue.customer_id}</span>
                      <span className="text-sm font-semibold text-slate-900">{newIssue.name}</span>
                    </div>
                    <p className="mt-1.5 text-sm text-slate-700">{newIssue.reason}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="text-base font-semibold text-slate-900">Not analysed</h3>
            {summary.failed.length === 0 ? (
              <p className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
                No failed rows.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {summary.failed.map((row) => (
                  <li
                    key={row.customer_id}
                    className="flex flex-col gap-1 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-sm sm:flex-row sm:items-baseline sm:gap-3"
                  >
                    <span className="font-mono font-semibold text-slate-900">{row.customer_id}</span>
                    <span className="text-amber-900">{row.reason}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
