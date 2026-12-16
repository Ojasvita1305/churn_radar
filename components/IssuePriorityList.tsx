'use client';

import { useState, type FormEvent } from 'react';
import { MAX_ISSUE_DESCRIPTION_LENGTH, MAX_ISSUE_NAME_LENGTH } from '@/lib/constants';
import type { Issue } from '@/lib/types';
import { PriorityBadge } from './PriorityBadge';
import { SectionHeader } from './SectionHeader';

const SELECT_CLASS =
  'min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-semibold text-slate-800 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:cursor-not-allowed disabled:opacity-60 md:w-44 md:flex-none';

const PRIORITY_OPTIONS = [
  { value: 1, label: '1 — most severe' },
  { value: 2, label: '2' },
  { value: 3, label: '3' },
  { value: 4, label: '4' },
  { value: 5, label: '5 — least important' },
];

function FoundBy({ detectedBy }: { detectedBy: Issue['detected_by'] }) {
  return detectedBy === 'ai' ? (
    <span
      className="inline-flex items-center rounded-full bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-800 ring-1 ring-inset ring-violet-200"
      title="Detected by the AI model from the message"
    >
      AI
    </span>
  ) : (
    <span
      className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 ring-1 ring-inset ring-slate-300"
      title="Detected by deterministic code rules"
    >
      Code
    </span>
  );
}

