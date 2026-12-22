import { useTranslations } from 'next-intl';
import type { WorkflowRun } from '@/lib/api/endpoints/workflows';
import { usePermissions } from '@/hooks/usePermissions';
import { formatDateTime } from '@/utils/dates';
import WorkflowRunActions from './WorkflowRunActions';
import WorkflowRunStepRow from './WorkflowRunStepRow';

// A run of a workflow, named by `title`: the workflow on an issue, the issue in a workflow.
export default function WorkflowRunCard({ run, title }: { run: WorkflowRun; title: string }) {
  const t = useTranslations('workflows');
  const { can } = usePermissions();
  const stepError = run.steps.some((step) => step.status === 'failed' && step.error === run.error);

  return (
    <article className="space-y-2 rounded-lg border p-3">
      <header className="flex flex-wrap items-baseline gap-x-2 px-1.5">
        <h3 className="min-w-0 truncate text-sm font-medium">
          <bdi>{title}</bdi>
        </h3>
        <p className="text-xs text-muted-foreground">
          {t(`runStatus.${run.status}`)} · {formatDateTime(run.createdAt)}
        </p>
      </header>
      <ol>
        {run.steps.map((step, index) => (
          <WorkflowRunStepRow key={step.id} step={step} number={index + 1} />
        ))}
      </ol>
      {run.error && !stepError && (
        <p dir="auto" className="px-1.5 text-sm text-destructive">
          {run.error}
        </p>
      )}
      {can('work_items', 'edit') && <WorkflowRunActions run={run} />}
    </article>
  );
}
