import { t } from 'elysia';
import { pageQueryFields, pageResponse } from '#shared/pagination';

export const auditLogQuery = t.Object({
  search: t.Optional(
    t.String({ description: 'Matches who did it, the action, where and what it changed.' }),
  ),
  ...pageQueryFields,
});

export const AuditLogPageResponse = pageResponse(
  t.Object({
    id: t.Number(),
    actorName: t.String(),
    action: t.String(),
    place: t.Nullable(t.String()),
    item: t.Nullable(t.String()),
    createdAt: t.String(),
  }),
);
