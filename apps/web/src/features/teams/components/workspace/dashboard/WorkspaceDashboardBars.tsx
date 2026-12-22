import { formatDate } from '@/utils/dates';

export default function WorkspaceDashboardBars({
  days,
  format = String,
}: {
  days: { date: string; value: number }[];
  format?: (value: number) => string;
}) {
  const highest = Math.max(...days.map((day) => day.value), 1);
  return (
    <div dir="ltr" className="flex h-22 items-end gap-[3px] border-b border-border/60">
      {days.map(({ date, value }) => (
        <div
          key={date}
          title={`${formatDate(date)}: ${format(value)}`}
          className="flex h-full flex-1 items-end"
        >
          <div
            className="w-full rounded-t-sm bg-primary/70"
            style={{ height: `${(value / highest) * 100}%` }}
          />
        </div>
      ))}
    </div>
  );
}
