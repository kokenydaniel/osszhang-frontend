'use client';

import type { UseFormReturn } from 'react-hook-form';
import { ModalFormFooter } from '@/components/design';
import { Input } from '@/components/ui/input';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { FormField } from '@/components/ui/FormField';
import { MonthPicker } from '@/components/ui/MonthPicker';
import { MiniSwitch } from '@/components/design';
import { HELP } from '@/config/help';

export type DebtFormValues = {
  name: string;
  targetAmount: string;
  paidAmount: string;
  annualInterestRate: string;
  minimumPayment: string;
  dueDay: string;
  budgetSyncEnabled: boolean;
  budgetStartMonth: string;
};

type DebtFormProps = {
  form: UseFormReturn<DebtFormValues>;
  isEdit: boolean;
  onCancel: () => void;
  onSubmit: ReturnType<UseFormReturn<DebtFormValues>['handleSubmit']>;
  typeTemplates?: Array<{ label: string; default_interest_rate_annual: number }>;
};

export function DebtForm({
  form,
  isEdit,
  onCancel,
  onSubmit,
  typeTemplates = [],
}: DebtFormProps) {
  const {
    register,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = form;

  const budgetSyncEnabled = watch('budgetSyncEnabled');
  const minimumPayment = watch('minimumPayment');

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {errors.root?.message ? (
        <p className="text-sm text-destructive">{errors.root.message}</p>
      ) : null}
      <div className="space-y-1.5">
        <FieldLabel info={HELP.debts.name}>Megnevezés</FieldLabel>
        <Input
          placeholder="pl. Lakáshitel, Autóhitel, Hitelkártya"
          aria-label="Megnevezés"
          className="max-md:h-11"
          {...register('name', { required: 'Kötelező mező' })}
        />
        {errors.name ? <p className="text-xs text-destructive">{errors.name.message}</p> : null}
        {!isEdit && typeTemplates.length > 0 ? (
          <div className="flex gap-1.5 overflow-x-auto pb-1 pt-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {typeTemplates.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                aria-label={`Sablon használata: ${tpl.label}`}
                className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border border-[#D9E2EF] bg-white px-[13px] py-1.5 text-[13px] font-bold text-[#13233B] transition-colors hover:bg-[#EEF4FB] sm:min-h-0"
                onClick={() => {
                  setValue('name', tpl.label);
                  if (tpl.default_interest_rate_annual > 0) {
                    setValue('annualInterestRate', String(tpl.default_interest_rate_annual));
                  }
                }}
              >
                {tpl.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <FieldLabel info={HELP.debts.targetAmount}>Eredeti összeg (Ft)</FieldLabel>
          <Input
            type="number"
            inputMode="decimal"
            placeholder="0"
            aria-label="Eredeti összeg forintban"
            className="max-md:h-11"
            {...register('targetAmount', { required: 'Kötelező mező' })}
          />
        </div>
        <div className="space-y-1.5">
          <FieldLabel info={HELP.debts.paidAmount}>Eddig törlesztve (Ft)</FieldLabel>
          <Input
            type="number"
            inputMode="decimal"
            placeholder="0"
            aria-label="Eddig törlesztve forintban"
            className="max-md:h-11"
            {...register('paidAmount')}
          />
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
        <FormField
          label="Éves kamat (%)"
          info={HELP.debts.interestRate}
          hint="A lejárat számításához kell — THM-hez közeli érték."
        >
          <Input type="number" inputMode="decimal" step="0.01" placeholder="pl. 7,5" aria-label="Éves kamat százalékban" className="max-md:h-11" {...register('annualInterestRate')} />
        </FormField>
        <FormField
          label="Havi részlet (Ft)"
          info={HELP.debts.minimumPayment}
          hint="A bank által előírt havi törlesztő — ha kisebb a kamatnál, a tartozás nem csökken."
        >
          <Input type="number" inputMode="decimal" placeholder="0" aria-label="Havi részlet forintban" className="max-md:h-11" {...register('minimumPayment')} />
        </FormField>
        <FormField label="Esedékesség napja" info={HELP.debts.dueDay}>
          <Input type="number" inputMode="numeric" min={1} max={31} placeholder="1-31" aria-label="Esedékesség napja" className="max-md:h-11" {...register('dueDay')} />
        </FormField>
      </div>

      <div className="space-y-3 rounded-[10px] border border-[#D9E2EF] bg-[#F7F9FC] p-4">
        <MiniSwitch
          checked={budgetSyncEnabled}
          onChange={(checked) => setValue('budgetSyncEnabled', checked)}
          label="Tervezett részletsor a költségvetésben"
          title="A még fizetendő havi részlet tervezett sorként látszik a költségvetésben; a rögzített befizetés enélkül is megjelenik"
          disabled={!minimumPayment}
        />
        {budgetSyncEnabled && minimumPayment ? (
          <FormField label="Szinkron indulása (hónap)" hint="Ettől a hónaptól jelenik meg a tervezett részletsor.">
            <MonthPicker
              value={watch('budgetStartMonth')}
              onChange={(value) => setValue('budgetStartMonth', value, { shouldDirty: true, shouldValidate: true })}
            />
          </FormField>
        ) : null}
      </div>

      <ModalFormFooter
        onCancel={onCancel}
        submitLabel={isEdit ? 'Mentés' : 'Létrehozás'}
        loading={isSubmitting}
      />
    </form>
  );
}
