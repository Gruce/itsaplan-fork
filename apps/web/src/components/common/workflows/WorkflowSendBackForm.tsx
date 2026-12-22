import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

export default function WorkflowSendBackForm({
  sending,
  onSend,
  onCancel,
}: {
  sending: boolean;
  onSend: (note: string) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('workflows');
  const tCommon = useTranslations('common');
  const [note, setNote] = useState('');

  return (
    <form
      className="w-full space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (note.trim()) onSend(note.trim());
      }}
    >
      <Textarea
        autoFocus
        dir={note ? 'auto' : undefined}
        aria-label={t('sendBackPlaceholder')}
        placeholder={t('sendBackPlaceholder')}
        maxLength={5000}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <div className="flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          {tCommon('cancel')}
        </Button>
        <Button type="submit" size="sm" disabled={sending || !note.trim()}>
          {t('sendBack')}
        </Button>
      </div>
    </form>
  );
}
