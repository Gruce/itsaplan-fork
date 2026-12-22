import { useTranslations } from 'next-intl';
import type { Workflow } from '@/lib/api/endpoints/workflows';
import { useWorkflowRuns } from '@/services/workflows.service';
import ListSkeleton from '@/components/common/skeleton/ListSkeleton';
import WorkflowRunCard from '@/components/common/workflows/WorkflowRunCard';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';

export default function SettingsWorkflowRunsSheet({
  projectKey,
  workflow,
  onClose,
}: {
  projectKey: string;
  workflow: Workflow;
  onClose: () => void;
}) {
  const t = useTranslations('workflows');
  const query = useWorkflowRuns(projectKey, workflow.id);

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-xl">
        <SheetHeader className="border-b bg-muted/30">
          <SheetTitle className="truncate text-base">
            <bdi>{workflow.name}</bdi>
          </SheetTitle>
          <SheetDescription>{t('history')}</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
          {query.isLoading && <ListSkeleton rows={4} rowClassName="h-12" />}
          {query.isError && (
            <Button variant="outline" onClick={() => void query.refetch()}>
              {t('tryAgain')}
            </Button>
          )}
          {query.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">{t('noRuns')}</p>
          )}
          {query.data?.map((run) => (
            <WorkflowRunCard
              key={run.id}
              run={run}
              title={`${run.issueIdentifier} ${run.issueTitle}`}
            />
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
