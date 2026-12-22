import { useTranslations } from 'next-intl';
import type { Column } from '@/lib/api/endpoints/columns';
import { colorDot } from '@/components/common/fields/colorDot';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

// `none` is a choice above the columns that names no column, with its value.
export default function SettingsWorkflowColumnField({
  id,
  label,
  columns,
  none,
  value,
  onChange,
}: {
  id: string;
  label: string;
  columns: Column[];
  none?: { value: string; label: string };
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations('workflows');
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder={t('selectColumn')} />
        </SelectTrigger>
        <SelectContent>
          {none && <SelectItem value={none.value}>{none.label}</SelectItem>}
          {columns.map((column) => (
            <SelectItem key={column.id} value={String(column.id)}>
              {colorDot(column.color)}
              {column.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
