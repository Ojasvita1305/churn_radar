'use client';

import { useRef, useState, type DragEvent } from 'react';
import { MESSAGES } from '@/lib/constants';
import { triggerBlobDownload } from '@/lib/downloads';
import {
  SAMPLE_FILENAME,
  TEMPLATE_FILENAME,
  buildSampleRows,
  buildTemplateRows,
} from '@/lib/sample-data';
import type { RejectedRow } from '@/lib/types';
import { SectionHeader } from './SectionHeader';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const COLUMN_WIDTHS = [12, 14, 12, 18, 14, 15, 13, 8, 60, 15, 16];

interface UploadCardProps {
  disabled: boolean;
  isValidating: boolean;
  fileName: string | null;
  validCount: number;
  rejected: RejectedRow[];
  error: string | null;
  onFile: (file: File) => void;
}

export function UploadCard({
  disabled,
  isValidating,
  fileName,
  validCount,
  rejected,
  error,
  onFile,
}: UploadCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busyDownload, setBusyDownload] = useState<'template' | 'sample' | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const downloadSheet = async (kind: 'template' | 'sample') => {
    setDownloadError(null);
    setBusyDownload(kind);
    try {
      const XLSX = await import('xlsx');
      const { columns, rows } = kind === 'template' ? buildTemplateRows() : buildSampleRows();
      const sheet = XLSX.utils.aoa_to_sheet([columns, ...rows]);
      sheet['!cols'] = COLUMN_WIDTHS.map((wch) => ({ wch }));
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(
        workbook,
        sheet,
        kind === 'template' ? 'Customers' : 'Sample data',
      );
      const data = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
      triggerBlobDownload(
        new Blob([data], { type: XLSX_MIME }),
        kind === 'template' ? TEMPLATE_FILENAME : SAMPLE_FILENAME,
      );
    } catch {
      setDownloadError(MESSAGES.DOWNLOAD_FAILED);
    } finally {
      setBusyDownload(null);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (disabled) return;
    const file = event.dataTransfer.files?.[0];
    if (file) onFile(file);
  };

  const statusText =
    validCount === 0 && rejected.length > 0
      ? `0 rows ready. All ${rejected.length} ${rejected.length === 1 ? 'row was' : 'rows were'} rejected: see reasons.`
      : `${validCount} ${validCount === 1 ? 'row' : 'rows'} ready.${
          rejected.length > 0
            ? ` ${rejected.length} ${rejected.length === 1 ? 'row' : 'rows'} rejected: see reasons.`
            : ''
        }`;

  return (
    <section aria-labelledby="upload-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <SectionHeader step={1} title="Upload data sheet" titleId="upload-heading">
          Upload one <span className="font-medium text-slate-800">.xlsx</span> sheet with up to 100 rows. Checking happens on the server; nothing is stored.
        </SectionHeader>
        <div className="flex flex-wrap gap-2 sm:justify-end">
          <button
            type="button"
            onClick={() => void downloadSheet('template')}
            disabled={busyDownload !== null}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busyDownload === 'template' ? 'Preparing…' : 'Download template'}
          </button>
          <button
            type="button"
            onClick={() => void downloadSheet('sample')}
            disabled={busyDownload !== null}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busyDownload === 'sample' ? 'Preparing…' : 'Download sample data'}
          </button>
        </div>
      </div>

      <div
        onDragOver={(event) => {
          if (disabled) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`mt-1 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition ${
          dragging ? 'border-teal-500 bg-teal-50' : 'border-slate-300 bg-slate-50'
        }`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-8 w-8 text-teal-700" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
        </svg>
        <p className="mt-2 text-sm text-slate-600">
          Drag and drop your <span className="font-semibold text-slate-800">.xlsx</span> file here, or
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          aria-label="Choose an .xlsx data sheet"
          disabled={disabled}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) onFile(file);
          }}
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={disabled || isValidating}
          className="mt-3 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isValidating ? 'Checking file…' : 'Choose .xlsx file'}
        </button>
        <p className="mt-3 text-xs text-slate-500">
          Simulated data only. Do not upload real customer information. Max 100 rows, 5 MB.
        </p>
      </div>

      {downloadError ? (
        <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {downloadError}
        </p>
      ) : null}

      {isValidating ? (
        <p role="status" aria-live="polite" className="mt-4 flex items-center gap-2 text-sm text-slate-600">
          <span aria-hidden="true" className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-teal-700" />
          Checking rows…
        </p>
      ) : null}

      {error ? (
        <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm font-medium text-rose-800">
          {error}
        </p>
      ) : null}

      {!error && fileName && !isValidating ? (
        <div className="mt-4 space-y-3" role="status" aria-live="polite">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <span className="text-sm font-semibold text-slate-800">{fileName}</span>
            <span className={`text-sm ${rejected.length > 0 ? 'text-amber-800' : 'text-teal-800'}`}>
              {statusText}
            </span>
          </div>

          {rejected.length > 0 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3">
              <h3 className="text-sm font-semibold text-amber-900">
                Rejected rows ({rejected.length})
              </h3>
              <p className="mt-1 text-xs text-amber-800">
                These rows are skipped. Every other valid row still goes ahead.
              </p>
              <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto pr-1">
                {rejected.map((row) => (
                  <li key={row.rowNumber} className="rounded-md border border-amber-200 bg-white px-3 py-2 text-sm">
                    <span className="font-semibold text-slate-800">Row {row.rowNumber}</span>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-slate-700">
                      {row.reasons.map((reason, index) => (
                        <li key={index}>{reason}</li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
