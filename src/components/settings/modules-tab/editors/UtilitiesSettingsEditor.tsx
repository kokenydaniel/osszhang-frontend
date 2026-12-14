'use client';

import { Switch } from '@/components/ui/switch';
import { FormField } from '@/components/ui/FormField';
import { formatDisplayName } from '@/utils/person-name';
import type { UtilitiesSettings } from '@/settings/utilities';
import type { UserProfile } from '@/types';
import { NativeSelect } from '@/components/ui/native-select';

export function UtilitiesSettingsEditor({
  value,
  onChange,
  members,
}: {
  value: UtilitiesSettings;
  onChange: (next: UtilitiesSettings) => void;
  members: UserProfile[];
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E6E3F2] bg-white px-4 py-3 [&>*:first-child]:min-w-0 [&>*:first-child]:flex-1">
        <div>
          <p className="text-sm font-medium text-[#211D33]">Előző hónap sablonjainak másolása</p>
          <p className="text-xs text-[#6E6A82] mt-0.5">Új hónapnál alapból másolja a rezsi sablon tételeket.</p>
        </div>
        <Switch
          checked={value.clone_from_previous_month}
          onCheckedChange={(checked) => onChange({ ...value, clone_from_previous_month: checked })}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E6E3F2] bg-white px-4 py-3 [&>*:first-child]:min-w-0 [&>*:first-child]:flex-1">
        <div>
          <p className="text-sm font-medium text-[#211D33]">Elszámolás javaslat</p>
          <p className="text-xs text-[#6E6A82] mt-0.5">Havi elszámolásnál automatikus javaslat megjelenítése.</p>
        </div>
        <Switch
          checked={value.settlement_auto_suggest}
          onCheckedChange={(checked) => onChange({ ...value, settlement_auto_suggest: checked })}
        />
      </div>

      <FormField label="Alap fizető" info="Új rezsi tételnél előre kiválasztott háztartási tag.">
        <NativeSelect
          value={value.default_payer_user_id ?? ''}
          onChange={(e) =>
            onChange({
              ...value,
              default_payer_user_id: e.target.value ? Number(e.target.value) : null,
            })
          }
        >
          <option value="">Nincs alapértelmezés</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {formatDisplayName(m.first_name, m.last_name)}
            </option>
          ))}
        </NativeSelect>
      </FormField>
    </div>
  );
}
