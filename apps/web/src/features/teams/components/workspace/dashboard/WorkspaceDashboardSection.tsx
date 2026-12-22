'use client';

import { useTranslations } from 'next-intl';
import { useWorkspaceDashboardQuery } from '@/services/workspaces.service';
import SectionPageView from '@/components/common/page/SectionPageView';
import ListSkeleton from '@/components/common/skeleton/ListSkeleton';
import WorkspaceDashboardBlocks from './WorkspaceDashboardBlocks';
import WorkspaceDashboardSummary from './WorkspaceDashboardSummary';

export default function WorkspaceDashboardSection({ workspaceId }: { workspaceId: number }) {
  const t = useTranslations('sections.previews.dashboard');
  const { data, isPending } = useWorkspaceDashboardQuery(workspaceId);

  return (
    <SectionPageView title={t('title')} description={t('description')} wide>
      {isPending && <ListSkeleton rows={6} rowClassName="h-12" />}
      {data && (
        <div className="flex flex-col gap-10 pb-10">
          <WorkspaceDashboardSummary summary={data.summary} />
          <WorkspaceDashboardBlocks dashboard={data} />
        </div>
      )}
    </SectionPageView>
  );
}
