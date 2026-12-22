'use client';

import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useSession } from '@/lib/auth-client';
import { workspaceRowClass, workspaceTileClass } from '@/components/layout/utils/workspaceTile';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import NewWorkspaceModal from './NewWorkspaceModal';

// Below the workspaces of a rail of tiles or of a list of rows. In this fork the instance
// owner creates workspaces, so the button is theirs alone.
export default function WorkspaceRailActions({ variant = 'tile' }: { variant?: 'tile' | 'row' }) {
  const t = useTranslations('teams.workspace');
  const { data: session } = useSession();
  const [creating, setCreating] = useState(false);
  // The session is read after mount, so the first client render matches the server's.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || session?.user.role !== 'god') return null;

  return (
    <>
      {variant === 'row' ? (
        <Button
          variant="ghost"
          className={`${workspaceRowClass} text-muted-foreground`}
          onClick={() => setCreating(true)}
        >
          <span
            aria-hidden
            className="flex size-6 shrink-0 items-center justify-center rounded-md border border-dashed"
          >
            <Plus className="size-3.5" />
          </span>
          {t('create')}
        </Button>
      ) : (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={t('create')}
              className={workspaceTileClass(false)}
              onClick={() => setCreating(true)}
            >
              <Plus className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">{t('create')}</TooltipContent>
        </Tooltip>
      )}
      {creating && <NewWorkspaceModal onClose={() => setCreating(false)} />}
    </>
  );
}
