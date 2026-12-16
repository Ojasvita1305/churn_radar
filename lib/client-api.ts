/** Reads the fixed JSON error message from an API response, or uses the fallback. */
export async function readApiError(response: Response, fallback: string): Promise<string> {
  try {
    const data = (await response.json()) as { error?: { message?: unknown } };
    const message = data?.error?.message;
    if (typeof message === 'string' && message.trim()) return message;
  } catch {
    // fall through to the fixed fallback text
  }
  return fallback;
}
