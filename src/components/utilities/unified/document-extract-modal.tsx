'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileUp,
  Gauge,
  Link2,
  Loader2,
  ReceiptText,
  RotateCcw,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FormField } from '@/components/ui/FormField';
import { NativeSelect } from '@/components/ui/native-select';
import { DatePicker } from '@/components/ui/DatePicker';
import { ModalFormFooter } from '@/components/design/ModalFormFooter';
import { utilitiesClient } from '@/lib/api-client';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { StatusCodes } from '@/types/api';
import {
  isInternetUtilityName,
  isUncertainDocumentField,
  UTILITY_SERVICE_LABELS,
} from '@/calculations/utility-services';
import {
  isMeterChoiceMade,
  meterChoiceValue,
  utilityBillSplitLabel,
  utilityBillsForDocumentMonth,
  utilityDocumentDifferenceWarnings,
  utilityDocumentMonths,
  type UtilityDocumentTarget,
  type UtilityMeterChoice,
} from '@/calculations/utility-document-link';
import type {
  UtilityBill,
  UtilityDocumentExtraction,
  UtilityDocumentFields,
  UtilityDocumentUsage,
  UtilitySplitParticipant,
} from '@/types/utilities';

interface DocumentFormValues {
  type: string;
  total: string;
  dueDate: string;
  periodStart: string;
  periodEnd: string;
  consumptionQuantity: string;
  advanceQuantity: string;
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
  consumptionQuantity: 'Valódi fogyasztás',
  advanceQuantity: 'Átalánymennyiség (nem leolvasás)',
  consumptionUnit: 'Mennyiség egysége',
  tariffName: 'Tarifa neve',
  settlementMode: 'Elszámolási mód',
  advanceAmount: 'Átalány (Ft)',
  baseFee: 'Alapdíj (Ft)',
};

const MONTH_NAMES = [
  'január', 'február', 'március', 'április', 'május', 'június',
  'július', 'augusztus', 'szeptember', 'október', 'november', 'december',
];

export interface DocumentMeterOption {
  id: number;
  name: string;
  location?: string | null;
  unit?: string | null;
}

interface DocumentExtractModalProps {
  open: boolean;
  /** Opened from one concrete bill: the document goes to that bill. */
  initialBill?: UtilityBill | null;
  /** Existing bills the user may choose from in the general flow. */
  bills?: UtilityBill[];
  /** Meters the user may choose from; "Nincs óra" is always offered. */
  meters?: DocumentMeterOption[];
  /** Month shown first in the general flow, as YYYY-MM. */
  initialMonthKey: string;
  members?: Array<{ id: number; name: string }>;
  /** Solar settlement modes only when a solar service actually exists. */
  hasSolarService?: boolean;
  /** Household default split, snapshotted like a manually created bill. */
  splitParticipants?: UtilitySplitParticipant[] | null;
  /** Partial participants attach only to an existing own/shared bill. */
  canCreateNew?: boolean;
  onClose: () => void;
  onSaved: (bill: UtilityBill) => void;
}

const formatMoney = (value: number): string =>
  `${new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 }).format(value)} Ft`;

const formatDate = (value: string): string => {
  const [year, month, day] = value.slice(0, 10).split('-');
  return year && month && day ? `${year}. ${month}. ${day}.` : value;
};

const monthLabel = (monthKey: string): string => {
  const [year, month] = monthKey.split('-').map(Number);
  return year && month ? `${year}. ${MONTH_NAMES[month - 1] ?? month}` : monthKey;
};

const meterLabel = (meter: DocumentMeterOption): string =>
  [meter.name, meter.location?.trim() || null].filter(Boolean).join(' · ');

/**
 * Document attachment, in the user's order:
 * concrete bill (or month → bill / new bill) → meter or no meter →
 * upload → check the recognised data → save to that same bill.
 * The system never guesses the bill or the meter.
 */