function PrioritySelect({
  issue,
  disabled,
  onChange,
}: {
  issue: Issue;
  disabled: boolean;
  onChange: (priority: number) => void;
}) {
  return (
    <select
      aria-label={`Priority for ${issue.name}`}
      className={SELECT_CLASS}
      value={issue.priority}
      disabled={disabled}
      onChange={(event) => onChange(Number(event.target.value))}
    >
      {PRIORITY_OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

interface IssuePriorityListProps {
  issues: Issue[] | null;
  loading: boolean;
  loadError: string | null;
  onRetryLoad: () => void;
  disabled: boolean;
  savingIds: number[];
  error: string | null;
  notice: string | null;
  onChangePriority: (id: number, priority: number) => Promise<void>;
  onAdd: (input: { name: string; description: string; priority: number }) => Promise<string | null>;
  onSetActive: (id: number, active: boolean) => Promise<void>;
}

export function IssuePriorityList({
  issues,
  loading,
  loadError,
  onRetryLoad,
  disabled,
  savingIds,
  error,
  notice,
  onChangePriority,
  onAdd,
  onSetActive,
}: IssuePriorityListProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState(3);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const active = (issues ?? []).filter((issue) => issue.active);
  const removed = (issues ?? []).filter((issue) => !issue.active);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled || submitting) return;
    const trimmedName = name.trim();
    const trimmedDescription = description.trim();
    if (!trimmedName || !trimmedDescription) {
      setFormError('Enter a name and a short description for the new issue.');
      return;
    }
    setSubmitting(true);
    setFormError(null);
    const errorMessage = await onAdd({
      name: trimmedName,
      description: trimmedDescription,
      priority,
    });
    setSubmitting(false);
    if (errorMessage) {
      setFormError(errorMessage);
      return;
    }
    setName('');
    setDescription('');
    setPriority(3);
  };

  return (
    <section aria-labelledby="priority-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <SectionHeader step={2} title="Priority list" titleId="priority-heading">
          <span className="font-medium text-slate-800">1 is most severe, 5 is least important.</span>{' '}
          Every change is saved straight away. The model never sets or changes these numbers.
        </SectionHeader>
        <span aria-live="polite" className="min-h-5 text-sm font-medium text-teal-700">
          {notice ?? ''}
        </span>
      </div>

      {error ? (
        <p role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-800">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div role="status" aria-live="polite" className="space-y-2">
          <span className="sr-only">Loading priority list…</span>
          {[0, 1, 2].map((row) => (
            <div key={row} className="h-12 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : loadError && !issues ? (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <p>{loadError}</p>
          <button
            type="button"
            onClick={onRetryLoad}
            className="mt-2 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-sm font-semibold text-rose-800 hover:bg-rose-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
          >
            Try again
          </button>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block">
            <table className="w-full table-fixed border-collapse text-left text-sm">
              <caption className="sr-only">
                Active issues ordered by priority. Change a priority, remove an issue, or add a new one below.
              </caption>
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th scope="col" className="w-48 py-2 pr-3">Priority</th>
                  <th scope="col" className="py-2 pr-3">Issue</th>
                  <th scope="col" className="w-24 py-2 pr-3">Found by</th>
                  <th scope="col" className="w-24 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {active.map((issue) => {
                  const saving = savingIds.includes(issue.id);
                  return (
                    <tr key={issue.id} className={saving ? 'opacity-60' : undefined}>
                      <td className="py-3 pr-3 align-top">
                        <PrioritySelect
                          issue={issue}
                          disabled={disabled || saving}
                          onChange={(value) => void onChangePriority(issue.id, value)}
                        />
                      </td>
                      <td className="py-3 pr-3 align-top">
                        <p className="font-medium text-slate-900">{issue.name}</p>
                        <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{issue.description}</p>
                      </td>
                      <td className="py-3 pr-3 align-top">
                        <FoundBy detectedBy={issue.detected_by} />
                      </td>
                      <td className="py-3 text-right align-top">
                        <button
                          type="button"
                          disabled={disabled || saving}
                          onClick={() => void onSetActive(issue.id, false)}
                          className="rounded-md px-2 py-1 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {saving ? 'Saving…' : 'Remove'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <ul className="space-y-3 md:hidden">
            {active.map((issue) => {
              const saving = savingIds.includes(issue.id);
              return (
                <li key={issue.id} className={`rounded-xl border border-slate-200 p-3 ${saving ? 'opacity-60' : ''}`}>
                  <div className="flex items-center justify-between gap-2">
                    <PrioritySelect
                      issue={issue}
                      disabled={disabled || saving}
                      onChange={(value) => void onChangePriority(issue.id, value)}
                    />
                    <FoundBy detectedBy={issue.detected_by} />
                  </div>
                  <p className="mt-2 text-sm font-medium text-slate-900">{issue.name}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{issue.description}</p>
                  <div className="mt-2 flex justify-end">
                    <button
                      type="button"
                      disabled={disabled || saving}
                      onClick={() => void onSetActive(issue.id, false)}
                      className="rounded-md px-2 py-1 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {saving ? 'Saving…' : 'Remove'}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          {removed.length > 0 ? (
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-sm font-semibold text-slate-800">Removed issues ({removed.length})</h3>
              <p className="mt-1 text-xs text-slate-600">
                Removed issues are not detected during analysis. Restore one to bring it back.
              </p>
              <ul className="mt-3 space-y-2">
                {removed.map((issue) => {
                  const saving = savingIds.includes(issue.id);
                  return (
                    <li
                      key={issue.id}
                      className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <PriorityBadge priority={issue.priority} />
                          <span className="text-sm font-medium text-slate-800">{issue.name}</span>
                          <FoundBy detectedBy={issue.detected_by} />
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">{issue.description}</p>
                      </div>
                      <button
                        type="button"
                        disabled={disabled || saving}
                        onClick={() => void onSetActive(issue.id, true)}
                        className="shrink-0 self-start rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:self-center"
                      >
                        {saving ? 'Saving…' : 'Restore'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          <form
            onSubmit={submit}
            noValidate
            className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4"
            aria-labelledby="add-issue-heading"
          >
            <h3 id="add-issue-heading" className="text-sm font-semibold text-slate-800">
              Add an issue
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              New issues are detected by AI from their name and description. Duplicate names are rejected.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="new-issue-name" className="block text-xs font-semibold text-slate-700">
                  Name
                </label>
                <input
                  id="new-issue-name"
                  type="text"
                  value={name}
                  maxLength={MAX_ISSUE_NAME_LENGTH}
                  disabled={disabled || submitting}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Billing charged twice"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-60"
                />
              </div>
              <div>
                <label htmlFor="new-issue-priority" className="block text-xs font-semibold text-slate-700">
                  Priority
                </label>
                <select
                  id="new-issue-priority"
                  value={priority}
                  disabled={disabled || submitting}
                  onChange={(event) => setPriority(Number(event.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 shadow-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-60"
                >
                  {PRIORITY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="new-issue-description" className="block text-xs font-semibold text-slate-700">
                  Short description
                </label>
                <textarea
                  id="new-issue-description"
                  value={description}
                  rows={2}
                  maxLength={MAX_ISSUE_DESCRIPTION_LENGTH}
                  disabled={disabled || submitting}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="What should the model look for in customer messages?"
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-60"
                />
                <p className="mt-1 text-right text-[11px] text-slate-500">
                  {description.length}/{MAX_ISSUE_DESCRIPTION_LENGTH}
                </p>
              </div>
            </div>
            {formError ? (
              <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                {formError}
              </p>
            ) : null}
            <div className="mt-3 flex justify-end">
              <button
                type="submit"
                disabled={disabled || submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? 'Adding…' : 'Add issue'}
              </button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}
