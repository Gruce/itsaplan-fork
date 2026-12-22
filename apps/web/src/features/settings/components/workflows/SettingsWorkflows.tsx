'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ProjectDetail } from '@/lib/api/endpoints/projects';
import type { Workflow } from '@/lib/api/endpoints/workflows';
import { useAgentDirectory } from '@/hooks/useProjectAgents';
import { useSettingsSectionText } from '@/hooks/useSectionLabels';
import { useWorkspaceSlug } from '@/hooks/useWorkspaceSlug';
import { useWorkflows } from '@/services/workflows.service';
import { aiAgentsPath } from '@/utils/paths';
import { EmptyState } from '@/components/common/page/EmptyState';
import SectionPageView from '@/components/common/page/SectionPageView';
import RequirePermission from '@/components/common/permissions/RequirePermission';
import ListSkeleton from '@/components/common/skeleton/ListSkeleton';
import { Button } from '@/components/ui/button';
import { useSettingsCan } from '../../context/settingsPermission';
import SettingsWorkflowDialog from './SettingsWorkflowDialog';
import SettingsWorkflowsList from './SettingsWorkflowsList';

export default function SettingsWorkflows({ project }: { project: ProjectDetail }) {
  const t = useTranslations('workflows');
  const text = useSettingsSectionText()('workflows');
  const can = useSettingsCan();
  const ws = useWorkspaceSlug();
  const projectKey = project.project.ref;
  const query = useWorkflows(projectKey, can('read'));
  const agentsQuery = useAgentDirectory();
  const agents = agentsQuery.data ?? [];
  const [editing, setEditing] = useState<Workflow | 'new' | null>(null);
  const hasWorkflows = (query.data?.length ?? 0) > 0;
  const newButton = can('create') && agents.length > 0 && (
    <Button size="sm" onClick={() => setEditing('new')}>
      <Plus />
      {t('new')}
    </Button>
  );

  function renderBody() {
    if (query.isError || agentsQuery.isError) {
      return (
        <EmptyState title={t('loadFailed')} description={t('loadFailedHint')}>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              void query.refetch();
              void agentsQuery.refetch();
            }}
          >
            {t('tryAgain')}
          </Button>
        </EmptyState>
      );
    }
    if (!query.data || !agentsQuery.data) return <ListSkeleton rowClassName="h-20" />;
    if (hasWorkflows) {
      return <SettingsWorkflowsList project={project} workflows={query.data} onEdit={setEditing} />;
    }
    if (agents.length === 0) {
      return (
        <EmptyState title={t('noAgents')} description={t('noAgentsHint')}>
          {can('edit') && (
            <Button size="sm" asChild>
              <Link href={aiAgentsPath(ws, projectKey)}>{t('createAgent')}</Link>
            </Button>
          )}
        </EmptyState>
      );
    }
    return (
      <EmptyState title={t('empty')} description={t('emptyHint')}>
        {newButton}
      </EmptyState>
    );
  }

  return (
    <SectionPageView
      title={text.label}
      description={text.description}
      actions={hasWorkflows ? newButton : undefined}
    >
      <RequirePermission resource="agent_schedules" action="read">
        {renderBody()}
      </RequirePermission>
      {editing && (
        <SettingsWorkflowDialog
          project={project}
          agents={agents}
          workflow={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </SectionPageView>
  );
}
