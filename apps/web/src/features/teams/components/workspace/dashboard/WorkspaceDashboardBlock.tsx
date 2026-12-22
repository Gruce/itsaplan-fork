import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export default function WorkspaceDashboardBlock({
  title,
  note,
  className,
  empty,
  children,
}: {
  title: string;
  note?: string;
  className?: string;
  // Shown in place of the content when the block has nothing to show.
  empty?: string | false;
  children: ReactNode;
}) {
  return (
    <section className={cn('flex min-w-0 flex-col', className)}>
      <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-border/60 pb-2">
        <h3 className="truncate text-sm font-semibold tracking-tight">{title}</h3>
        {note && <span className="shrink-0 text-xs text-muted-foreground">{note}</span>}
      </div>
      {empty ? <p className="text-sm text-muted-foreground">{empty}</p> : children}
    </section>
  );
}
