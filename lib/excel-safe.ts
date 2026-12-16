/**
 * G-7: spreadsheet formula injection guard. Any text cell starting with
 * =, +, - or @ is stored as literal text by prefixing an apostrophe.
 */
export function excelSafe(value: string | number | null | undefined): string | number {
  if (typeof value === 'number') return value;
  const text = value === null || value === undefined ? '' : String(value);
  if (/^\s*[=+\-@]/.test(text)) return `'${text}`;
  return text;
}
