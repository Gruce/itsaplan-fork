import { and, desc, eq, ilike, isNull, or } from 'drizzle-orm';
import { db } from '@repo/db';
import { auditEvent } from '@repo/db/schema';
import { likePattern, iso } from '#shared/lib';

export type NewAuditEvent = Omit<typeof auditEvent.$inferInsert, 'id' | 'createdAt'>;

export async function recordAuditEvent(event: NewAuditEvent): Promise<void> {
  await db.insert(auditEvent).values(event);
}

// The events of a workspace, or with null those of the instance, newest first.
export async function listAuditEvents(
  workspaceId: number | null,
  { search, limit, offset }: { search?: string; limit: number; offset: number },
) {
  const pattern = search?.trim() ? likePattern(search.trim()) : null;
  const where = and(
    workspaceId === null ? isNull(auditEvent.workspaceId) : eq(auditEvent.workspaceId, workspaceId),
    pattern
      ? or(
          ilike(auditEvent.actorName, pattern),
          ilike(auditEvent.action, pattern),
          ilike(auditEvent.place, pattern),
          ilike(auditEvent.item, pattern),
        )
      : undefined,
  );
  const [rows, total] = await Promise.all([
    db
      .select()
      .from(auditEvent)
      .where(where)
      .orderBy(desc(auditEvent.id))
      .limit(limit)
      .offset(offset),
    db.$count(auditEvent, where),
  ]);
  const items = rows.map(({ id, actorName, action, place, item, createdAt }) => ({
    id,
    actorName,
    action,
    place,
    item,
    createdAt: iso(createdAt),
  }));
  return { items, total };
}