export function DocumentExtractModal({
  open,
  initialBill = null,
  bills = [],
  meters = [],
  initialMonthKey,
  members = [],
  hasSolarService = false,
  splitParticipants,
  canCreateNew = true,
  onClose,
  onSaved,
}: DocumentExtractModalProps) {
  const { addNotification } = useNotificationStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [usage, setUsage] = useState<UtilityDocumentUsage | null>(null);
  const [extraction, setExtraction] = useState<UtilityDocumentExtraction | null>(null);
  const [busy, setBusy] = useState<'extract' | 'save' | 'undo' | null>(null);
  const [monthKey, setMonthKey] = useState(initialMonthKey);
  // No preselection: the user chooses the bill and the meter.
  const [target, setTarget] = useState<UtilityDocumentTarget>(
    initialBill ? `existing:${initialBill.id}` : '',
  );
  const [meterChoice, setMeterChoice] = useState<UtilityMeterChoice>('');
  const [linkedBill, setLinkedBill] = useState<UtilityBill | null>(null);
  const [manualEntry, setManualEntry] = useState(false);
  const [usageError, setUsageError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [distribution, setDistribution] = useState<'shared' | 'private'>('shared');
  const [privateOwnerId, setPrivateOwnerId] = useState('');
  const form = useForm<DocumentFormValues>({
    defaultValues: {
      type: initialBill?.type ?? '',
      total: initialBill ? String(initialBill.total) : '',
      dueDate: initialBill?.dueDate ?? '',
      periodStart: initialBill?.periodStart ?? '',
      periodEnd: initialBill?.periodEnd ?? '',
      consumptionQuantity: '',
      advanceQuantity: '',
      consumptionUnit: '',
      tariffName: '',
      settlementMode: '',
      advanceAmount: '',
      baseFee: '',
    },
  });

  const loadUsage = () => {
    setUsageError(false);
    void utilitiesClient
      .getDocumentUsage({ silent: true })
      .then((res) => {
        if (res && res[0] === StatusCodes.Http200) setUsage(res[1]);
        else setUsageError(true);
      })
      .catch(() => setUsageError(true));
  };

  useEffect(() => {
    if (!open) return;
    loadUsage();
  }, [open]);

  const monthOptions = useMemo(
    () => utilityDocumentMonths(bills, initialMonthKey),
    [bills, initialMonthKey],
  );
  const monthBills = useMemo(
    () => utilityBillsForDocumentMonth(bills, monthKey),
    [bills, monthKey],
  );
  const selectedBill: UtilityBill | null = initialBill
    ?? (target.startsWith('existing:')
      ? bills.find((bill) => bill.id === Number(target.slice('existing:'.length))) ?? null
      : null);
  const isNewBill = target === 'new';
  const selectedMeterId = meterChoiceValue(meterChoice);
  const selectedMeter = selectedMeterId != null
    ? meters.find((meter) => meter.id === selectedMeterId) ?? null
    : null;
  const currentMeter = selectedBill?.meterId != null
    ? meters.find((meter) => meter.id === selectedBill.meterId) ?? null
    : null;
  const choicesMade = target !== '' && isMeterChoiceMade(meterChoice);
  const differenceWarnings = extraction && selectedBill
    ? utilityDocumentDifferenceWarnings(selectedBill, extraction.fields)
    : [];
  const alreadyLinkedElsewhere = Boolean(
    extraction?.alreadyLinked
    && extraction.linkedUtilityId != null
    && extraction.linkedUtilityId !== selectedBill?.id,
  );
  const alreadyLinkedHere = Boolean(
    extraction?.alreadyLinked
    && selectedBill
    && extraction.linkedUtilityId === selectedBill.id,
  );

  const prepareFile = async (file: File): Promise<File> => {
    const lower = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
    if (isPdf) {
      if (file.size > 8 * 1024 * 1024) {
        throw new Error('A PDF nagyobb 8 MB-nál. Tölts fel kisebb PDF-et vagy képernyőképet.');
      }
      return file;
    }
    const supported = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
      || /\.(jpe?g|png|webp)$/.test(lower);
    // Phone photos are often HEIC or several MB. Convert/downscale in the
    // browser to JPEG so mobile selection works and the upload stays small.
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('canvas unavailable');
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
      if (!blob) throw new Error('conversion failed');
      return new File([blob], 'szamla.jpg', { type: 'image/jpeg' });
    } catch {
      if (supported && file.size <= 8 * 1024 * 1024) return file;
      throw new Error(
        'Ezt a képformátumot nem tudtam átalakítani. Készíts képernyőképet, vagy tölts fel JPG/PNG képet vagy szöveges PDF-et.',
      );
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!choicesMade) {
      const message = target === ''
        ? 'Előbb válaszd ki, melyik tételhez töltöd fel a számlát.'
        : 'Előbb válaszd ki az órát, vagy azt, hogy nincs óra.';
      setErrorMessage(message);
      addNotification(message, 'error');
      return;
    }
    setBusy('extract');
    setErrorMessage(null);
    try {
      const prepared = await prepareFile(file);
      const result = await utilitiesClient.extractDocumentDetailed(prepared, {
        serviceId: selectedBill?.serviceId ?? null,
        meterId: selectedMeterId,
      });
      if (!result.extraction) {
        if (result.usage) setUsage(result.usage);
        const message = result.message
          ?? (result.status === 403
            ? 'Nincs jogosultságod dokumentum-beolvasáshoz. A számlát kézzel rögzítheted.'
            : result.status === 429
              ? 'A havi AI-keret elfogyott. A számlát kézzel rögzítheted.'
              : 'A dokumentum beolvasása nem sikerült. A havi kereted nem fogyott; rögzítheted kézzel is.');
        setErrorMessage(message);
        addNotification(message, 'error');
        return;
      }
      const extractionResult = result.extraction;
      setExtraction(extractionResult);
      setLinkedBill(null);
      setManualEntry(false);
      setUsage(extractionResult.usage);
      const fields = extractionResult.fields;
      form.reset({
        // An existing bill keeps its own name, amount and deadline;
        // the document only fills the reviewable detail fields.
        type: selectedBill?.type
          ?? (fields.serviceType ? UTILITY_SERVICE_LABELS[fields.serviceType] : ''),
        total: selectedBill
          ? String(selectedBill.total)
          : fields.total != null ? String(fields.total) : '',
        dueDate: selectedBill?.dueDate ?? fields.dueDate ?? '',
        periodStart: fields.periodStart ?? selectedBill?.periodStart ?? '',
        periodEnd: fields.periodEnd ?? selectedBill?.periodEnd ?? '',
        consumptionQuantity: fields.consumptionQuantity != null ? String(fields.consumptionQuantity) : '',
        advanceQuantity: fields.advanceQuantity != null ? String(fields.advanceQuantity) : '',
        consumptionUnit: fields.consumptionUnit ?? '',
        tariffName: fields.tariffName ?? '',
        settlementMode: fields.settlementMode ?? '',
        advanceAmount: fields.advanceAmount != null ? String(fields.advanceAmount) : '',
        baseFee: fields.baseFee != null ? String(fields.baseFee) : '',
      });
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : 'A dokumentum beolvasása nem sikerült. A havi kereted nem fogyott; rögzítheted kézzel is.';
      setErrorMessage(message);
      addNotification(message, 'error');
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const numberOrNull = (value: string): number | null => {
    const parsed = Number(value.replace(',', '.'));
    return value.trim() !== '' && Number.isFinite(parsed) ? parsed : null;
  };

  const reviewedFields = (values: DocumentFormValues): UtilityDocumentFields => {
    const settlementMode = values.settlementMode || null;
    return {
      ...extraction?.fields,
      total: numberOrNull(values.total),
      dueDate: values.dueDate || null,
      periodStart: values.periodStart || null,
      periodEnd: values.periodEnd || null,
      consumptionQuantity: settlementMode === 'advance'
        ? null
        : numberOrNull(values.consumptionQuantity),
      advanceQuantity: numberOrNull(values.advanceQuantity),
      consumptionUnit: values.consumptionUnit || null,
      tariffName: values.tariffName || null,
      settlementMode,
      advanceAmount: numberOrNull(values.advanceAmount),
      baseFee: numberOrNull(values.baseFee),
    };
  };

  const chooseTarget = (next: UtilityDocumentTarget) => {
    setTarget(next);
    setErrorMessage(null);
    if (next.startsWith('existing:')) {
      const bill = bills.find((item) => item.id === Number(next.slice('existing:'.length)));
      if (bill) {
        form.setValue('type', bill.type, { shouldDirty: true });
        form.setValue('total', String(bill.total), { shouldDirty: true });
        form.setValue('dueDate', bill.dueDate, { shouldDirty: true });
      }
    } else if (next === 'new' && extraction) {
      form.setValue('type', extraction.fields.serviceType
        ? UTILITY_SERVICE_LABELS[extraction.fields.serviceType]
        : '');
      form.setValue('total', extraction.fields.total != null ? String(extraction.fields.total) : '');
      form.setValue('dueDate', extraction.fields.dueDate ?? '');
    }
  };

  const undoLinkedDocument = async () => {
    if (!extraction || busy) return;
    setBusy('undo');
    try {
      const result = await utilitiesClient.undoDocumentLink(extraction.extractionId);
      if (!result.ok) throw new Error(result.message ?? 'undo failed');
      if (result.bill) onSaved(result.bill);
      setLinkedBill(null);
      setExtraction({
        ...extraction,
        alreadyLinked: false,
        linkedUtilityId: null,
      });
      addNotification('A dokumentum csatolását visszavontam. A rezsitétel összege, fizetője és elosztása nem változott.', 'success');
    } catch (error) {
      const message = error instanceof Error && error.message !== 'undo failed'
        ? error.message
        : 'A csatolás visszavonása nem sikerült.';
      setErrorMessage(message);
      addNotification(message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const onSubmit = async (values: DocumentFormValues) => {
    if (linkedBill || alreadyLinkedHere) {
      onClose();
      return;
    }
    if (target === '') {
      const message = 'Válaszd ki, melyik tételhez tartozik a számla, vagy hogy új tétel készül.';
      setErrorMessage(message);
      addNotification(message, 'error');
      return;
    }
    if (!isMeterChoiceMade(meterChoice)) {
      const message = 'Válaszd ki az órát, vagy azt, hogy nincs óra.';
      setErrorMessage(message);
      addNotification(message, 'error');
      return;
    }
    if (alreadyLinkedElsewhere) {
      const message = 'Ez a dokumentum már egy másik tételhez van csatolva. Előbb vond vissza azt a csatolást, ha ide szeretnéd tenni.';
      setErrorMessage(message);
      addNotification(message, 'error');
      return;
    }
    if (isInternetUtilityName(values.type)) {
      const message = 'Az internet nem a Rezsi és közművek oldalra tartozik. Rögzítsd a költségvetés Telekom részében, hogy ne duplikálódjon.';
      setErrorMessage(message);
      addNotification(message, 'error');
      return;
    }

    if (extraction && selectedBill) {
      setBusy('save');
      setErrorMessage(null);
      try {
        const attached = await utilitiesClient.attachDocumentDetailed(
          extraction.extractionId,
          selectedBill.id,
          {
            serviceId: selectedBill.serviceId ?? null,
            meterId: selectedMeterId,
            fields: reviewedFields(values),
          },
        );
        if (!attached.ok || !attached.result?.bill) {
          throw new Error(attached.message ?? 'link failed');
        }
        setLinkedBill(attached.result.bill);
        setExtraction({
          ...extraction,
          alreadyLinked: true,
          linkedUtilityId: selectedBill.id,
        });
        onSaved(attached.result.bill);
        addNotification(
          `Számla csatolva ehhez a tételhez: ${selectedBill.type}. Nem készült új tétel; a fizető, fizetési állapot és elosztás változatlan maradt.`,
          'success',
        );
      } catch (error) {
        const message = error instanceof Error && error.message !== 'link failed'
          ? error.message
          : 'A számla csatolása nem sikerült.';
        setErrorMessage(message);
        addNotification(message, 'error');
      } finally {
        setBusy(null);
      }
      return;
    }

    if (!canCreateNew || !isNewBill) {
      const message = 'Csak a saját vagy veled közös meglévő tételhez csatolhatsz számlát.';
      setErrorMessage(message);
      addNotification(message, 'error');
      return;
    }
    if (distribution === 'private' && !privateOwnerId) {
      addNotification('Magánköltségnél válaszd ki, ki viseli a teljes összeget.', 'error');
      return;
    }
    const total = numberOrNull(values.total);
    if (total == null || !values.dueDate || !values.type.trim()) {
      addNotification('A számla neve, összege és határideje kötelező a mentéshez.', 'error');
      return;
    }
    setBusy('save');
    try {
      const fields = reviewedFields(values);
      const res = await utilitiesClient.create({
        type: values.type.trim(),
        total,
        dueDate: values.dueDate,
        paidDate: null,
        paidBy: null,
        paidByUserId: null,
        splitRule: distribution === 'private' ? 'partner-private' : 'shared',
        partnerSharePercent: 50,
        splitParticipants: distribution === 'private' ? null : splitParticipants ?? null,
        privateOwnerUserId: distribution === 'private' ? Number(privateOwnerId) : null,
        serviceId: null,
        meterId: selectedMeterId,
        periodStart: values.periodStart || null,
        periodEnd: values.periodEnd || null,
        consumptionQuantity: fields.consumptionQuantity ?? null,
        advanceQuantity: fields.advanceQuantity ?? null,
        consumptionUnit: values.consumptionUnit || null,
        importQuantity: fields.importQuantity ?? null,
        exportQuantity: fields.exportQuantity ?? null,
        productionQuantity: fields.productionQuantity ?? null,
        tariffName: values.tariffName || null,
        settlementMode: values.settlementMode || null,
        advanceAmount: numberOrNull(values.advanceAmount),
        baseFee: numberOrNull(values.baseFee),
        discountedLimit: fields.discountedLimit ?? null,
        discountedQuantity: fields.discountedQuantity ?? null,
        discountedUnitPrice: fields.discountedUnitPrice ?? null,
        overLimitQuantity: fields.overLimitQuantity ?? null,
        overLimitUnitPrice: fields.overLimitUnitPrice ?? null,
        documentExtractionId: extraction?.extractionId ?? null,
      });
      if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
        throw new Error('save failed');
      }
      let attachMessage = '';
      if (extraction) {
        const attached = await utilitiesClient.attachDocumentDetailed(
          extraction.extractionId,
          res[1].id,
          {
            serviceId: null,
            meterId: selectedMeterId,
            fields,
          },
        );
        if (!attached.ok) {
          attachMessage = ` A dokumentum csatolása nem sikerült${attached.message ? `: ${attached.message}` : ''}. A számla ettől még mentve van.`;
        }
      }
      addNotification(
        `Új számla rögzítve: ${values.type.trim()}. A Rezsi tételek nézetben találod.${attachMessage}`,
        attachMessage ? 'error' : 'success',
      );
      onSaved(res[1]);
      onClose();
    } catch {
      const message = 'A számla mentése nem sikerült. Ellenőrizd az összeget és a határidőt, majd próbáld újra.';
      setErrorMessage(message);
      addNotification(message, 'error');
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

  const renderField = (key: keyof DocumentFormValues, inputType: string = 'text', disabled = false) => (
    <FormField key={key} label={FIELD_LABELS[key] ?? key}>
      {inputType === 'date' ? (
        <div className={uncertain(key) ? 'rounded-[10px] border border-[#E8890C] bg-[#FCF0DC] p-0.5' : ''}>
          <DatePicker
            disabled={disabled}
            value={form.watch(key)}
            onChange={(value) => form.setValue(key, value, { shouldDirty: true })}
          />
        </div>
      ) : (
        <Input
          disabled={disabled}
          type={inputType}
          inputMode={inputType === 'number' ? 'decimal' : undefined}
          aria-label={FIELD_LABELS[key] ?? key}
          className={`min-h-11 ${uncertain(key) ? 'border-[#E8890C] bg-[#FCF0DC]' : ''}`}
          {...form.register(key)}
        />
      )}
      {extraction && (uncertain(key) || confidenceText(key)) ? (
        <p className={`mt-1 inline-flex items-center gap-1.5 text-xs ${uncertain(key) ? 'font-bold text-[#9A5B06]' : 'text-[#5A6B84]'}`}>
          {uncertain(key) ? <AlertTriangle size={12} aria-hidden /> : null}
          {uncertain(key) ? 'Bizonytalan — ellenőrizd. ' : ''}
          {confidenceText(key) ?? ''}
        </p>
      ) : null}
    </FormField>
  );

  const billPaymentLabel = (bill: UtilityBill): string => {
    const payer = bill.paidByUserId != null
      ? members.find((member) => member.id === bill.paidByUserId)?.name
      : null;
    if (bill.paidDate || bill.paidBy || bill.paidByUserId != null) {
      return `Fizetve${bill.paidDate ? `: ${formatDate(bill.paidDate)}` : ''}${payer ? ` · fizető: ${payer}` : ''}`;
    }
    return 'Fizetetlen';
  };

  const radioCardClass = (checked: boolean): string =>
    `flex min-h-11 min-w-0 cursor-pointer items-start gap-2.5 rounded-[10px] border p-3 text-sm leading-snug text-[#13233B] ${
      checked ? 'border-[#125E9F] bg-[#EEF5FC]' : 'border-[#D9E2EF] bg-white'
    }`;

  const limitReached = usage != null && usage.remaining <= 0;
  const coreLocked = Boolean(selectedBill || linkedBill || alreadyLinkedHere);
  const showForm = Boolean(extraction || manualEntry);
  const uploadDisabled = busy !== null || limitReached || usage?.configured === false || !choicesMade;

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={initialBill ? `Számla csatolása: ${initialBill.type}` : 'Számla feltöltése'}
      size="lg"
    >
      <div className="flex min-w-0 flex-col gap-4">
        <p className="text-sm leading-relaxed text-[#43546E]">
          {initialBill
            ? `A számlát ehhez a tételhez csatoljuk: ${initialBill.type} · ${formatMoney(initialBill.total)} · határidő ${formatDate(initialBill.dueDate)}. Nem készül új tétel.`
            : 'Te döntöd el, mihez tartozik a számla: válassz hónapot és tételt, vagy új tételt. Opcionális segítség a képernyőkép vagy PDF — kézzel is rögzítheted, mentés csak jóváhagyás után történik.'}
        </p>
        <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] leading-snug text-[#43546E]" role="status">
          <span className="min-w-0">
            {usage
              ? usage.configured
                ? `AI-keret ebben a hónapban: ${usage.used}/${usage.limit} felhasználva, ${usage.remaining} maradt. Csak sikeres felismerés fogyasztja.`
                : 'Az AI-felismerés nincs beállítva. A számlát kézzel rögzítheted.'
              : usageError
                ? 'A havi AI-keretet nem tudtam betölteni. A feltöltést ettől még megpróbálhatod, vagy rögzíts kézzel.'
                : 'A havi AI-keret betöltése…'}
          </span>
          {usageError && !usage ? (
            <button
              type="button"
              className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-[#D9E2EF] bg-white px-3 text-xs font-bold text-[#125E9F]"
              onClick={loadUsage}
            >
              Újrapróbálom
            </button>
          ) : null}
        </p>

        {!initialBill ? (
          <fieldset className="min-w-0">
            <legend className="flex min-w-0 items-center gap-2 text-sm font-bold text-[#13233B]">
              <ReceiptText size={16} aria-hidden className="shrink-0 text-[#125E9F]" />
              1. Melyik tételhez tartozik?
            </legend>
            <div className="mt-2.5">
              <FormField label="Hónap">
                <NativeSelect
                  aria-label="Hónap"
                  className="min-h-11"
                  value={monthKey}
                  onChange={(event) => {
                    setMonthKey(event.target.value);
                    if (!isNewBill) setTarget('');
                  }}
                >
                  {monthOptions.map((option) => (
                    <option key={option} value={option}>{monthLabel(option)}</option>
                  ))}
                </NativeSelect>
              </FormField>
            </div>
            <div className="mt-2.5 flex min-w-0 flex-col gap-2">
              {monthBills.map((bill) => {
                const value = `existing:${bill.id}` as UtilityDocumentTarget;
                return (
                  <label key={bill.id} className={radioCardClass(target === value)}>
                    <input
                      type="radio"
                      name="utility-document-target"
                      value={value}
                      checked={target === value}
                      disabled={Boolean(linkedBill || alreadyLinkedHere)}
                      onChange={() => chooseTarget(value)}
                      className="mt-1 shrink-0"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-bold">
                        {bill.type} · {formatMoney(bill.total)}
                      </span>
                      <span className="mt-0.5 block break-words text-[13px] text-[#43546E]">
                        Határidő: {formatDate(bill.dueDate)} · {billPaymentLabel(bill)}
                        {' · '}Elosztás: {utilityBillSplitLabel(bill, members)}
                        {' · '}{bill.documentExtractionId != null ? 'Már van csatolt számla' : 'Nincs csatolt számla'}
                      </span>
                    </span>
                  </label>
                );
              })}
              {monthBills.length === 0 ? (
                <p className="text-[13px] leading-relaxed text-[#5A6B84]">
                  {canCreateNew
                    ? `${monthLabel(monthKey)} hónapban nincs meglévő tétel. Új tételt hozhatsz létre.`
                    : `${monthLabel(monthKey)} hónapban nincs saját vagy veled közös tétel, amihez számlát csatolhatnál.`}
                </p>
              ) : null}
              {canCreateNew ? (
                <label className={radioCardClass(isNewBill)}>
                  <input
                    type="radio"
                    name="utility-document-target"
                    value="new"
                    checked={isNewBill}
                    disabled={Boolean(linkedBill || alreadyLinkedHere)}
                    onChange={() => chooseTarget('new')}
                    className="mt-1 shrink-0"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-bold">Új tétel</span>
                    <span className="mt-0.5 block break-words text-[13px] text-[#43546E]">
                      Csak akkor válaszd, ha ez a számla még nem szerepel a tételek között.
                    </span>
                  </span>
                </label>
              ) : null}
            </div>
          </fieldset>
        ) : null}

        <fieldset className="min-w-0">
          <legend className="flex min-w-0 items-center gap-2 text-sm font-bold text-[#13233B]">
            <Gauge size={16} aria-hidden className="shrink-0 text-[#125E9F]" />
            {initialBill ? '1. Melyik órához tartozik?' : '2. Melyik órához tartozik?'}
          </legend>
          {selectedBill ? (
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#5A6B84]">
              {currentMeter
                ? `Ehhez a tételhez jelenleg ez az óra van választva: ${meterLabel(currentMeter)}. Válaszd ki újra, vagy válassz másikat.`
                : selectedBill.meterId != null
                  ? 'Ehhez a tételhez jelenleg van óra választva. Válaszd ki újra, vagy válassz másikat.'
                  : 'Ehhez a tételhez jelenleg nincs óra választva.'}
            </p>
          ) : null}
          <div className="mt-2.5 flex min-w-0 flex-col gap-2">
            {meters.map((meter) => {
              const value = String(meter.id) as UtilityMeterChoice;
              return (
                <label key={meter.id} className={radioCardClass(meterChoice === value)}>
                  <input
                    type="radio"
                    name="utility-document-meter"
                    value={value}
                    checked={meterChoice === value}
                    disabled={Boolean(linkedBill || alreadyLinkedHere)}
                    onChange={() => {
                      setMeterChoice(value);
                      setErrorMessage(null);
                    }}
                    className="mt-1 shrink-0"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words font-bold">{meter.name}</span>
                    <span className="mt-0.5 block break-words text-[13px] text-[#43546E]">
                      {meter.location?.trim() || 'Hely nincs megadva'}
                      {meter.unit ? ` · ${meter.unit}` : ''}
                    </span>
                  </span>
                </label>
              );
            })}
            <label className={radioCardClass(meterChoice === 'none')}>
              <input
                type="radio"
                name="utility-document-meter"
                value="none"
                checked={meterChoice === 'none'}
                disabled={Boolean(linkedBill || alreadyLinkedHere)}
                onChange={() => {
                  setMeterChoice('none');
                  setErrorMessage(null);
                }}
                className="mt-1 shrink-0"
              />
              <span className="min-w-0 flex-1">
                <span className="block break-words font-bold">Nincs óra</span>
                <span className="mt-0.5 block break-words text-[13px] text-[#43546E]">
                  A számla órához nem kapcsolódik; elszámolás a számla alapján történik.
                </span>
              </span>
            </label>
          </div>
        </fieldset>

        <div className="min-w-0">
          <p className="flex min-w-0 items-center gap-2 text-sm font-bold text-[#13233B]">
            <FileUp size={16} aria-hidden className="shrink-0 text-[#125E9F]" />
            {initialBill ? '2. Számla feltöltése' : '3. Számla feltöltése'}
          </p>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf,.heic,.heif"
            className="sr-only"
            aria-label="Számla képernyőkép vagy PDF kiválasztása"
            onChange={(event) => void handleFile(event.target.files?.[0])}
          />
          <Button
            type="button"
            variant="outline"
            className="mt-2.5 min-h-11 w-full min-w-0 font-bold"
            disabled={uploadDisabled}
            onClick={() => fileRef.current?.click()}
          >
            {busy === 'extract' ? <Loader2 size={16} className="shrink-0 animate-spin" aria-hidden /> : <FileUp size={16} className="shrink-0" aria-hidden />}
            <span className="min-w-0 break-words">
              {busy === 'extract' ? 'Felismerés folyamatban…' : 'Képernyőkép / PDF feltöltése'}
            </span>
          </Button>
          {!choicesMade ? (
            <p className="mt-1.5 text-[13px] font-semibold leading-relaxed text-[#9A5B06]">
              {target === ''
                ? 'Előbb válaszd ki, melyik tételhez tartozik a számla.'
                : 'Előbb válaszd ki az órát, vagy azt, hogy nincs óra.'}
            </p>
          ) : null}
          {limitReached ? (
            <p className="mt-1.5 inline-flex items-center gap-2 text-[13px] font-semibold text-[#9A5B06]">
              <AlertTriangle size={15} aria-hidden className="shrink-0" />
              A havi AI-keret elfogyott — a kézi rögzítés továbbra is működik.
            </p>
          ) : null}
          {canCreateNew && isNewBill && isMeterChoiceMade(meterChoice) && !extraction && !manualEntry ? (
            <Button
              type="button"
              variant="ghost"
              className="mt-1 min-h-11 max-w-full font-bold text-[#125E9F]"
              onClick={() => setManualEntry(true)}
            >
              <span className="min-w-0 break-words">Inkább kézzel rögzítem ebben az ablakban</span>
            </Button>
          ) : null}
        </div>

        {errorMessage ? (
          <p className="inline-flex min-w-0 items-start gap-2 rounded-[12px] bg-[#FDECEC] p-3.5 text-[13px] font-semibold leading-relaxed text-[#7A1F2B]" role="alert">
            <AlertTriangle size={15} aria-hidden className="mt-0.5 shrink-0" />
            <span className="min-w-0 break-words">{errorMessage}</span>
          </p>
        ) : null}

        {showForm ? (
          <form onSubmit={form.handleSubmit(onSubmit)} className="flex min-w-0 flex-col gap-3">
            {extraction ? (
              <section className="min-w-0 rounded-[12px] border border-[#B9D2EA] bg-[#EEF5FC] p-3.5" aria-label="Felismerés ellenőrzése">
                <p className="flex min-w-0 items-start gap-2 text-sm font-bold leading-snug text-[#13233B]">
                  {alreadyLinkedHere || linkedBill
                    ? <CheckCircle2 size={17} aria-hidden className="mt-0.5 shrink-0 text-[#1B7A43]" />
                    : <Link2 size={17} aria-hidden className="mt-0.5 shrink-0 text-[#125E9F]" />}
                  <span className="min-w-0 break-words">
                    {linkedBill
                      ? `Csatolva ehhez a tételhez: ${linkedBill.type}`
                      : selectedBill
                        ? `Ehhez a tételhez csatoljuk: ${selectedBill.type} · ${formatMoney(selectedBill.total)} · határidő ${formatDate(selectedBill.dueDate)}`
                        : 'Új tétel készül a felismert adatokkal'}
                    {' · '}
                    {selectedMeter ? `Óra: ${meterLabel(selectedMeter)}` : 'Nincs óra'}
                  </span>
                </p>
                {extraction.cached ? (
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#43546E]">
                    Ezt a dokumentumot már felismertük, ezért most nem fogyott újra az AI-keret.
                  </p>
                ) : null}
                {selectedBill && !linkedBill && !alreadyLinkedHere ? (
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#43546E]">
                    Nem készül új tétel. A fizető, a fizetési állapot és az elosztás változatlan
                    marad; csak a dokumentum, az időszak, a tarifa/átalány adatok és a választott
                    óra kerül erre a tételre.
                  </p>
                ) : null}
                {differenceWarnings.length > 0 ? (
                  <div className="mt-2.5 rounded-[10px] bg-[#FCF0DC] p-3" role="alert">
                    <p className="flex min-w-0 items-start gap-1.5 text-[13px] font-bold leading-relaxed text-[#9A5B06]">
                      <AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0" />
                      <span className="min-w-0 break-words">
                        Eltérés a tétel és a dokumentum között — te döntöd el, csatoljuk-e így.
                        A tétel összege és határideje ettől nem változik.
                      </span>
                    </p>
                    <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] leading-relaxed text-[#7A4A06]">
                      {differenceWarnings.map((warning) => (
                        <li key={warning} className="break-words">{warning}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {alreadyLinkedElsewhere ? (
                  <div className="mt-2.5 rounded-[10px] bg-[#FCF0DC] p-3" role="alert">
                    <p className="text-[13px] font-semibold leading-relaxed text-[#9A5B06]">
                      Ez a dokumentum már egy másik tételhez van csatolva. Ha ide szeretnéd
                      tenni, előbb vond vissza azt a csatolást.
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      className="mt-2 min-h-11 max-w-full font-bold"
                      disabled={busy !== null}
                      onClick={() => void undoLinkedDocument()}
                    >
                      {busy === 'undo'
                        ? <Loader2 size={16} className="shrink-0 animate-spin" aria-hidden />
                        : <RotateCcw size={16} className="shrink-0" aria-hidden />}
                      <span className="min-w-0 break-words">Korábbi csatolás visszavonása</span>
                    </Button>
                  </div>
                ) : null}
                {extraction.fields.settlementMode === 'advance' ? (
                  <p className="mt-2.5 text-[13px] leading-relaxed text-[#43546E]">
                    Részszámla: az átalánymennyiség
                    {extraction.fields.advanceQuantity != null
                      ? ` (${extraction.fields.advanceQuantity}${extraction.fields.consumptionUnit ? ` ${extraction.fields.consumptionUnit}` : ''})`
                      : ''}
                    {' '}nem óraállás és nem valódi fogyasztás; az AI így kezeli.
                  </p>
                ) : null}
                {linkedBill || alreadyLinkedHere ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-3 min-h-11 max-w-full font-bold"
                    disabled={busy !== null}
                    onClick={() => void undoLinkedDocument()}
                  >
                    {busy === 'undo'
                      ? <Loader2 size={16} className="shrink-0 animate-spin" aria-hidden />
                      : <RotateCcw size={16} className="shrink-0" aria-hidden />}
                    <span className="min-w-0 break-words">Csatolás visszavonása</span>
                  </Button>
                ) : null}
              </section>
            ) : null}

            {isNewBill ? (
              <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2">
                <FormField label="Díj elosztása">
                  <NativeSelect
                    aria-label="Díj elosztása"
                    className="min-h-11"
                    value={distribution}
                    onChange={(event) => setDistribution(event.target.value as 'shared' | 'private')}
                  >
                    <option value="shared">
                      Közös{splitParticipants?.length ? ` (${splitParticipants.map((p) => `${p.percent}%`).join(' / ')})` : ''}
                    </option>
                    <option value="private">Magánköltség (egy személy viseli)</option>
                  </NativeSelect>
                </FormField>
                {distribution === 'private' ? (
                  <FormField label="Ki viseli a teljes összeget?">
                    <NativeSelect
                      aria-label="Magánköltség tulajdonosa"
                      className="min-h-11"
                      value={privateOwnerId}
                      onChange={(event) => setPrivateOwnerId(event.target.value)}
                    >
                      <option value="">Válassz személyt…</option>
                      {members.map((member) => (
                        <option key={member.id} value={member.id}>{member.name}</option>
                      ))}
                    </NativeSelect>
                  </FormField>
                ) : null}
              </div>
            ) : selectedBill ? (
              <p className="text-[13px] leading-relaxed text-[#43546E]">
                Elosztás: <b className="text-[#13233B]">{utilityBillSplitLabel(selectedBill, members)}</b>
                {' · '}Fizetési állapot: <b className="text-[#13233B]">{billPaymentLabel(selectedBill)}</b>
                {' — ezek csatoláskor nem változnak.'}
              </p>
            ) : null}

            <FormField label="Számla neve">
              <Input
                disabled={coreLocked}
                aria-label="Számla neve"
                placeholder="Pl. Gáz, Víz, Villany"
                className="min-h-11"
                {...form.register('type', { required: true })}
              />
            </FormField>
            <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
              {renderField('total', 'number', coreLocked)}
              {renderField('dueDate', 'date', coreLocked)}
            </div>
            <details className="min-w-0 rounded-[10px] border border-[#D9E2EF] p-3">
              <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold text-[#125E9F]">
                További adatok (időszak, fogyasztás, tarifa)
              </summary>
              <div className="mt-2 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
                {renderField('periodStart', 'date')}
                {renderField('periodEnd', 'date')}
                {renderField('consumptionQuantity', 'number')}
                {renderField('advanceQuantity', 'number')}
                {renderField('consumptionUnit')}
                {renderField('tariffName')}
                <FormField label="Elszámolási mód">
                  <NativeSelect aria-label="Elszámolási mód" className="min-h-11" {...form.register('settlementMode')}>
                    <option value="">Nincs megadva</option>
                    <option value="actual">Tényleges fogyasztás</option>
                    <option value="advance">Átalány / részszámla</option>
                    {hasSolarService ? <option value="szaldo">Szaldó (napelem)</option> : null}
                    {hasSolarService ? <option value="brutto">Bruttó (napelem)</option> : null}
                  </NativeSelect>
                </FormField>
                {renderField('advanceAmount', 'number')}
                {renderField('baseFee', 'number')}
              </div>
            </details>
            {extraction ? (
              <p className="inline-flex min-w-0 items-start gap-2 text-[13px] leading-relaxed text-[#43546E]">
                <Camera size={15} aria-hidden className="mt-0.5 shrink-0" />
                <span className="min-w-0 break-words">
                  A sárgával jelölt mezőket az AI bizonytalanul ismerte fel. Javítsd őket, majd
                  hagyd jóvá a mentést.
                </span>
              </p>
            ) : null}
            <ModalFormFooter
              onCancel={onClose}
              cancelLabel={linkedBill || alreadyLinkedHere ? 'Bezárás' : 'Mégse'}
              submitLabel={
                linkedBill || alreadyLinkedHere
                  ? 'Rendben, bezárom'
                  : extraction && selectedBill
                    ? 'Számla csatolása'
                    : extraction
                      ? 'Új tétel és csatolás'
                      : 'Kézi rögzítés mentése'
              }
              submitDisabled={Boolean(!choicesMade || alreadyLinkedElsewhere)}
              loading={busy === 'save'}
            />
          </form>
        ) : null}
      </div>
    </Modal>
  );
}
