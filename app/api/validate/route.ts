import { NextResponse } from 'next/server';
import { MESSAGES } from '@/lib/constants';
import { BodyError, isPlainObject, jsonError, readJsonBody, runRoute } from '@/lib/http';
import { validateRows } from '@/lib/validation';

export async function POST(request: Request) {
  return runRoute(async () => {
    const body = await readJsonBody(request);
    if (!isPlainObject(body)) throw new BodyError(400, 'BAD_REQUEST', MESSAGES.BAD_REQUEST);

    const result = validateRows({
      rows: body.rows,
      columns: body.columns,
      rowNumbers: body.rowNumbers,
    });

    if (!result.ok) {
      return jsonError(400, result.code, result.message);
    }

    return NextResponse.json({ valid: result.valid, rejected: result.rejected });
  }, 'validate_post');
}
