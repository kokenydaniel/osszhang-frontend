'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Trash2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/FormField';
import { NativeSelect } from '@/components/ui/native-select';
import { ModalFormFooter } from '@/components/design/ModalFormFooter';
import { utilitiesClient } from '@/lib/api-client';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { StatusCodes } from '@/types/api';
import { formatHUF } from '@/utils';
import { formatDate } from '@/utils/dates';
import {
  UTILITY_SERVICE_DEFAULT_UNITS,
  UTILITY_SERVICE_LABELS,
  UTILITY_SERVICE_TYPES,
} from '@/calculations/utility-services';
import type { Meter } from '@/types/meters';
import type { UtilityBill, UtilityService, UtilityServiceType } from '@/types/utilities';

interface ServiceFormValues {
  name: string;
  serviceType: UtilityServiceType;
  propertyLabel: string;
  providerName: string;
  contractType: string;
  settlementMode: string;
  tariffName: string;
  unit: string;
  advanceAmount: string;
  baseFee: string;
  discountedLimit: string;
  discountedUnitPrice: string;
  overLimitUnitPrice: string;
  weatherLocationLabel: string;
  weatherLatitude: string;
  weatherLongitude: string;
  occupants: string;
}

interface ServiceEditorModalProps {
  open: boolean;
  /** Existing service, or null to create/link a new one. */
  service: UtilityService | null;
  initialType: UtilityServiceType;
  initialName?: string;
  initialPropertyLabel?: string | null;
  meters: Meter[];
  bills: UtilityBill[];
  preselectedMeterIds: number[];
  preselectedBillIds: number[];
  onClose: () => void;
  onSaved: (service: UtilityService) => void;
  onDeleted: (serviceId: number) => void;
}

const toText = (value: number | null | undefined): string => (value == null ? '' : String(value));
const toNumber = (value: string): number | null => {
  const parsed = Number(value.replace(',', '.'));
  return value.trim() !== '' && Number.isFinite(parsed) ? parsed : null;
};

