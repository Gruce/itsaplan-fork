'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { usePaging } from '@/hooks/usePaging';
import { useAuditLogQuery } from '@/services/auditLog.service';
import ListPager from '@/components/common/ListPager';
import SearchInput from '@/components/common/SearchInput';
import ListSkeleton from '@/components/common/skeleton/ListSkeleton';
import AuditLogTable from './AuditLogTable';

// The log of a workspace, or with null the one of the instance.
export default function AuditLog({ workspaceId }: { workspaceId: number | null }) {
  const t = useTranslations('teams.workspace.auditLog');
  const [search, setSearch] = useState('');
  const paging = usePaging(25);
  const debouncedSearch = useDebouncedValue(search.trim(), 300);
  const { data, isPending } = useAuditLogQuery(workspaceId, paging.params, debouncedSearch);

  let content = <ListSkeleton rows={6} rowClassName="h-12" />;
  if (data?.total === 0) {
    content = <p className="text-sm text-muted-foreground">{t('empty')}</p>;
  } else if (data) {
    content = (
      <>
        <AuditLogTable events={data.items} />
        <ListPager paging={paging} total={data.total} />
      </>
    );
  } else if (!isPending) {
    return null;
  }

  return (
    <div className="space-y-4">
      <SearchInput
        value={search}
        onChange={(value) => {
          setSearch(value);
          paging.reset();
        }}
        placeholder={t('search')}
        className="max-w-md min-w-[240px]"
      />
      {content}
    </div>
  );
}
