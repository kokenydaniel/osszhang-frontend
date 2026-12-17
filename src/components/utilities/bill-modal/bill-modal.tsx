'use client';

import { useEffect, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { Modal } from '@/components/ui/Modal';
import { DatePicker } from '@/components/ui/DatePicker';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/FormField';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { utilitiesClient } from '@/lib/api-client';
import { utilitiesCalculations } from '@/calculations/utilities';
import { resolveUtilitiesSettings } from '@/settings/utilities';
import { useAuthStore } from '@/stores/useAuthStore';
import { today } from '@/utils/dates';
import { StatusCodes } from '@/types/api';
import type { UtilityBill, UtilitySplitRule } from '@/types';
import { NativeSelect } from '@/components/ui/native-select';
import { ModalFormFooter } from '@/components/design/ModalFormFooter';

interface BillFormValues {
  type: string;
  total: number;
  dueDate: string;
  splitRule: UtilitySplitRule;
  partnerSharePercent: number;
}

type UtilitiesBillModalProps = {
  open: boolean;
  editingBill: UtilityBill | null;
  onClose: () => void;
  onSaved: (bill: UtilityBill) => void;
};

export function UtilitiesBillModal({ open, editingBill, onClose, onSaved }: UtilitiesBillModalProps) {
  const { addNotification } = useNotificationStore();
  const { user } = useAuthStore();
  const [saving, setSaving] = useState(false);

  const utilitySplitEnabled = user?.household?.utility_split_enabled ?? false;
  const utilityLabels = utilitiesCalculations.resolveSplitLabels(user);
  const defaultPartnerSharePercent = resolveUtilitiesSettings(
    user?.household,
  ).partner_share_percent;

  const form = useForm<BillFormValues>({
    defaultValues: {
      type: '',
      total: 0,
      dueDate: today(),
      splitRule: 'shared',
      partnerSharePercent: 50,
    },
  });

  const watchedSplitRule = form.watch('splitRule');
  const watchedPartnerSharePercent = form.watch('partnerSharePercent');
  const partnerPct = Number.isFinite(watchedPartnerSharePercent)
    ? Math.min(100, Math.max(0, watchedPartnerSharePercent))
    : defaultPartnerSharePercent;
  const settlementOptions = utilitiesCalculations.buildSettlementOptions(
    utilityLabels.onHouseholdSide,
    utilityLabels.splitPartnerUser ? utilityLabels.partnerSideLabel : 'Partner',
    utilityLabels.householdSideLabel,
    partnerPct,
  );

  useEffect(() => {
    if (!open) return;
    form.reset({
      type: editingBill?.type ?? '',
      total: editingBill?.total ?? 0,
      dueDate: editingBill?.dueDate ?? today(),
      splitRule: editingBill?.splitRule ?? 'shared',
      partnerSharePercent: editingBill?.partnerSharePercent ?? defaultPartnerSharePercent,
    });
  }, [open, editingBill, form, defaultPartnerSharePercent]);

  const onSubmit = async (formData: BillFormValues) => {
    setSaving(true);
    const payload = utilitiesCalculations.buildBillFormPayload(
      {
        type: formData.type,
        total: String(formData.total),
        dueDate: formData.dueDate,
        splitRule: formData.splitRule,
        partnerSharePercent: formData.partnerSharePercent,
      },
      utilitySplitEnabled,
      editingBill,
    );

    try {
      if (editingBill) {
        const res = await utilitiesClient.update(editingBill.id, payload as Parameters<typeof utilitiesClient.update>[1]);
        if (!res || res[0] !== StatusCodes.Http200) throw new Error('API Error');
        addNotification('Rezsi tétel frissítve.', 'success');
        onSaved(res[1]);
      } else {
        const res = await utilitiesClient.create(payload as Parameters<typeof utilitiesClient.create>[0]);
        if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
          throw new Error('API Error');
        }
        addNotification('Rezsi tétel rögzítve.', 'success');
        onSaved(res[1]);
      }
    } catch {
      addNotification('A mentés nem sikerült. Próbáld újra.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={editingBill ? 'Tétel szerkesztése' : 'Új rezsi tétel'}
    >
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <FormField label="Típus">
          <Input
            placeholder="Pl. Villany, Gáz, Víz"
            aria-label="Típus"
            className="min-h-11"
            {...form.register('type', { required: true })}
          />
        </FormField>

        <FormField label="Összeg (Ft)">
          <Input
            type="number"
            inputMode="decimal"
            placeholder="0"
            aria-label="Összeg forintban"
            className="min-h-11"
            {...form.register('total', { required: true, valueAsNumber: true })}
          />
        </FormField>

        <FormField label="Határidő">
          <Controller
            control={form.control}
            name="dueDate"
            rules={{ required: true }}
            render={({ field }) => (
              <DatePicker value={field.value} onChange={field.onChange} placeholder="Válassz határidőt" />
            )}
          />
        </FormField>

        {utilitySplitEnabled ? (
          <>
            <FormField label="Megosztás módja">
              <NativeSelect
                className="min-h-11"
                aria-label="Megosztás módja"
                {...form.register('splitRule')}
              >
                {settlementOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.title}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            {watchedSplitRule === 'shared' ? (
              <FormField
                label={`${
                  utilityLabels.splitPartnerUser
                    ? utilityLabels.partnerSideLabel
                    : 'Partner'
                } része (%)`}
                info="A közös számlából a partnerre eső százalék. A háztartás része a maradék."
              >
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={100}
                  step={1}
                  aria-label="Partner része százalékban"
                  className="min-h-11"
                  {...form.register('partnerSharePercent', {
                    required: true,
                    valueAsNumber: true,
                    min: 0,
                    max: 100,
                  })}
                />
                <p className="mt-1.5 text-[13px] text-[#5A6B84]">
                  {utilityLabels.householdSideLabel} része: {100 - partnerPct}% ·{' '}
                  {utilityLabels.splitPartnerUser
                    ? utilityLabels.partnerSideLabel
                    : 'Partner'}{' '}
                  része: {partnerPct}%
                </p>
              </FormField>
            ) : null}
          </>
        ) : null}

        <ModalFormFooter
          onCancel={onClose}
          submitLabel={editingBill ? 'Mentés' : 'Rögzítés'}
          loading={saving}
        />
      </form>
    </Modal>
  );
}