export function ServiceEditorModal({
  open,
  service,
  initialType,
  initialName,
  initialPropertyLabel,
  meters,
  bills,
  preselectedMeterIds,
  preselectedBillIds,
  onClose,
  onSaved,
  onDeleted,
}: ServiceEditorModalProps) {
  const { addNotification } = useNotificationStore();
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [meterIds, setMeterIds] = useState<number[]>(service?.meterIds ?? preselectedMeterIds);
  const [billIds, setBillIds] = useState<number[]>(service?.billIds ?? preselectedBillIds);
  const form = useForm<ServiceFormValues>({
    defaultValues: {
      name: service?.name ?? initialName ?? UTILITY_SERVICE_LABELS[initialType],
      serviceType: service?.serviceType ?? initialType,
      propertyLabel: service?.propertyLabel ?? initialPropertyLabel ?? '',
      providerName: service?.providerName ?? '',
      contractType: service?.contractType ?? '',
      settlementMode: service?.settlementMode ?? '',
      tariffName: service?.tariffName ?? '',
      unit: service?.unit ?? UTILITY_SERVICE_DEFAULT_UNITS[initialType],
      advanceAmount: toText(service?.advanceAmount),
      baseFee: toText(service?.baseFee),
      discountedLimit: toText(service?.discountedLimit),
      discountedUnitPrice: toText(service?.discountedUnitPrice),
      overLimitUnitPrice: toText(service?.overLimitUnitPrice),
      weatherLocationLabel: service?.weatherLocationLabel ?? '',
      weatherLatitude: toText(service?.weatherLatitude),
      weatherLongitude: toText(service?.weatherLongitude),
      occupants: toText(service?.occupants),
    },
  });

  const toggle = (list: number[], id: number, setList: (next: number[]) => void) =>
    setList(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);

  const onSubmit = async (values: ServiceFormValues) => {
    setSaving(true);
    const payload = {
      name: values.name.trim(),
      serviceType: values.serviceType,
      propertyLabel: values.propertyLabel.trim() || null,
      providerName: values.providerName.trim() || null,
      contractType: values.contractType.trim() || null,
      settlementMode: values.settlementMode || null,
      tariffName: values.tariffName.trim() || null,
      unit: values.unit.trim() || null,
      currency: 'HUF',
      advanceAmount: toNumber(values.advanceAmount),
      baseFee: toNumber(values.baseFee),
      discountedLimit: toNumber(values.discountedLimit),
      discountedUnitPrice: toNumber(values.discountedUnitPrice),
      overLimitUnitPrice: toNumber(values.overLimitUnitPrice),
      weatherLocationLabel: values.weatherLocationLabel.trim() || null,
      weatherLatitude: toNumber(values.weatherLatitude),
      weatherLongitude: toNumber(values.weatherLongitude),
      occupants: toNumber(values.occupants),
      meterIds,
      billIds,
    };
    try {
      const res = service
        ? await utilitiesClient.updateService(service.id, payload)
        : await utilitiesClient.createService(payload);
      if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
        throw new Error('save failed');
      }
      addNotification(
        service ? 'Szolgáltatás frissítve.' : 'Szolgáltatás létrehozva és összekötve.',
        'success',
      );
      onSaved({ ...res[1], meterIds: res[1].meterIds ?? meterIds, billIds: res[1].billIds ?? billIds });
      onClose();
    } catch {
      addNotification('A szolgáltatás mentése nem sikerült.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!service) return;
    setSaving(true);
    try {
      const res = await utilitiesClient.deleteService(service.id);
      if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http204)) {
        throw new Error('delete failed');
      }
      addNotification('Szolgáltatás törölve. A számlák és órák megmaradtak.', 'success');
      onDeleted(service.id);
      onClose();
    } catch {
      addNotification('A szolgáltatás törlése nem sikerült.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const textField = (key: keyof ServiceFormValues, label: string, type: string = 'text') => (
    <FormField label={label}>
      <Input
        type={type}
        inputMode={type === 'number' ? 'decimal' : undefined}
        aria-label={label}
        className="min-h-11"
        {...form.register(key)}
      />
    </FormField>
  );

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={service ? 'Szolgáltatás és összekötés' : 'Új szolgáltatás / összekötés'}
      size="lg"
    >
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
        <p className="text-sm leading-relaxed text-[#43546E]">
          Egy szolgáltatás egy szerződést köt össze a hozzá tartozó órákkal és számlákkal.
          Több ingatlanhoz vagy szerződéshez külön szolgáltatás hozható létre. A kézi rögzítés
          összekötés nélkül is mindig elérhető.
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {textField('name', 'Szolgáltatás neve')}
          <FormField label="Típus">
            <NativeSelect aria-label="Szolgáltatás típusa" className="min-h-11" {...form.register('serviceType')}>
              {UTILITY_SERVICE_TYPES.map((type) => (
                <option key={type} value={type}>{UTILITY_SERVICE_LABELS[type]}</option>
              ))}
            </NativeSelect>
          </FormField>
          {textField('propertyLabel', 'Ingatlan (pl. Otthon, Nyaraló)')}
          {textField('providerName', 'Szolgáltató neve (saját rögzítés)')}
          {textField('contractType', 'Szerződés típusa')}
          <FormField label="Elszámolási mód">
            <NativeSelect aria-label="Elszámolási mód" className="min-h-11" {...form.register('settlementMode')}>
              <option value="">Nincs megadva</option>
              <option value="actual">Tényleges fogyasztás</option>
              <option value="advance">Átalány / részszámla</option>
              <option value="szaldo">Szaldó (napelem)</option>
              <option value="brutto">Bruttó (napelem)</option>
            </NativeSelect>
          </FormField>
          {textField('tariffName', 'Tarifa neve')}
          {textField('unit', 'Mértékegység')}
          {textField('advanceAmount', 'Átalány (Ft)', 'number')}
          {textField('baseFee', 'Alapdíj (Ft)', 'number')}
          {textField('discountedLimit', 'Kedvezményes keret', 'number')}
          {textField('discountedUnitPrice', 'Kedvezményes egységár (Ft)', 'number')}
          {textField('overLimitUnitPrice', 'Keret feletti egységár (Ft)', 'number')}
          {textField('occupants', 'Lakók száma', 'number')}
        </div>

        <fieldset className="min-w-0">
          <legend className="text-sm font-semibold text-[#13233B]">Időjárási hely (durva)</legend>
          <p className="mt-1 text-[13px] leading-relaxed text-[#5A6B84]">
            Csak a település vagy környék kell az időjárás-korrigált összehasonlításhoz,
            pontos cím nem.
          </p>
          <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {textField('weatherLocationLabel', 'Település / környék')}
            {textField('weatherLatitude', 'Szélesség (opcionális)', 'number')}
            {textField('weatherLongitude', 'Hosszúság (opcionális)', 'number')}
          </div>
        </fieldset>

        <fieldset className="min-w-0">
          <legend className="text-sm font-semibold text-[#13233B]">Hozzákötött órák</legend>
          {meters.length === 0 ? (
            <p className="mt-1 text-[13px] text-[#5A6B84]">Még nincs óra rögzítve.</p>
          ) : (
            <ul className="mt-2 flex flex-col divide-y divide-[#E8EEF6]">
              {meters.map((meter) => (
                <li key={meter.id}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5 text-sm text-[#13233B]">
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0 accent-[#125E9F]"
                      checked={meterIds.includes(meter.id)}
                      onChange={() => toggle(meterIds, meter.id, setMeterIds)}
                    />
                    <span className="min-w-0 flex-1 break-words">
                      {meter.name}
                      <span className="text-[#5A6B84]"> · {meter.location || 'nincs helyszín'} · {meter.unit}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        <details className="min-w-0">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-[#125E9F]">
            Hozzákötött számlák ({billIds.length})
          </summary>
          {bills.length === 0 ? (
            <p className="text-[13px] text-[#5A6B84]">Még nincs számla rögzítve.</p>
          ) : (
            <ul className="flex max-h-64 flex-col divide-y divide-[#E8EEF6] overflow-y-auto">
              {[...bills].sort((a, b) => b.dueDate.localeCompare(a.dueDate)).map((bill) => (
                <li key={bill.id}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1.5 text-sm text-[#13233B]">
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0 accent-[#125E9F]"
                      checked={billIds.includes(bill.id)}
                      onChange={() => toggle(billIds, bill.id, setBillIds)}
                    />
                    <span className="min-w-0 flex-1 break-words">
                      {bill.type}
                      <span className="text-[#5A6B84]"> · {formatDate(bill.dueDate)}</span>
                    </span>
                    <b className="shrink-0 whitespace-nowrap tabular-nums">{formatHUF(bill.total)}</b>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </details>

        {service ? (
          confirmingDelete ? (
            <div className="rounded-[12px] border border-[#F0C4C9] bg-[#FDECEC] p-3.5" role="alert">
              <p className="text-sm leading-relaxed text-[#7A1F2B]">
                Biztosan törlöd a(z) „{service.name}” szolgáltatást? A számlák és órák nem
                törlődnek, csak az összekötés szűnik meg.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" variant="destructive" size="sm" className="min-h-11 font-bold" disabled={saving} onClick={() => void handleDelete()}>
                  <Trash2 size={15} aria-hidden /> Igen, törlöm
                </Button>
                <Button type="button" variant="outline" size="sm" className="min-h-11 font-bold" onClick={() => setConfirmingDelete(false)}>
                  Mégsem
                </Button>
              </div>
            </div>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="min-h-11 self-start font-bold text-destructive hover:bg-destructive/10"
              onClick={() => setConfirmingDelete(true)}
            >
              <Trash2 size={15} aria-hidden /> Szolgáltatás törlése
            </Button>
          )
        ) : null}

        <ModalFormFooter onCancel={onClose} submitLabel="Mentés" loading={saving} />
      </form>
    </Modal>
  );
}
