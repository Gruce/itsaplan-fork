'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Modal from '@/components/common/overlay/Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useCreateWorkspace } from '@/services/workspaces.service';
import { workspacePath } from '@/utils/paths';

// Creates a workspace the current user owns and opens its settings. The API makes the URL
// slug from the name; the owner changes it there.
export default function NewWorkspaceModal({ onClose }: { onClose: () => void }) {
  const t = useTranslations('teams.workspace');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const create = useCreateWorkspace();
  const [name, setName] = useState('');

  function submit(e: FormEvent) {
    e.preventDefault();
    if (create.isPending || name.trim() === '') return;
    create.mutate(
      { name: name.trim() },
      {
        onSuccess: (workspace) => {
          onClose();
          router.push(workspacePath(workspace.slug));
        },
      },
    );
  }

  return (
    <Modal title={t('create')} onClose={onClose}>
      <form className="space-y-4" onSubmit={submit}>
        <div className="space-y-1.5">
          <Label htmlFor="new-workspace-name">{tCommon('name')}</Label>
          <Input
            id="new-workspace-name"
            dir={name ? 'auto' : undefined}
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            autoFocus
          />
        </div>
        <div className="flex justify-end">
          <Button type="submit" disabled={create.isPending || name.trim() === ''}>
            {t('create')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
