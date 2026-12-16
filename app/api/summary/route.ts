import { NextResponse } from 'next/server';
import { MESSAGES } from '@/lib/constants';
import { todayUtc } from '@/lib/dates';
import { BodyError, isPlainObject, jsonError, logServer, readJsonBody, runRoute } from '@/lib/http';
import { getAllIssues } from '@/lib/issues';
import { buildSummary } from '@/lib/summary';
import type { Issue, SummaryRequest } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return runRoute(async () => {
    const body = await readJsonBody(request);
    if (!isPlainObject(body)) throw new BodyError(400, 'BAD_REQUEST', MESSAGES.BAD_REQUEST);

    for (const key of ['findings', 'newIssues', 'noIssue', 'failed'] as const) {
      if (!Array.isArray(body[key])) {
        return jsonError(400, 'BAD_REQUEST', MESSAGES.BAD_REQUEST);
      }
    }
    if (body.orderDates !== undefined && !isPlainObject(body.orderDates)) {
      return jsonError(400, 'BAD_REQUEST', MESSAGES.BAD_REQUEST);
    }

    let issues: Issue[];
    try {
      // Priorities are read from the database on every summary request.
      issues = await getAllIssues();
    } catch {
      logServer('summary_issues');
      return jsonError(500, 'SERVER_ERROR', MESSAGES.SERVER_ERROR);
    }

    const summary = buildSummary(body as unknown as SummaryRequest, issues, todayUtc());
    return NextResponse.json(summary);
  }, 'summary_post');
}
