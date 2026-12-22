import { request } from '@/lib/api/core/client';
import { pageQuery, type Page, type PageParams } from '@/lib/api/core/paging';

export interface AuditEvent {
  id: number;
  actorName: string;
  action: string;
  place: string | null;
  item: string | null;
  createdAt: string;
}

// The log of a workspace, or with null the one of the instance.
export const listAuditEvents = (workspaceId: number | null, params: PageParams, search: string) => {
  const root = workspaceId === null ? '/god' : `/workspaces/${workspaceId}`;
  return request<Page<AuditEvent>>(`${root}/audit-log${pageQuery(params, { search })}`);
};
