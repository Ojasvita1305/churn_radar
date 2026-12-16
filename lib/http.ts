import { NextResponse } from 'next/server';
import { MAX_BODY_BYTES, MESSAGES } from './constants';
import type { ApiErrorBody } from './types';

export class BodyError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'BodyError';
    this.status = status;
    this.code = code;
  }
}

export function jsonError(status: number, code: string, message: string): NextResponse<ApiErrorBody> {
  return NextResponse.json({ error: { code, message } }, { status });
}

/** Logs a code only. Never messages, keys or raw provider errors. */
export function logServer(code: string, batchNumber?: number): void {
  console.error(batchNumber !== undefined ? `[api] ${code} batch ${batchNumber}` : `[api] ${code}`);
}

export async function readJsonBody(request: Request): Promise<unknown> {
  const declaredLength = request.headers.get('content-length');
  if (declaredLength && Number(declaredLength) > MAX_BODY_BYTES) {
    throw new BodyError(413, 'PAYLOAD_TOO_LARGE', MESSAGES.PAYLOAD_TOO_LARGE);
  }

  let text: string;
  try {
    text = await request.text();
  } catch {
    throw new BodyError(400, 'BAD_REQUEST', MESSAGES.BAD_REQUEST);
  }

  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) {
    throw new BodyError(413, 'PAYLOAD_TOO_LARGE', MESSAGES.PAYLOAD_TOO_LARGE);
  }
  if (!text.trim()) {
    throw new BodyError(400, 'BAD_REQUEST', MESSAGES.BAD_REQUEST);
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new BodyError(400, 'BAD_REQUEST', MESSAGES.BAD_REQUEST);
  }
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function runRoute(
  handler: () => Promise<Response>,
  context: string,
): Promise<Response> {
  try {
    return await handler();
  } catch (error) {
    if (error instanceof BodyError) {
      return jsonError(error.status, error.code, error.message);
    }
    logServer(context);
    return jsonError(500, 'SERVER_ERROR', MESSAGES.SERVER_ERROR);
  }
}
