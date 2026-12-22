import { ArrowRight, Eye } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { Column } from '@/lib/api/endpoints/columns';
import type { Workflow } from '@/lib/api/endpoints/workflows';
import AgentIcon from '@/components/common/agent-chat/AgentIcon';
import { colorDot } from '@/components/common/fields/colorDot';

const CHIP = 'inline-flex min-w-0 items-center gap-1.5 rounded-md border bg-card px-2 py-1 text-xs';

// The way of an issue through the workflow: the column it enters, the agents, and the column it
// ends in. An eye marks an agent whose result a person approves.
export default function SettingsWorkflowSteps({
  workflow,
  columns,
}: {
  workflow: Workflow;
  columns: Column[];
}) {
  const t = useTranslations('workflows');
  const chip = (columnId: number | null) => {
    const column = columns.find((one) => one.id === columnId);
    if (!column) return null;
    return (
      <span className={CHIP}>
        {colorDot(column.color)}
        <bdi>{column.name}</bdi>
      </span>
    );
  };
  const arrow = (
    <ArrowRight aria-hidden className="size-3.5 text-muted-foreground rtl:-scale-x-100" />
  );
  const end = chip(workflow.endColumnId);

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {chip(workflow.columnId)}
      {workflow.steps.map((step) => (
        <span key={step.id} className="inline-flex min-w-0 items-center gap-1.5">
          {arrow}
          <span className={CHIP}>
            <AgentIcon image={step.agentImage} className="size-3.5" />
            <bdi className="truncate">{step.agentName ?? t('agentGone')}</bdi>
            {step.needsApproval && (
              <Eye role="img" aria-label={t('needsApproval')} className="size-3.5 text-warning" />
            )}
          </span>
        </span>
      ))}
      {end && (
        <>
          {arrow}
          {end}
        </>
      )}
    </div>
  );
}
