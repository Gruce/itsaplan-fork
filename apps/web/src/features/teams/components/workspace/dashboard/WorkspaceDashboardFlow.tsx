'use client';

import { useTranslations } from 'next-intl';
import type { WorkspaceDashboard } from '@/lib/api/endpoints/workspaces';
import { formatShortDate } from '@/utils/dates';

export default function WorkspaceDashboardFlow({ flow }: { flow: WorkspaceDashboard['flow'] }) {
  const t = useTranslations('teams.workspace.dashboard');
  const highest = Math.max(...flow.flatMap((week) => [week.created, week.closed]));
  const series = [
    { key: 'created', label: t('created'), color: 'bg-primary/35' },
    { key: 'closed', label: t('closed'), color: 'bg-primary' },
  ] as const;

  return (
    <div className="space-y-3">
      <div dir="ltr" className="flex h-32 gap-4">
        {flow.map((week) => (
          <div key={week.week} className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex flex-1 items-end justify-center gap-1 border-b border-border/60">
              {series.map(({ key, label, color }) => (
                <div
                  key={key}
                  title={`${label}: ${week[key]}`}
                  className={`w-full max-w-6 rounded-t-sm ${color}`}
                  style={{ height: `${(week[key] / highest) * 100}%` }}
                />
              ))}
            </div>
            <span className="truncate text-center text-xs text-muted-foreground">
              {formatShortDate(week.week)}
            </span>
          </div>
        ))}
      </div>
      <div className="flex gap-4 text-xs text-muted-foreground">
        {series.map(({ key, label, color }) => (
          <span key={key} className="flex items-center gap-1.5">
            <span className={`size-2 rounded-full ${color}`} />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
