const PRIORITY_STYLES: Record<number, string> = {
  1: 'bg-rose-100 text-rose-800 ring-rose-300',
  2: 'bg-orange-100 text-orange-800 ring-orange-300',
  3: 'bg-amber-100 text-amber-900 ring-amber-300',
  4: 'bg-sky-100 text-sky-800 ring-sky-300',
  5: 'bg-slate-100 text-slate-700 ring-slate-300',
};

/** Priority is always shown as a number with text, never by colour alone. */
export function PriorityBadge({ priority, className = '' }: { priority: number; className?: string }) {
  const style = PRIORITY_STYLES[priority] ?? PRIORITY_STYLES[5];
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-bold ring-1 ring-inset ${style} ${className}`}
      title={`Priority ${priority}`}
    >
      P{priority}
    </span>
  );
}
