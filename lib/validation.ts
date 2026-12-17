import {
  COMPLAINT_STATUSES,
  MAX_MESSAGE_LENGTH,
  MESSAGES,
  MAX_ROWS,
  PAYMENT_STATUSES,
  PRODUCTS,
  REFILL_STATUSES,
  REQUIRED_COLUMNS,
} from './constants';
import type { CustomerRow, RejectedRow } from './types';

export type ValidationResult =
  | { ok: true; valid: CustomerRow[]; rejected: RejectedRow[] }
  | { ok: false; code: 'FILE_INVALID' | 'COLUMNS_MISSING'; message: string };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isValidDateString(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function text(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value).trim();
  return '';
}

function isBlank(value: unknown): boolean {
  return value === null || value === undefined || (typeof value === 'string' && value.trim() === '');
}

/** Returns null when the value is blank, NaN when it is not a whole number. */
function wholeNumber(value: unknown): number | null {
  if (isBlank(value)) return null;
  if (typeof value === 'number') return Number.isInteger(value) ? value : Number.NaN;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!/^-?\d+$/.test(trimmed)) return Number.NaN;
    return Number(trimmed);
  }
  return Number.NaN;
}

const PRODUCT_ALIASES: Record<string, string> = {
  cream: 'Face cream',
  lotion: 'Body lotion',
};

/** Lowercase and ignore spaces, hyphens and other separators so "facewash", "face wash" and "Face-wash" match. */
function productKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

const PRODUCT_BY_KEY = new Map<string, string>([
  ...PRODUCTS.map((product) => [productKey(product), product] as const),
  ...Object.entries(PRODUCT_ALIASES).map(([alias, product]) => [productKey(alias), product] as const),
]);

interface RowCheck {
  rowNumber: number;
  customerId: string;
  reasons: string[];
  normalized?: CustomerRow;
}

function checkRow(raw: unknown, rowNumber: number): RowCheck {
  if (!isPlainObject(raw)) {
    return { rowNumber, customerId: '', reasons: ['Row is not a valid record.'], };
  }

  const reasons: string[] = [];
  const customerId = text(raw.customer_id);
  if (!customerId) reasons.push('customer_id is required.');
  else if (customerId.length > 100) reasons.push('customer_id must be at most 100 characters.');

  const productRaw = text(raw.product);
  let product = '';
  if (!productRaw) {
    reasons.push('product is required.');
  } else {
    const canonical = PRODUCT_BY_KEY.get(productKey(productRaw));
    if (!canonical) {
      reasons.push(`product must be one of: ${PRODUCTS.join(', ')}.`);
    } else {
      product = canonical;
    }
  }

  const orderDate = text(raw.order_date);
  if (!orderDate) reasons.push('order_date is required.');
  else if (!isValidDateString(orderDate)) reasons.push('order_date must be a valid YYYY-MM-DD date.');

  const expectedDeliveryDate = text(raw.expected_delivery_date);
  if (expectedDeliveryDate && !isValidDateString(expectedDeliveryDate)) {
    reasons.push('expected_delivery_date must be a valid YYYY-MM-DD date.');
  }

  const deliveryDate = text(raw.delivery_date);
  if (!deliveryDate) reasons.push('delivery_date is required.');
  else if (!isValidDateString(deliveryDate)) {
    reasons.push('delivery_date must be a valid YYYY-MM-DD date.');
  }

  const paymentStatus = text(raw.payment_status).toLowerCase();
  if (!paymentStatus) reasons.push('payment_status is required.');
  else if (!(PAYMENT_STATUSES as readonly string[]).includes(paymentStatus)) {
    reasons.push(`payment_status must be one of: ${PAYMENT_STATUSES.join(', ')}.`);
  }

  let refillStatus: string | undefined;
  if (!isBlank(raw.refill_status)) {
    const value = text(raw.refill_status).toLowerCase();
    if ((REFILL_STATUSES as readonly string[]).includes(value)) refillStatus = value;
    else reasons.push(`refill_status must be one of: ${REFILL_STATUSES.join(', ')}.`);
  }

  let rating: number | undefined;
  if (!isBlank(raw.rating)) {
    const value = wholeNumber(raw.rating);
    if (value === null || Number.isNaN(value) || value < 1 || value > 5) {
      reasons.push('rating must be a whole number from 1 to 5.');
    } else {
      rating = value;
    }
  }

  let lastMessage: string | undefined;
  if (!isBlank(raw.last_message)) {
    const value = typeof raw.last_message === 'string' ? raw.last_message.trim() : text(raw.last_message);
    if (value.length > MAX_MESSAGE_LENGTH) {
      reasons.push(`last_message must be at most ${MAX_MESSAGE_LENGTH} characters.`);
    } else if (value) {
      lastMessage = value;
    }
  }

  let complaintCount: number | undefined;
  if (!isBlank(raw.complaint_count)) {
    const value = wholeNumber(raw.complaint_count);
    if (value === null || Number.isNaN(value) || value < 0) {
      reasons.push('complaint_count must be a whole number of 0 or more.');
    } else {
      complaintCount = value;
    }
  }

  let complaintStatus: string | undefined;
  if (!isBlank(raw.complaint_status)) {
    const value = text(raw.complaint_status).toLowerCase();
    if ((COMPLAINT_STATUSES as readonly string[]).includes(value)) complaintStatus = value;
    else reasons.push(`complaint_status must be one of: ${COMPLAINT_STATUSES.join(', ')}.`);
  }

  if (reasons.length > 0) return { rowNumber, customerId, reasons };

  const normalized: CustomerRow = {
    customer_id: customerId,
    product,
    order_date: orderDate,
    delivery_date: deliveryDate,
    payment_status: paymentStatus as CustomerRow['payment_status'],
  };
  if (expectedDeliveryDate) normalized.expected_delivery_date = expectedDeliveryDate;
  if (refillStatus) normalized.refill_status = refillStatus as CustomerRow['refill_status'];
  if (rating !== undefined) normalized.rating = rating;
  if (lastMessage) normalized.last_message = lastMessage;
  if (complaintCount !== undefined) normalized.complaint_count = complaintCount;
  if (complaintStatus) normalized.complaint_status = complaintStatus as CustomerRow['complaint_status'];

  return { rowNumber, customerId, reasons: [], normalized };
}

