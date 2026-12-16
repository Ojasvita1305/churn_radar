export const MAX_ROWS = 100;
export const BATCH_SIZE = 20;
export const DAILY_BATCH_CAP = 100;
export const MAX_BODY_BYTES = 1024 * 1024;
export const MAX_MESSAGE_LENGTH = 500;
export const MAX_REASON_LENGTH = 200;
export const MAX_ISSUE_NAME_LENGTH = 80;
export const MAX_ISSUE_DESCRIPTION_LENGTH = 300;

export const PRIORITIES = [1, 2, 3, 4, 5] as const;

export const PRODUCT_USAGE_DAYS: Record<string, number> = {
  'Face wash': 45,
  'Face cream': 45,
  Sunscreen: 45,
  Shampoo: 45,
  Soap: 45,
  'Body wash': 30,
  'Body lotion': 30,
  Serum: 60,
};

export const PRODUCTS = Object.keys(PRODUCT_USAGE_DAYS);

export const PAYMENT_STATUSES = ['paid', 'cod', 'refund_pending'] as const;
export const REFILL_STATUSES = ['reordered', 'skipped', 'paused', 'none'] as const;
export const COMPLAINT_STATUSES = ['open', 'resolved'] as const;

export const REQUIRED_COLUMNS = [
  'customer_id',
  'product',
  'order_date',
  'delivery_date',
  'payment_status',
] as const;

export const DATA_COLUMNS = [
  'customer_id',
  'product',
  'order_date',
  'expected_delivery_date',
  'delivery_date',
  'payment_status',
  'refill_status',
  'rating',
  'last_message',
  'complaint_count',
  'complaint_status',
] as const;

/** Fixed user-facing text. Never composed from provider output. */
export const MESSAGES = {
  FILE_INVALID: 'Sorry, upload an .xlsx file with at least one data row.',
  FILE_TOO_MANY_ROWS:
    'Sorry, this sheet has more than 100 data rows. Upload a sheet with at most 100 rows.',
  COLUMNS_MISSING_PREFIX: 'Sorry, these columns are missing: ',
  SAVE_FAILED: 'Sorry, your change was not saved.',
  AI_UNAVAILABLE:
    'Sorry, some rows were not analysed because the AI service is busy or unavailable.',
  AI_INVALID: 'Not analysed: invalid AI response.',
  CAP_REACHED: "Sorry, today's analysis limit is reached. Try again tomorrow.",
  PAYLOAD_TOO_LARGE: 'Sorry, the request is too large.',
  BAD_REQUEST: 'Sorry, the request could not be read.',
  SERVER_ERROR: 'Sorry, something went wrong. Please try again.',
  SUMMARY_REFRESH_FAILED: 'Sorry, the summary could not be refreshed. Please try again.',
  DOWNLOAD_FAILED: 'Sorry, the download could not be created. Please try again.',
  ISSUES_LOAD_FAILED: 'Sorry, the priority list could not be loaded. Please try again.',
  DUPLICATE_ISSUE: 'An issue with this name already exists.',
} as const;

/** Short reasons stored on failed rows. */
export const ROW_FAILURE_REASONS = {
  AI_UNAVAILABLE: 'AI service is busy or unavailable.',
  AI_INVALID: 'invalid AI response',
  CAP_REACHED: "today's analysis limit is reached",
} as const;

export const SIMULATED_DATA_NOTICE =
  'Simulated data only. This prototype is not affiliated with any brand and stores no customer data.';
