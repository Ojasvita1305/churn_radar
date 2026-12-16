import { NextResponse } from 'next/server';
import { MESSAGES } from '@/lib/constants';
import { BodyError, isPlainObject, jsonError, logServer, readJsonBody, runRoute } from '@/lib/http';
import { updateIssue } from '@/lib/issues';
import type { Issue } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return runRoute(async () => {
    const { id: rawId } = await context.params;
    const id = /^\d+$/.test(rawId) ? Number(rawId) : Number.NaN;
    if (!Number.isInteger(id) || id <= 0) {
      return jsonError(400, 'INVALID_INPUT', 'Issue id must be a positive number.');
    }

    const body = await readJsonBody(request);
    if (!isPlainObject(body)) throw new BodyError(400, 'BAD_REQUEST', MESSAGES.BAD_REQUEST);

    const patch: { priority?: number; active?: boolean } = {};
    let hasField = false;

    if ('priority' in body) {
      hasField = true;
      const priority = body.priority;
      if (
        typeof priority !== 'number' ||
        !Number.isInteger(priority) ||
        priority < 1 ||
        priority > 5
      ) {
        return jsonError(400, 'INVALID_INPUT', 'Priority must be a whole number from 1 to 5.');
      }
      patch.priority = priority;
    }

    if ('active' in body) {
      hasField = true;
      if (typeof body.active !== 'boolean') {
        return jsonError(400, 'INVALID_INPUT', 'active must be true or false.');
      }
      patch.active = body.active;
    }

    if (!hasField) {
      return jsonError(400, 'INVALID_INPUT', 'Send a priority or active value to update.');
    }

    try {
      const updated: Issue | null = await updateIssue(id, patch);
      if (!updated) return jsonError(404, 'NOT_FOUND', 'That issue was not found.');
      return NextResponse.json({ issue: updated });
    } catch {
      logServer('issues_patch');
      return jsonError(500, 'SAVE_FAILED', MESSAGES.SAVE_FAILED);
    }
  }, 'issues_patch');
}
