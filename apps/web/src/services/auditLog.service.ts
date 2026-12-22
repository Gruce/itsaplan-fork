import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { listAuditEvents } from '@/lib/api/endpoints/auditLog';
import type { PageParams } from '@/lib/api/core/paging';
import { qk } from '@/services/queryKeys';

export function useAuditLogQuery(workspaceId: number | null, params: PageParams, search: string) {
  return useQuery({
    queryKey: qk.auditLog(workspaceId, params, search),
    queryFn: () => listAuditEvents(workspaceId, params, search),
    placeholderData: keepPreviousData,
    // The page has no live updates, so opening it reads the log again.
    staleTime: 0,
  });
}
