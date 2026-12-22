import { Elysia } from 'elysia';
import { requireGod } from '#shared/access';
import { authContext } from '#shared/auth-context';
import { guards } from '#shared/guards';
import { paginate } from '#shared/pagination';
import { accessErrors, commonErrors, errors } from '#shared/responses';
import { workspaceParams } from '#modules/workspaces/model';
import { AuditLogPageResponse, auditLogQuery } from './model';
import { listAuditEvents } from './service';

export const auditLogRoutes = new Elysia({ name: 'audit-log', detail: { tags: ['Audit log'] } })
  .use(authContext)
  .use(guards)

  .get(
    '/workspaces/:workspaceId/audit-log',
    ({ params, query }) =>
      paginate(query, (window) =>
        listAuditEvents(params.workspaceId, { search: query.search, ...window }),
      ),
    {
      workspaceManager: true,
      params: workspaceParams,
      query: auditLogQuery,
      response: { 200: AuditLogPageResponse, ...commonErrors },
      detail: {
        summary: "List a workspace's audit log",
        description:
          'The changes people and agents made in a workspace, its teams and projects, newest ' +
          'first. Only its owner and admins read it.',
      },
    },
  )

  .get(
    '/god/audit-log',
    ({ query, user }) => {
      requireGod(user);
      return paginate(query, (window) =>
        listAuditEvents(null, { search: query.search, ...window }),
      );
    },
    {
      query: auditLogQuery,
      response: { 200: AuditLogPageResponse, ...accessErrors, ...errors(400) },
      detail: {
        summary: "List the instance's audit log",
        description:
          'The changes made to the instance in god mode, newest first. A change inside a ' +
          'workspace is in the log of that workspace.',
      },
    },
  );
