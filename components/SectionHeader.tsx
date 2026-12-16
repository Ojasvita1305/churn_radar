import type { ReactNode } from 'react';

export function SectionHeader({
  step,
  title,
  titleId,
  children,
}: {
  step: number;
  title: string;
  titleId?: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <span
        aria-hidden="true"
        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white"
      >
        {step}
      </span>
      <div className="min-w-0">
        <h2 id={titleId} className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
          {title}
        </h2>
        {children ? <div className="mt-1 text-sm text-slate-600">{children}</div> : null}
      </div>
    </div>
  );
}
