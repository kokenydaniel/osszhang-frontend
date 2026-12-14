'use client';

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { Modal } from '@/components/ui/Modal';
import { DatePicker } from '@/components/ui/DatePicker';
import { Input } from '@/components/ui/input';
import { ToggleOptionCard } from '@/components/ui/toggle-option-card';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { HELP } from '@/config/help';
import { today } from '@/utils/dates';
import { Replace, ClipboardCheck } from 'lucide-react';
import type { Meter, MeterReading } from '@/types';
import { NativeSelect } from '@/components/ui/native-select';
import { ModalFormFooter } from '@/components/design/ModalFormFooter';

type ReadingFormValues = {
  meterId: number;
  date: string;
  value: string;
  isReset: boolean;
  isOfficial: boolean;
};

export type MetersReadingModalTarget =
  | null
  | { mode: 'create'; meter: Meter }
  | { mode: 'edit'; meter: Meter; reading: MeterReading };

type MetersReadingModalProps = {
  open: boolean;
  target: MetersReadingModalTarget;
  meters: Meter[];
  onClose: () => void;
  onSave: (
    meterId: number,
    values: Omit<ReadingFormValues, 'meterId'>,
    editingReadingId: number | null,
  ) => Promise<void>;
};

export function MetersReadingModal({ open, target, meters, onClose, onSave }: MetersReadingModalProps) {
  const isEdit = target?.mode === 'edit';

  const form = useForm<ReadingFormValues>({
    defaultValues: {
      meterId: 0,
      date: today(),
      value: '',
      isReset: false,
      isOfficial: false,
    },
  });

  const { register, watch, setValue, handleSubmit, reset, formState } = form;
  const isReset = watch('isReset');
  const isOfficial = watch('isOfficial');

  useEffect(() => {
    if (!open || !target) return;
    if (target.mode === 'edit') {
      reset({
        meterId: target.meter.id,
        date: target.reading.date,
        value: String(target.reading.value),
        isReset: target.reading.is_reset ?? false,
        isOfficial: target.reading.is_official ?? false,
      });
    } else {
      reset({
        meterId: target.meter.id,
        date: today(),
        value: '',
        isReset: false,
        isOfficial: false,
      });
    }
  }, [open, target, reset]);

  const submit = handleSubmit(async (values) => {
    if (!values.meterId) return;
    try {
      await onSave(
        values.meterId,
        {
          date: values.date,
          value: values.value,
          isReset: values.isReset,
          isOfficial: values.isOfficial,
        },
        isEdit && target?.mode === 'edit' ? target.reading.id : null,
      );
      onClose();
    } catch {
      form.setError('root', { message: 'A leolvasás mentése nem sikerült.' });
    }
  });

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={isEdit ? 'Leolvasás szerkesztése' : 'Leolvasás rögzítése'}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        {formState.errors.root?.message ? (
          <p className="text-sm text-destructive">{formState.errors.root.message}</p>
        ) : null}

        <div className="space-y-1.5">
          <FieldLabel info={HELP.meters.meterSelect}>Melyik közműóra?</FieldLabel>
          <NativeSelect
            aria-label="Közműóra kiválasztása"
            {...register('meterId', { valueAsNumber: true, required: true })}
            disabled={isEdit}
          >
            <option value={0} disabled>
              Válassz közműórát…
            </option>
            {meters.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.location})
              </option>
            ))}
          </NativeSelect>
        </div>

        <div className="space-y-1.5">
          <FieldLabel info={HELP.meters.readingDate}>Dátum</FieldLabel>
          <DatePicker value={watch('date')} onChange={(v) => setValue('date', v)} />
        </div>

        <div className="space-y-1.5">
          <FieldLabel info={HELP.meters.readingValue}>Közműóra állása</FieldLabel>
          <Input
            type="number"
            inputMode="decimal"
            aria-label="Közműóra állása"
            className="max-md:h-11"
            {...register('value', { required: true })}
          />
        </div>

        <div className="flex flex-col gap-2.5">
          <ToggleOptionCard
            checked={isReset}
            onCheckedChange={(v) => setValue('isReset', v)}
            icon={Replace}
            title="Óracsere történt"
            description="Új mérő került felszerelésre; a fogyasztás ettől a ponttól újraszámolódik."
            iconClassName="bg-[#FDEBEC] text-[#B42332]"
            activeClassName="border-[#B42332] bg-[#FDEBEC]/60 ring-[#B42332]/20"
          />
          <ToggleOptionCard
            checked={isOfficial}
            onCheckedChange={(v) => setValue('isOfficial', v)}
            icon={ClipboardCheck}
            title="Szolgáltató leolvasta"
            description="A szolgáltató kint járt és helyszínen leolvasta az órát — nem saját rögzítés."
            iconClassName="bg-[#E7F6EE] text-[#177A4C]"
            activeClassName="border-[#177A4C] bg-[#E7F6EE]/60 ring-[#177A4C]/20"
          />
        </div>

        <ModalFormFooter onCancel={onClose} loading={formState.isSubmitting} />
      </form>
    </Modal>
  );
}
