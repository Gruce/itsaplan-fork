import { useId, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { WorkflowRunStep } from '@/lib/api/endpoints/workflows';
import Markdown from '@/components/common/Markdown';
import WorkflowStepIcon from './WorkflowStepIcon';

// One step of a run: its agent and how far it is, and under it the task and what came of it. The
// step that waits for approval starts open, because its result is what the person decides on.
export default function WorkflowRunStepRow({
  step,
  number,
}: {
  step: WorkflowRunStep;
  number: number;
}) {
  const t = useTranslations('workflows');
  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? step.status === 'review';
  const contentId = useId();
  const Chevron = open ? ChevronDown : ChevronRight;
  const reviewer = step.reviewedByName ?? t('someone');
  const answered = step.status === 'review' || step.status === 'done';

  return (
    <li>
      <button
        type="button"
        className="flex min-h-8 w-full items-center gap-2 rounded-md px-1.5 text-start text-sm hover:bg-accent/50"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setToggled(!open)}
      >
        <WorkflowStepIcon status={step.status} />
        <span className="text-muted-foreground tabular-nums">{number}</span>
        <bdi className="min-w-0 truncate">{step.agentName ?? t('agentGone')}</bdi>
        <span className="ms-auto shrink-0 text-xs text-muted-foreground">
          {t(`stepStatus.${step.status}`)}
        </span>
        <Chevron className="size-3.5 shrink-0 text-muted-foreground rtl:-scale-x-100" />
      </button>
      {open && (
        <div id={contentId} className="space-y-3 py-2 ps-8 pe-2 text-sm">
          <p dir="auto" className="whitespace-pre-wrap text-muted-foreground">
            {step.prompt}
          </p>
          {step.note && (
            <div className="rounded-md bg-muted/50 px-3 py-2">
              <p className="text-xs text-muted-foreground">{t('note', { name: reviewer })}</p>
              <p dir="auto" className="whitespace-pre-wrap">
                {step.note}
              </p>
            </div>
          )}
          {step.status === 'failed' && step.error && (
            <p dir="auto" className="whitespace-pre-wrap text-destructive">
              {step.error}
            </p>
          )}
          {answered &&
            (step.output ? (
              <Markdown>{step.output}</Markdown>
            ) : (
              <p className="text-muted-foreground">{t('noOutput')}</p>
            ))}
          {step.status === 'done' && step.needsApproval && (
            <p className="text-xs text-muted-foreground">{t('approvedBy', { name: reviewer })}</p>
          )}
        </div>
      )}
    </li>
  );
}
