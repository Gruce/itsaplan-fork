import { History, Pause, Pencil, Play, Trash } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { Column } from '@/lib/api/endpoints/columns';
import type { Workflow } from '@/lib/api/endpoints/workflows';
import { Badge } from '@/components/ui/badge';
import { useSettingsCan } from '../../context/settingsPermission';
import SettingsIconButton from '../SettingsIconButton';
import SettingsWorkflowSteps from './SettingsWorkflowSteps';

export default function SettingsWorkflowRow({
  workflow,
  columns,
  onHistory,
  onToggle,
  onEdit,
  onDelete,
}: {
  workflow: Workflow;
  columns: Column[];
  onHistory: () => void;
  onToggle: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations('workflows');
  const can = useSettingsCan();
  const paused = workflow.status === 'paused';

  return (
    <li className="space-y-2 rounded-lg border p-4">
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 truncate text-sm font-medium">
          <bdi>{workflow.name}</bdi>
        </h2>
        {paused && <Badge variant="outline">{t('paused')}</Badge>}
        {workflow.activeRuns > 0 && (
          <span className="text-xs text-muted-foreground">
            {t('activeRuns', { count: workflow.activeRuns })}
          </span>
        )}
        <div className="ms-auto flex shrink-0 items-center gap-1">
          <SettingsIconButton title={t('history')} onClick={onHistory}>
            <History className="size-4" />
          </SettingsIconButton>
          {can('edit') && (
            <>
              <SettingsIconButton title={paused ? t('resume') : t('pause')} onClick={onToggle}>
                {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
              </SettingsIconButton>
              <SettingsIconButton title={t('edit')} onClick={onEdit}>
                <Pencil className="size-4" />
              </SettingsIconButton>
            </>
          )}
          {can('delete') && (
            <SettingsIconButton title={t('delete')} destructive onClick={onDelete}>
              <Trash className="size-4" />
            </SettingsIconButton>
          )}
        </div>
      </div>
      <SettingsWorkflowSteps workflow={workflow} columns={columns} />
      {workflow.columnId === null && <p className="text-xs text-destructive">{t('columnGone')}</p>}
    </li>
  );
}
