import { MAX_ROWS, MESSAGES } from './constants';

export interface ParsedSheet {
  columns: string[];
  rows: Record<string, unknown>[];
  rowNumbers: number[];
}

export class SheetError extends Error {
  userMessage: string;

  constructor(userMessage: string) {
    super(userMessage);
    this.name = 'SheetError';
    this.userMessage = userMessage;
  }
}

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/** Converts a date cell into YYYY-MM-DD text in local time. */
export function formatDateCell(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function cellValue(value: unknown): unknown {
  if (value instanceof Date) return formatDateCell(value);
  if (typeof value === 'number' || typeof value === 'string') return value;
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return '';
}

function headerText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return formatDateCell(value);
  return String(value).replace(/^\uFEFF/, '').trim();
}

function isBlankCell(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

/**
 * Reads the first worksheet of an .xlsx file in the browser with SheetJS.
 * Rows are sent to /api/validate for the real checks; this only converts the
 * sheet into JSON-safe objects and keeps original Excel row numbers.
 */
export async function parseXlsxFile(file: File): Promise<ParsedSheet> {
  if (!/\.xlsx$/i.test(file.name)) throw new SheetError(MESSAGES.FILE_INVALID);
  if (file.size > 5 * 1024 * 1024) {
    throw new SheetError('Sorry, this file is too large. Upload a sheet with at most 100 data rows.');
  }

  const XLSX = await import('xlsx');
  let workbook: { SheetNames?: string[]; Sheets?: Record<string, unknown> };
  try {
    const buffer = await file.arrayBuffer();
    workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  } catch {
    throw new SheetError(MESSAGES.FILE_INVALID);
  }

  const sheetName = workbook.SheetNames?.[0];
  if (!sheetName || !workbook.Sheets) throw new SheetError(MESSAGES.FILE_INVALID);
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) throw new SheetError(MESSAGES.FILE_INVALID);

  let matrix: unknown[][];
  try {
    matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: true,
      defval: '',
      blankrows: true,
    });
  } catch {
    throw new SheetError(MESSAGES.FILE_INVALID);
  }
  if (!Array.isArray(matrix) || matrix.length === 0) throw new SheetError(MESSAGES.FILE_INVALID);

  const headers = (matrix[0] ?? []).map(headerText);
  const columns = Array.from(new Set(headers.filter((header) => header !== '')));
  if (columns.length === 0) throw new SheetError(MESSAGES.FILE_INVALID);

  const rows: Record<string, unknown>[] = [];
  const rowNumbers: number[] = [];
  for (let r = 1; r < matrix.length; r += 1) {
    const raw = matrix[r] ?? [];
    if (!Array.isArray(raw) || raw.every(isBlankCell)) continue;
    const object: Record<string, unknown> = {};
    headers.forEach((header, index) => {
      if (header && !(header in object)) object[header] = cellValue(raw[index]);
    });
    rows.push(object);
    rowNumbers.push(r + 1); // Excel row number: header is row 1
  }

  if (rows.length === 0) throw new SheetError(MESSAGES.FILE_INVALID);
  if (rows.length > MAX_ROWS) throw new SheetError(MESSAGES.FILE_TOO_MANY_ROWS);

  return { columns, rows, rowNumbers };
}
