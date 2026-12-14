'use client';

import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { HELP } from '@/config/help';
import { metersCalculations } from '@/calculations/meters';
import type { MetersSettings, MeterTemplate } from '@/settings/meters';
import { NativeSelect } from '@/components/ui/native-select';
import { ModalFormFooter } from '@/components/design/ModalFormFooter';

type NewMeterFormValues = {
  name: string;
  unit: string;
  location: string;
};

type MetersNewMeterModalProps = {
  open: boolean;
  metersSettings: MetersSettings;
  onClose: () => void;
  onCreate: (values: NewMeterFormValues) => Promise<void>;
};

export function MetersNewMeterModal({ open, metersSettings, onClose, onCreate }: MetersNewMeterModalProps) {
  const form = useForm<NewMeterFormValues>({
    defaultValues: {
      name: '',
      unit: metersSettings.units[0] ?? 'kWh',
      location: metersSettings.default_location ?? '',
    },
  });

  useEffect(() => {
    if (!open) return;
    form.reset({
      name: '',
      unit: metersSettings.units[0] ?? 'kWh',
      location: metersSettings.default_location ?? '',
    });
  }, [open, metersSettings, form]);

  const applyTemplate = (template: MeterTemplate) => {
    form.setValue('name', template.name);
    form.setValue('unit', template.unit);
    form.setValue('location', template.location ?? metersSettings.default_location ?? '');
  };

  const locationOptions = metersCalculations.locationOptionsFromGroups(
    metersSettings.location_groups,
    metersSettings.default_location,
  );

  const submit = form.handleSubmit(async (values) => {
    try {
      await onCreate(values);
      onClose();
    } catch {
      form.setError('root', { message: 'A közműóra mentése nem sikerült.' });
    }
  });

  const { register, formState } = form;

  return (
    <Modal isOpen={open} onClose={onClose} title="Új közműóra hozzáadása">
      <form onSubmit={submit} className="flex flex-col gap-4">
        {formState.errors.root?.message ? (
          <p className="text-sm text-destructive">{formState.errors.root.message}</p>
        ) : null}

        {metersSettings.templates.length > 0 ? (
          <div className="space-y-2">
            <FieldLabel info="Sablonok a Beállítások → Modulok → Közműórák alól">Gyors sablon</FieldLabel>
            <div className="flex flex-wrap gap-2">
              {metersSettings.templates.map((template) => (
                <Button
                  key={`${template.name}-${template.unit}`}
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => applyTemplate(template)}
                  className="min-h-11 flex-1 sm:flex-none"
                  aria-label={`Sablon használata: ${template.name}`}
                >
                  {template.name}
                </Button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="space-y-1.5">
          <FieldLabel info={HELP.meters.newMeterName}>Megnevezés</FieldLabel>
          <Input
            placeholder="pl. Villanyóra, Vízóra (Nappali)"
            aria-label="Közműóra megnevezése"
            className="max-md:h-11"
            {...register('name', { required: true })}
          />
        </div>

        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <FieldLabel info={HELP.meters.newMeterUnit}>Mértékegység</FieldLabel>
            <NativeSelect
              aria-label="Mértékegység"
              {...register('unit')}
            >
              {metersSettings.units.map((unit) => (
                <option key={unit} value={unit}>
                  {unit.trim().toLowerCase() === 'm3' ? 'm³' : unit}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <FieldLabel info={HELP.meters.newMeterLocation}>Helyszín</FieldLabel>
            {locationOptions.length > 1 ? (
              <NativeSelect
                aria-label="Helyszín"
                {...register('location', { required: true })}
              >
                {locationOptions.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </NativeSelect>
            ) : (
              <Input aria-label="Helyszín" className="max-md:h-11" {...register('location', { required: true })} />
            )}
          </div>
        </div>

        <ModalFormFooter
          onCancel={onClose}
          submitLabel="Közműóra létrehozása"
          loading={formState.isSubmitting}
        />
      </form>
    </Modal>
  );
}
