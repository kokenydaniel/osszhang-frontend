'use client';

import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { AlertTriangle, Camera, FileUp, Loader2 } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/FormField';
import { NativeSelect } from '@/components/ui/native-select';
import { ModalFormFooter } from '@/components/design/ModalFormFooter';
import { utilitiesClient } from '@/lib/api-client';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { StatusCodes } from '@/types/api';
import { isUncertainDocumentField, UTILITY_SERVICE_LABELS } from '@/calculations/utility-services';
import type {
  UtilityBill,
  UtilitySplitParticipant,
  UtilityDocumentExtraction,
  UtilityDocumentUsage,
  UtilityServiceType,
} from '@/types/utilities';

interface DocumentFormValues {
  type: string;
  total: string;
  dueDate: string;
  periodStart: string;
  periodEnd: string;
  consumptionQuantity: string;
  consumptionUnit: string;
  tariffName: string;
  settlementMode: string;
  advanceAmount: string;
  baseFee: string;
}

const FIELD_LABELS: Partial<Record<keyof DocumentFormValues, string>> = {
  total: 'Összeg (Ft)',
  dueDate: 'Határidő',
  periodStart: 'Időszak kezdete',
  periodEnd: 'Időszak vége',
  consumptionQuantity: 'Fogyasztás',
  consumptionUnit: 'Fogyasztás egysége',
  tariffName: 'Tarifa neve',
  settlementMode: 'Elszámolási mód',
  advanceAmount: 'Átalány (Ft)',
  baseFee: 'Alapdíj (Ft)',
};

interface DocumentExtractModalProps {
  open: boolean;
  serviceId: number | null;
  serviceType: UtilityServiceType;
  meterId: number | null;
  /** Household default split, snapshotted like a manually created bill. */
  splitParticipants?: UtilitySplitParticipant[] | null;
  onClose: () => void;
  onSaved: (bill: UtilityBill) => void;
}

