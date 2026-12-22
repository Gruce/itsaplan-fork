import { useState } from 'react';
import { useTranslations } from 'next-intl';
import type { WorkflowRun, WorkflowRunAnswer } from '@/lib/api/endpoints/workflows';
import { useAnswerWorkflowRun } from '@/services/workflows.service';
import { Button } from '@/components/ui/button';
import WorkflowSendBackForm from './WorkflowSendBackForm';

// What a person may do with a run: answer the step that waits for them, stop a run under way, or
// try a failed one again.
export default function WorkflowRunActions({ run }: { run: WorkflowRun }) {
  const t = useTranslations('workflows');
  const answerRun = useAnswerWorkflowRun();
  const [sendingBack, setSendingBack] = useState(false);
  const answer = (value: WorkflowRunAnswer) =>
    answerRun.mutate({ runId: run.id, answer: value }, { onSuccess: () => setSendingBack(false) });
  const waiting = run.status === 'waiting';

  if (run.status === 'done' || run.status === 'canceled') return null;
  if (waiting && sendingBack) {
    return (
      <WorkflowSendBackForm
        sending={answerRun.isPending}
        onSend={(note) => answer({ action: 'send-back', note })}
        onCancel={() => setSendingBack(false)}
      />
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {waiting && (
        <>
          <Button
            size="sm"
            disabled={answerRun.isPending}
            onClick={() => answer({ action: 'approve' })}
          >
            {t('approve')}
          </Button>
          <Button size="sm" variant="outline" onClick={() => setSendingBack(true)}>
            {t('sendBack')}
          </Button>
        </>
      )}
      {run.status === 'failed' ? (
        <Button
          size="sm"
          variant="outline"
          disabled={answerRun.isPending}
          onClick={() => answer({ action: 'retry' })}
        >
          {t('retry')}
        </Button>
      ) : (
        <Button
          size="sm"
          variant="ghost"
          disabled={answerRun.isPending}
          onClick={() => answer({ action: 'stop' })}
        >
          {t('stop')}
        </Button>
      )}
    </div>
  );
}
