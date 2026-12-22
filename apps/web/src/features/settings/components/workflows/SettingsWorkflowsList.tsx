import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { ProjectDetail } from '@/lib/api/endpoints/projects';
import type { Workflow } from '@/lib/api/endpoints/workflows';
import { useDeleteWorkflow, useSaveWorkflow } from '@/services/workflows.service';
import ConfirmDialog from '@/components/common/overlay/ConfirmDialog';
import SettingsWorkflowRow from './SettingsWorkflowRow';
import SettingsWorkflowRunsSheet from './SettingsWorkflowRunsSheet';

export default function SettingsWorkflowsList({
  project,
  workflows,
  onEdit,
}: {
  project: ProjectDetail;
  workflows: Workflow[];
  onEdit: (workflow: Workflow) => void;
}) {
  const t = useTranslations('workflows');
  const projectKey = project.project.ref;
  const save = useSaveWorkflow(projectKey);
  const remove = useDeleteWorkflow(projectKey);
  const [history, setHistory] = useState<Workflow | null>(null);
  const [deleting, setDeleting] = useState<Workflow | null>(null);

  return (
    <>
      <ul className="space-y-3">
        {workflows.map((workflow) => (
          <SettingsWorkflowRow
            key={workflow.id}
            workflow={workflow}
            columns={project.columns}
            onHistory={() => setHistory(workflow)}
            onToggle={() =>
              save.mutate({
                id: workflow.id,
                input: { status: workflow.status === 'active' ? 'paused' : 'active' },
              })
            }
            onEdit={() => onEdit(workflow)}
            onDelete={() => setDeleting(workflow)}
          />
        ))}
      </ul>
      {history && (
        <SettingsWorkflowRunsSheet
          projectKey={projectKey}
          workflow={history}
          onClose={() => setHistory(null)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={t('delete')}
          confirmLabel={t('delete')}
          onConfirm={async () => {
            await remove.mutateAsync(deleting.id);
            toast.success(t('deleted'));
            setDeleting(null);
          }}
          onClose={() => setDeleting(null)}
        >
          <p className="text-sm text-muted-foreground">
            {t('deleteText', { name: deleting.name })}
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