export function DocumentExtractModal({
  open,
  serviceId,
  serviceType,
  meterId,
  splitParticipants,
  onClose,
  onSaved,
}: DocumentExtractModalProps) {
  const { addNotification } = useNotificationStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [usage, setUsage] = useState<UtilityDocumentUsage | null>(null);
  const [extraction, setExtraction] = useState<UtilityDocumentExtraction | null>(null);
  const [busy, setBusy] = useState<'extract' | 'save' | null>(null);
  const form = useForm<DocumentFormValues>({
    defaultValues: {
      type: UTILITY_SERVICE_LABELS[serviceType],
      total: '',
      dueDate: '',
      periodStart: '',
      periodEnd: '',
      consumptionQuantity: '',
      consumptionUnit: '',
      tariffName: '',
      settlementMode: '',
      advanceAmount: '',
      baseFee: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void utilitiesClient.getDocumentUsage({ silent: true }).then((res) => {
      if (!cancelled && res && res[0] === StatusCodes.Http200) setUsage(res[1]);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy('extract');
    try {
      const res = await utilitiesClient.extractDocument(file);
      if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
        throw new Error('extract failed');
      }
      const result = res[1];
      setExtraction(result);
      setUsage(result.usage);
      const fields = result.fields;
      form.reset({
        type: fields.serviceType ? UTILITY_SERVICE_LABELS[fields.serviceType] : UTILITY_SERVICE_LABELS[serviceType],
        total: fields.total != null ? String(fields.total) : '',
        dueDate: fields.dueDate ?? '',
        periodStart: fields.periodStart ?? '',
        periodEnd: fields.periodEnd ?? '',
        consumptionQuantity: fields.consumptionQuantity != null ? String(fields.consumptionQuantity) : '',
        consumptionUnit: fields.consumptionUnit ?? '',
        tariffName: fields.tariffName ?? '',
        settlementMode: fields.settlementMode ?? '',
        advanceAmount: fields.advanceAmount != null ? String(fields.advanceAmount) : '',
        baseFee: fields.baseFee != null ? String(fields.baseFee) : '',
      });
    } catch {
      addNotification('A dokumentum felismerése nem sikerült. Rögzítheted kézzel is.', 'error');
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const numberOrNull = (value: string): number | null => {
    const parsed = Number(value.replace(',', '.'));
    return value.trim() !== '' && Number.isFinite(parsed) ? parsed : null;
  };

  const onSubmit = async (values: DocumentFormValues) => {
    const total = numberOrNull(values.total);
    if (total == null || !values.dueDate) {
      addNotification('Az összeg és a határidő megadása kötelező a mentéshez.', 'error');
      return;
    }
    setBusy('save');
    try {
      const fields = extraction?.fields;
      const res = await utilitiesClient.create({
        type: values.type || UTILITY_SERVICE_LABELS[serviceType],
        total,
        dueDate: values.dueDate,
        paidDate: null,
        paidBy: null,
        paidByUserId: null,
        splitRule: 'shared',
        partnerSharePercent: 50,
        splitParticipants: splitParticipants ?? null,
        serviceId,
        meterId,
        periodStart: values.periodStart || null,
        periodEnd: values.periodEnd || null,
        consumptionQuantity: numberOrNull(values.consumptionQuantity),
        consumptionUnit: values.consumptionUnit || null,
        importQuantity: fields?.importQuantity ?? null,
        exportQuantity: fields?.exportQuantity ?? null,
        productionQuantity: fields?.productionQuantity ?? null,
        tariffName: values.tariffName || null,
        settlementMode: values.settlementMode || null,
        advanceAmount: numberOrNull(values.advanceAmount),
        baseFee: numberOrNull(values.baseFee),
        discountedUnitPrice: fields?.discountedUnitPrice ?? null,
        overLimitUnitPrice: fields?.overLimitUnitPrice ?? null,
        documentExtractionId: extraction?.extractionId ?? null,
      });
      if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
        throw new Error('save failed');
      }
      if (extraction) {
        await utilitiesClient.attachDocument(extraction.extractionId, res[1].id);
      }
      addNotification('Számla rögzítve a jóváhagyott adatokkal.', 'success');
      onSaved(res[1]);
      onClose();
    } catch {
      addNotification('A számla mentése nem sikerült.', 'error');
    } finally {
      setBusy(null);
    }
  };

  const uncertain = (key: keyof DocumentFormValues): boolean =>
    extraction != null &&
    isUncertainDocumentField(
      key as never,
      extraction.confidence,
      extraction.uncertainFields,
    );
  const confidenceText = (key: keyof DocumentFormValues): string | null => {
    const value = extraction?.confidence[key as never];
    return value != null ? `${Math.round((value <= 1 ? value * 100 : value))}% bizonyosság` : null;
  };

  const renderField = (key: keyof DocumentFormValues, inputType: string = 'text') => (
    <FormField key={key} label={FIELD_LABELS[key] ?? key}>
      <Input
        type={inputType}
        inputMode={inputType === 'number' ? 'decimal' : undefined}
        aria-label={FIELD_LABELS[key] ?? key}
        className={`min-h-11 ${uncertain(key) ? 'border-[#E8890C] bg-[#FCF0DC]' : ''}`}
        {...form.register(key)}
      />
      {extraction && (uncertain(key) || confidenceText(key)) ? (
        <p className={`mt-1 inline-flex items-center gap-1.5 text-xs ${uncertain(key) ? 'font-bold text-[#9A5B06]' : 'text-[#5A6B84]'}`}>
          {uncertain(key) ? <AlertTriangle size={12} aria-hidden /> : null}
          {uncertain(key) ? 'Bizonytalan — ellenőrizd. ' : ''}
          {confidenceText(key) ?? ''}
        </p>
      ) : null}
    </FormField>
  );

  const limitReached = usage != null && usage.remaining <= 0;

  return (
    <Modal isOpen={open} onClose={onClose} title="Számla feltöltése" size="lg">
      <div className="flex flex-col gap-4">
        <p className="text-sm leading-relaxed text-[#43546E]">
          Tölts fel képernyőképet vagy PDF-et a szolgáltatói appból. Ez nem kötelező havonta:
          a kézi rögzítés mindig elérhető, és a számla csak a jóváhagyásod után mentődik.
        </p>
        <p className="rounded-[12px] bg-[#F7F9FC] p-3.5 text-[13px] leading-relaxed text-[#43546E]" role="status">
          {usage
            ? usage.configured
              ? `AI dokumentum-felismerés ebben a hónapban: ${usage.used}/${usage.limit} felhasználva, ${usage.remaining} maradt.`
              : 'Az AI dokumentum-felismerés nincs beállítva. A számlát kézzel rögzítheted alább.'
            : 'A havi AI-keret betöltése folyamatban van.'}
        </p>

        <input
          ref={fileRef}
          type="file"
          accept="image/*,application/pdf"
          className="sr-only"
          aria-label="Számla képernyőkép vagy PDF kiválasztása"
          onChange={(event) => void handleFile(event.target.files?.[0])}
        />
        <Button
          type="button"
          variant="outline"
          className="min-h-11 font-bold"
          disabled={busy !== null || limitReached || usage?.configured === false}
          onClick={() => fileRef.current?.click()}
        >
          {busy === 'extract' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <FileUp size={16} aria-hidden />}
          {busy === 'extract' ? 'Felismerés folyamatban…' : 'Képernyőkép / PDF feltöltése'}
        </Button>
        {limitReached ? (
          <p className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#9A5B06]">
            <AlertTriangle size={15} aria-hidden /> A havi AI-keret elfogyott — a kézi rögzítés továbbra is működik.
          </p>
        ) : null}

        <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-4">
          <FormField label="Számla neve">
            <Input aria-label="Számla neve" className="min-h-11" {...form.register('type', { required: true })} />
          </FormField>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {renderField('total', 'number')}
            {renderField('dueDate', 'date')}
            {renderField('periodStart', 'date')}
            {renderField('periodEnd', 'date')}
            {renderField('consumptionQuantity', 'number')}
            {renderField('consumptionUnit')}
            {renderField('tariffName')}
            <FormField label="Elszámolási mód">
              <NativeSelect aria-label="Elszámolási mód" className="min-h-11" {...form.register('settlementMode')}>
                <option value="">Nincs megadva</option>
                <option value="actual">Tényleges fogyasztás</option>
                <option value="advance">Átalány / részszámla</option>
                <option value="szaldo">Szaldó (napelem)</option>
                <option value="brutto">Bruttó (napelem)</option>
              </NativeSelect>
            </FormField>
            {renderField('advanceAmount', 'number')}
            {renderField('baseFee', 'number')}
          </div>
          {extraction ? (
            <p className="inline-flex items-center gap-2 text-[13px] leading-relaxed text-[#43546E]">
              <Camera size={15} aria-hidden className="shrink-0" />
              A sárgával jelölt mezőket az AI bizonytalanul ismerte fel. Javítsd őket, majd hagyd
              jóvá a mentést — a feltöltött dokumentum a számlához csatolódik.
            </p>
          ) : null}
          <ModalFormFooter
            onCancel={onClose}
            submitLabel={extraction ? 'Jóváhagyom és mentem' : 'Kézi rögzítés mentése'}
            loading={busy === 'save'}
          />
        </form>
      </div>
    </Modal>
  );
}
