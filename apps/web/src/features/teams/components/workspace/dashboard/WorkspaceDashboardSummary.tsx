'use client';

import { useTranslations } from 'next-intl';
import type { WorkspaceDashboard } from '@/lib/api/endpoints/workspaces';
import { formatSize } from '@/utils/fileSize';

export default function WorkspaceDashboardSummary({
  summary,
}: {
  summary: WorkspaceDashboard['summary'];
}) {
  const t = useTranslations('sections.previews.dashboard.summary');
  const figures = [
    { label: t('teams'), value: summary.teams },
    { label: t('projects'), value: summary.projects },
    { label: t('people'), value: summary.people },
    { label: t('agents'), value: summary.agents },
    { label: t('openIssues'), value: summary.openIssues },
    { label: t('storage'), value: formatSize(summary.storageBytes) },
  ];

  return (
    <dl className="grid grid-cols-2 gap-4 rounded-xl bg-muted/50 px-6 py-4 sm:grid-cols-3 xl:grid-cols-6">
      {figures.map(({ label, value }) => (
        <div key={label} className="flex min-w-0 flex-col-reverse gap-1.5">
          <dt className="truncate text-sm text-muted-foreground">{label}</dt>
          <dd className="truncate text-2xl font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
