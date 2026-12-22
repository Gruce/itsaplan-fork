'use client';

import { useTranslations } from 'next-intl';
import { usePermissions } from '@/hooks/usePermissions';
import { usePersistedOpen } from '@/hooks/usePersistedOpen';
import { useIssueWorkflowRuns } from '@/services/workflows.service';
import WorkflowRunCard from '@/components/common/workflows/WorkflowRunCard';
import IssueSection from './IssueSection';
import IssueSectionHeading from './IssueSectionHeading';

// The runs of workflows on the issue, newest first. An issue no workflow worked on has no section.
export default function IssueWorkflowsPanel({ issueId }: { issueId: number }) {
  const t = useTranslations('workflows');
  const { can } = usePermissions();
  const { open, toggle } = usePersistedOpen('issue-workflows-open');
  const runs = useIssueWorkflowRuns(issueId, can('agent_schedules', 'read')).data ?? [];
  if (runs.length === 0) return null;

  return (
    <IssueSection collapsed={!open}>
      <IssueSectionHeading label={t('title')} open={open} onToggle={toggle} />
      {open && (
        <div className="space-y-2">
          {runs.map((run) => (
            <WorkflowRunCard key={run.id} run={run} title={run.workflowName} />
          ))}
        </div>
      )}
    </IssueSection>
  );
}
