import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { ProjectAgent } from '@/lib/api/endpoints/agents';
import type { ProjectDetail } from '@/lib/api/endpoints/projects';
import type { Workflow } from '@/lib/api/endpoints/workflows';
import { useCreateWorkflow, useSaveWorkflow } from '@/services/workflows.service';
import Modal from '@/components/common/overlay/Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NO_END_COLUMN, useWorkflowForm } from '../../hooks/useWorkflowForm';
import SettingsWorkflowColumnField from './SettingsWorkflowColumnField';
import SettingsWorkflowStepFields from './SettingsWorkflowStepFields';

export default function SettingsWorkflowDialog({
  project,
  agents,
  workflow,
  onClose,
}: {
  project: ProjectDetail;
  agents: ProjectAgent[];
  workflow?: Workflow;
  onClose: () => void;
}) {
  const t = useTranslations('workflows');
  const tCommon = useTranslations('common');
  const form = useWorkflowForm(workflow, agents);
  const create = useCreateWorkflow(project.project.ref);
  const save = useSaveWorkflow(project.project.ref);
  const saving = create.isPending || save.isPending;

  function submit() {
    if (!form.input || saving) return;
    const done = {
      onSuccess: () => {
        toast.success(t('saved'));
        onClose();
      },
    };
    if (workflow) save.mutate({ id: workflow.id, input: form.input }, done);
    else create.mutate(form.input, done);
  }

  return (
    <Modal
      title={workflow ? t('edit') : t('new')}
      description={t('description')}
      scope={project.project.key}
      onClose={onClose}
      wide
    >
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="workflow-name">{tCommon('name')}</Label>
          <Input
            id="workflow-name"
            dir={form.name ? 'auto' : undefined}
            autoFocus
            required
            maxLength={120}
            placeholder={t('namePlaceholder')}
            value={form.name}
            onChange={(event) => form.setName(event.target.value)}
          />
        </div>
        <SettingsWorkflowColumnField
          id="workflow-column"
          label={t('startsIn')}
          columns={project.columns}
          value={form.columnId}
          onChange={form.setColumnId}
        />
        <div className="space-y-2">
          {form.steps.map((step, index) => (
            <SettingsWorkflowStepFields
              key={step.key}
              step={step}
              index={index}
              count={form.steps.length}
              agents={agents}
              onChange={(change) => form.changeStep(step.key, change)}
              onMove={(to) => form.moveStep(index, to)}
              onRemove={() => form.removeStep(step.key)}
            />
          ))}
          {form.addStep && (
            <Button type="button" variant="outline" size="sm" onClick={form.addStep}>
              <Plus />
              {t('addStep')}
            </Button>
          )}
        </div>
        <SettingsWorkflowColumnField
          id="workflow-end-column"
          label={t('endsIn')}
          columns={project.columns.filter((column) => String(column.id) !== form.columnId)}
          none={{ value: NO_END_COLUMN, label: t('stay') }}
          value={form.endColumnId}
          onChange={form.setEndColumnId}
        />
        <div className="flex justify-end gap-2 border-t border-border/50 pt-4">
          <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
            {tCommon('cancel')}
          </Button>
          <Button type="submit" disabled={!form.input || saving}>
            {saving ? tCommon('saving') : tCommon('save')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
