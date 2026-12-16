import { NextResponse } from 'next/server';
import { analyzeBatch } from '@/lib/analyze';
import { BATCH_SIZE, MESSAGES } from '@/lib/constants';
import { BodyError, isPlainObject, jsonError, logServer, readJsonBody, runRoute } from '@/lib/http';
import { validateRows } from '@/lib/validation';

// A batch is one model call plus at most one retry. Confirm limits in Vercel's docs.
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return runRoute(async () => {
    const body = await readJsonBody(request);
    if (!isPlainObject(body)) throw new BodyError(400, 'BAD_REQUEST', MESSAGES.BAD_REQUEST);

    const rowsInput = body.rows;
    if (!Array.isArray(rowsInput) || rowsInput.length === 0) {
      return jsonError(400, 'BAD_REQUEST', 'Send between 1 and 20 rows to analyse.');
    }
    if (rowsInput.length > BATCH_SIZE) {
      return jsonError(400, 'BATCH_TOO_LARGE', `A batch can have at most ${BATCH_SIZE} rows.`);
    }

    const batchNumber =
      typeof body.batchNumber === 'number' &&
      Number.isInteger(body.batchNumber) &&
      body.batchNumber > 0
        ? body.batchNumber
        : 0;

    // Re-check every row: only valid rows may reach the analysis pipeline.
    const validation = validateRows({ rows: rowsInput });
    if (!validation.ok) {
      return jsonError(400, validation.code, validation.message);
    }
    if (validation.rejected.length > 0) {
      return jsonError(400, 'ROW_INVALID', 'Sorry, one or more rows in this batch are not valid.');
    }

    let result;
    try {
      result = await analyzeBatch(validation.valid, batchNumber);
    } catch {
      logServer('analyze_batch', batchNumber);
      return jsonError(500, 'SERVER_ERROR', MESSAGES.SERVER_ERROR);
    }

    if (!result.ok) {
      return jsonError(429, 'CAP_REACHED', MESSAGES.CAP_REACHED);
    }
    return NextResponse.json(result.data);
  }, 'analyze_batch');
}
