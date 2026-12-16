import { NextResponse } from 'next/server';
import {
  MAX_ISSUE_DESCRIPTION_LENGTH,
  MAX_ISSUE_NAME_LENGTH,
  MESSAGES,
} from '@/lib/constants';
import { BodyError, isPlainObject, jsonError, logServer, readJsonBody, runRoute } from '@/lib/http';
import { createIssue, DuplicateIssueError, getAllIssues } from '@/lib/issues';

export const dynamic = 'force-dynamic';

export async function GET() {
  return runRoute(async () => {
    try {
      const issues = await getAllIssues();
      return NextResponse.json({ issues });
    } catch {
      logServer('issues_get');
      return jsonError(500, 'SERVER_ERROR', MESSAGES.SERVER_ERROR);
    }
  }, 'issues_get');
}

export async function POST(request: Request) {
  return runRoute(async () => {
    const body = await readJsonBody(request);
    if (!isPlainObject(body)) throw new BodyError(400, 'BAD_REQUEST', MESSAGES.BAD_REQUEST);

    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    const priority = body.priority;

    if (!name || name.length > MAX_ISSUE_NAME_LENGTH) {
      return jsonError(
        400,
        'INVALID_INPUT',
        `Name is required and must be at most ${MAX_ISSUE_NAME_LENGTH} characters.`,
      );
    }
    if (!description || description.length > MAX_ISSUE_DESCRIPTION_LENGTH) {
      return jsonError(
        400,
        'INVALID_INPUT',
        `Description is required and must be at most ${MAX_ISSUE_DESCRIPTION_LENGTH} characters.`,
      );
    }
    if (
      typeof priority !== 'number' ||
      !Number.isInteger(priority) ||
      priority < 1 ||
      priority > 5
    ) {
      return jsonError(400, 'INVALID_INPUT', 'Priority must be a whole number from 1 to 5.');
    }

    try {
      const issue = await createIssue({ name, description, priority });
      return NextResponse.json({ issue }, { status: 201 });
    } catch (error) {
      if (error instanceof DuplicateIssueError) {
        return jsonError(409, 'DUPLICATE_NAME', MESSAGES.DUPLICATE_ISSUE);
      }
      logServer('issues_post');
      return jsonError(500, 'SAVE_FAILED', MESSAGES.SAVE_FAILED);
    }
  }, 'issues_post');
}
