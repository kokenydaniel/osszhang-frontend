'use client';

import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { HELP } from '@/config/help';
import type { BudgetSettings, HouseholdCurrency } from '@/settings/budget';
import { NativeSelect } from '@/components/ui/native-select';

export function BudgetSettingsEditor({
  value,
  onChange,
}: {
  value: BudgetSettings;
  onChange: (next: BudgetSettings) => void;
}) {
  return (
    <div className="space-y-6">
      <FormField
        label="Alapértelmezett pénznem"
        info="Új költségvetési tételnél, és ajánlott alapként a megtakarításoknál is. A mentett tételek saját pénznemben maradnak; az összesítők forintra váltanak élő árfolyamon."
      >
        <NativeSelect
         
          value={value.default_currency}
          onChange={(e) =>
            onChange({ ...value, default_currency: e.target.value as HouseholdCurrency })
          }
        >
          <option value="HUF">HUF (forint)</option>
          <option value="EUR">EUR (euró)</option>
          <option value="USD">USD (dollár)</option>
        </NativeSelect>
      </FormField>

      <FormField label="Havi klónozás alapértelmezése" info={HELP.budget?.cloneMonth}>
        <NativeSelect
         
          value={value.clone_mode}
          onChange={(e) =>
            onChange({ ...value, clone_mode: e.target.value as BudgetSettings['clone_mode'] })
          }
        >
          <option value="all">Minden tétel az előző hónapból</option>
          <option value="budget_only">Csak keretes tételek</option>
          <option value="fixed_recurring">Keretes, nem tartalék tételek</option>
        </NativeSelect>
      </FormField>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E6E3F2] bg-white px-4 py-3 [&>*:first-child]:min-w-0 [&>*:first-child]:flex-1">
        <div>
          <p className="text-sm font-medium text-[#211D33]">Kimaradt bevétel figyelmeztetés</p>
          <p className="text-xs text-[#6E6A82] mt-0.5">
            Dashboardon és a költségvetésben jelzi, ha elmaradt a várható bevétel.
          </p>
        </div>
        <Switch
          checked={value.missed_income_enabled}
          onCheckedChange={(checked) => onChange({ ...value, missed_income_enabled: checked })}
          aria-label="Kimaradt bevétel"
        />
      </div>

      {value.missed_income_enabled ? (
        <FormField
          label="Türelmi napok esedékesség után"
          info="Ennyi napot várunk az esedékesség után, mielőtt „kimaradt” figyelmeztetést mutatunk."
        >
          <Input
            type="number"
            min={0}
            max={60}
            value={value.missed_income_grace_days}
            onChange={(e) =>
              onChange({
                ...value,
                missed_income_grace_days: Math.max(0, Math.min(60, Number(e.target.value) || 0)),
              })
            }
          />
        </FormField>
      ) : null}
    </div>
  );
}