/**
 * Validates every row independently. A bad row never stops the other rows;
 * duplicates are checked among rows that are otherwise valid so a broken row
 * cannot claim a customer_id.
 */
export function validateRows(input: {
  rows: unknown;
  columns?: unknown;
  rowNumbers?: unknown;
}): ValidationResult {
  const { rows } = input;
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: false, code: 'FILE_INVALID', message: MESSAGES.FILE_INVALID };
  }

  let columns: string[];
  if (Array.isArray(input.columns)) {
    columns = input.columns.map((c) => text(c).replace(/^\uFEFF/, '')).filter(Boolean);
  } else {
    const keys = new Set<string>();
    for (const row of rows) {
      if (isPlainObject(row)) for (const key of Object.keys(row)) keys.add(key);
    }
    columns = [...keys];
  }

  const missing = REQUIRED_COLUMNS.filter((col) => !columns.includes(col));
  if (missing.length > 0) {
    return {
      ok: false,
      code: 'COLUMNS_MISSING',
      message: `${MESSAGES.COLUMNS_MISSING_PREFIX}${missing.join(', ')}.`,
    };
  }

  const rowNumbers = Array.isArray(input.rowNumbers) ? input.rowNumbers : [];
  const dataRows: { raw: unknown; rowNumber: number }[] = [];
  rows.forEach((raw, index) => {
    if (isPlainObject(raw) && Object.values(raw).every(isBlank)) return; // blank line
    const given = rowNumbers[index];
    const rowNumber =
      typeof given === 'number' && Number.isInteger(given) && given > 0 ? given : index + 2;
    dataRows.push({ raw, rowNumber });
  });

  if (dataRows.length === 0) {
    return { ok: false, code: 'FILE_INVALID', message: MESSAGES.FILE_INVALID };
  }
  if (dataRows.length > MAX_ROWS) {
    return { ok: false, code: 'FILE_INVALID', message: MESSAGES.FILE_TOO_MANY_ROWS };
  }

  const checks = dataRows.map(({ raw, rowNumber }) => checkRow(raw, rowNumber));

  const firstValidRow = new Map<string, number>();
  const rejected: RejectedRow[] = [];
  const valid: CustomerRow[] = [];

  for (const check of checks) {
    if (check.reasons.length === 0 && check.normalized) {
      const id = check.normalized.customer_id;
      const first = firstValidRow.get(id);
      if (first !== undefined) {
        rejected.push({
          rowNumber: check.rowNumber,
          reasons: [`customer_id ${id} is duplicated (first seen in row ${first}).`],
        });
        continue;
      }
      firstValidRow.set(id, check.rowNumber);
      valid.push(check.normalized);
    } else {
      rejected.push({ rowNumber: check.rowNumber, reasons: check.reasons });
    }
  }

  rejected.sort((a, b) => a.rowNumber - b.rowNumber);
  return { ok: true, valid, rejected };
}
