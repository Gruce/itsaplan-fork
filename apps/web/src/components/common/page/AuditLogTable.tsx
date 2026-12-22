'use client';

import { useTranslations } from 'next-intl';
import type { AuditEvent } from '@/lib/api/endpoints/auditLog';
import { formatDateTime } from '@/utils/dates';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const COLUMNS = ['time', 'actor', 'action', 'where'] as const;

export default function AuditLogTable({ events }: { events: AuditEvent[] }) {
  const t = useTranslations('sections.previews.auditLog.columns');

  return (
    <div className="overflow-x-auto">
      <Table className="min-w-[760px] table-fixed">
        <colgroup>
          <col className="w-[18%]" />
          <col className="w-[20%]" />
          <col className="w-[40%]" />
          <col className="w-[22%]" />
        </colgroup>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {COLUMNS.map((column) => (
              <TableHead key={column} className="text-xs font-medium text-muted-foreground">
                {t(column)}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {events.map((event) => (
            <TableRow key={event.id}>
              <TableCell className="text-muted-foreground">
                {formatDateTime(event.createdAt)}
              </TableCell>
              <TableCell className="truncate">
                <bdi>{event.actorName}</bdi>
              </TableCell>
              <TableCell>
                <p className="truncate">
                  <bdi>{event.action}</bdi>
                </p>
                {event.item && (
                  <p className="truncate text-xs text-muted-foreground">
                    <bdi>{event.item}</bdi>
                  </p>
                )}
              </TableCell>
              <TableCell className="truncate">
                <bdi>{event.place}</bdi>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
