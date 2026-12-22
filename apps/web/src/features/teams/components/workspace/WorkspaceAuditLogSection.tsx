'use client';

import { useTranslations } from 'next-intl';
import AuditLog from '@/components/common/page/AuditLog';
import SectionPageView from '@/components/common/page/SectionPageView';

export default function WorkspaceAuditLogSection({ workspaceId }: { workspaceId: number }) {
  const t = useTranslations('teams.workspace.auditLog');
  const tPreview = useTranslations('sections.previews.auditLog');

  return (
    <SectionPageView title={tPreview('title')} description={t('description')} wide>
      <AuditLog key={workspaceId} workspaceId={workspaceId} />
    </SectionPageView>
  );
}
