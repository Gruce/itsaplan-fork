'use client';

import type { IssueWithWatchers } from '@/lib/api/endpoints/issues';
import type { ProjectDetail } from '@/lib/api/endpoints/projects';
import IssueWorkflowsPanel from '@/features/issue/components/detail/IssueWorkflowsPanel';

// After an issue's own sections, in the issue panel and on its page.
export default function IssueSectionExtras({
  issue,
}: {
  project: ProjectDetail;
  issue: IssueWithWatchers;
}) {
  return <IssueWorkflowsPanel issueId={issue.id} />;
}
