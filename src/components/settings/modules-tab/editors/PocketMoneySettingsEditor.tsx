'use client';

import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/FormField';
import type { PocketMoneySettings } from '@/settings/pocket-money';
import { NativeSelect } from '@/components/ui/native-select';

export function PocketMoneySettingsEditor({
  value,
  onChange,
}: {
  value: PocketMoneySettings;
  onChange: (next: PocketMoneySettings) => void;
}) {
  return (
    <div className="space-y-4">
      <FormField label="Alapértelmezett pénznem">
        <NativeSelect
          value={value.default_currency}
          onChange={(e) => onChange({ ...value, default_currency: e.target.value })}
        >
          {value.currencies.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      <FormField
        label="Támogatott pénznemek"
        hint="Vesszővel elválasztva, pl. HUF, EUR"
      >
        <Input
          value={value.currencies.join(', ')}
          onChange={(e) => {
            const currencies = e.target.value
              .split(',')
              .map((c) => c.trim().toUpperCase())
              .filter(Boolean);
            onChange({
              ...value,
              currencies: currencies.length > 0 ? currencies : value.currencies,
            });
          }}
        />
      </FormField>
    </div>
  );
}
