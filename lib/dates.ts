/** Today's date in UTC as YYYY-MM-DD. Used for overdue rules and summary asOf. */
export function todayUtc(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}
