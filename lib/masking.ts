import { MAX_MESSAGE_LENGTH } from './constants';

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

/**
 * Matches a 10-digit phone number, optionally prefixed with +91 and optionally
 * grouped with spaces or hyphens. Digit boundaries stop it matching inside a
 * longer number.
 */
const PHONE_RE = /(?<!\d)(?:\+?91[\s-]?)?\d(?:[\s-]?\d){9}(?!\d)/g;

export const MASK_TOKEN = '[removed]';

/**
 * Removes email addresses and phone numbers, then cuts the message at 500
 * characters. Applied before any message is sent to the model.
 */
export function maskMessage(message: string): string {
  const cut = message.slice(0, MAX_MESSAGE_LENGTH);
  return cut.replace(EMAIL_RE, MASK_TOKEN).replace(PHONE_RE, MASK_TOKEN);
}
