import { Ban, Check, Circle, Eye, LoaderCircle, X } from 'lucide-react';
import type { WorkflowRunStep } from '@/lib/api/endpoints/workflows';
import { cn } from '@/lib/utils';

const ICONS = {
  pending: { Icon: Circle, className: 'text-muted-foreground/50' },
  running: { Icon: LoaderCircle, className: 'animate-spin text-foreground' },
  review: { Icon: Eye, className: 'text-warning' },
  done: { Icon: Check, className: 'text-green-500' },
  failed: { Icon: X, className: 'text-destructive' },
  canceled: { Icon: Ban, className: 'text-muted-foreground' },
};

export default function WorkflowStepIcon({ status }: { status: WorkflowRunStep['status'] }) {
  const { Icon, className } = ICONS[status];
  return <Icon aria-hidden className={cn('size-4 shrink-0', className)} />;
}
