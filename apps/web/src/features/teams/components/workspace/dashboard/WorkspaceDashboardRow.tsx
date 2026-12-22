import type { ReactNode } from 'react';
import Link from 'next/link';

export default function WorkspaceDashboardRow({
  icon,
  name,
  detail,
  value,
  href,
}: {
  icon?: ReactNode;
  name: string;
  detail?: string;
  value: string;
  href?: string;
}) {
  return (
    <li className="flex items-center gap-3 border-b border-border/60 py-2.5 text-sm">
      {icon}
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">
          {href ? (
            <Link href={href} className="hover:underline">
              <bdi>{name}</bdi>
            </Link>
          ) : (
            <bdi>{name}</bdi>
          )}
        </p>
        {detail && (
          <p className="truncate text-xs text-muted-foreground">
            <bdi>{detail}</bdi>
          </p>
        )}
      </div>
      <span className="shrink-0 text-muted-foreground tabular-nums">{value}</span>
    </li>
  );
}
