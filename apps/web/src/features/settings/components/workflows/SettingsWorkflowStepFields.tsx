import { ArrowDown, ArrowUp, Trash } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ProjectAgent } from '@/lib/api/endpoints/agents';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import SettingsIconButton from '../SettingsIconButton';

export interface WorkflowStepDraft {
  // Tells the steps of the form apart while they are reordered.
  key: string;
  agentId: string;
  prompt: string;
  needsApproval: boolean;
}

export default function SettingsWorkflowStepFields({
  step,
  index,
  count,
  agents,
  onChange,
  onMove,
  onRemove,
}: {
  step: WorkflowStepDraft;
  index: number;
  count: number;
  agents: ProjectAgent[];
  onChange: (change: Partial<WorkflowStepDraft>) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  const t = useTranslations('workflows');
  const number = index + 1;
  const id = `workflow-step-${step.key}`;

  return (
    <fieldset className="space-y-3 rounded-lg border p-3">
      <legend className="sr-only">{t('step', { number })}</legend>
      <div className="flex items-center gap-1">
        <span aria-hidden className="me-auto text-sm font-medium">
          {t('step', { number })}
        </span>
        {index > 0 && (
          <SettingsIconButton title={t('moveUp', { number })} onClick={() => onMove(index - 1)}>
            <ArrowUp className="size-4" />
          </SettingsIconButton>
        )}
        {number < count && (
          <SettingsIconButton title={t('moveDown', { number })} onClick={() => onMove(index + 1)}>
            <ArrowDown className="size-4" />
          </SettingsIconButton>
        )}
        {count > 1 && (
          <SettingsIconButton title={t('removeStep', { number })} destructive onClick={onRemove}>
            <Trash className="size-4" />
          </SettingsIconButton>
        )}
      </div>
      <Select value={step.agentId} onValueChange={(agentId) => onChange({ agentId })}>
        <SelectTrigger className="w-full" aria-label={t('agent')} aria-required="true">
          <SelectValue placeholder={t('selectAgent')} />
        </SelectTrigger>
        <SelectContent>
          {agents.map((agent) => (
            <SelectItem key={agent.id} value={String(agent.id)}>
              {agent.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Textarea
        dir={step.prompt ? 'auto' : undefined}
        aria-label={t('task')}
        required
        maxLength={20_000}
        placeholder={t('taskPlaceholder')}
        className="min-h-20 resize-y"
        value={step.prompt}
        onChange={(event) => onChange({ prompt: event.target.value })}
      />
      <div className="flex items-center gap-2">
        <Checkbox
          id={`${id}-approval`}
          checked={step.needsApproval}
          onCheckedChange={(checked) => onChange({ needsApproval: checked === true })}
        />
        <Label htmlFor={`${id}-approval`} className="font-normal">
          {t('needsApproval')}
        </Label>
      </div>
    </fieldset>
  );
}
