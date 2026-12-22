'use client';

import AuditLog from '@/components/common/page/AuditLog';
import GodSectionPage from './components/GodSectionPage';

export default function GodAuditLogPage() {
  return (
    <GodSectionPage slug="audit-log" widthClassName="max-w-none">
      <AuditLog workspaceId={null} />
    </GodSectionPage>
  );
}
