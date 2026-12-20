'use client';

import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { AlertTriangle, Camera, CheckCircle2, FileUp, Link2, Loader2, RotateCcw } from 'lucide-react';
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
import { isInternetUtilityName, isUncertainDocumentField, UTILITY_SERVICE_LABELS } from '@/calculations/utility-services';
import {
  initialUtilityDocumentTarget,
  utilityDocumentMatchHeading,
  utilityDocumentSplitLabel,
  type UtilityDocumentTarget,
} from '@/calculations/utility-document-link';
import type {
  UtilityBill,
  UtilitySplitParticipant,
  UtilityDocumentExtraction,
  UtilityDocumentFields,
  UtilityDocumentMatch,
  UtilityDocumentUsage,
  UtilityService,
  UtilityServiceType,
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

interface DocumentExtractModalProps {
  open: boolean;
  serviceId: number | null;
  serviceType: UtilityServiceType;
  meterId: number | null;
  groupLabel?: string;
  contractLabel?: string;
  services?: UtilityService[];
  /** Real property/contract choices, including not-yet-linked groups. */
  assignmentOptions?: Array<{
    key: string;
    label: string;
    serviceId: number | null;
    meterId?: number | null;
    contractLabel: string;
    serviceType: UtilityServiceType;
  }>;
  selectedAssignmentKey?: string;
  members?: Array<{ id: number; name: string }>;
  /** Solar settlement modes only when a solar service actually exists. */
  hasSolarService?: boolean;
  /** Stored bearer rule of the selected contract. */
  defaultDistribution?: 'shared' | 'private';
  defaultPrivateOwnerId?: number | null;
  /** Household default split, snapshotted like a manually created bill. */
  splitParticipants?: UtilitySplitParticipant[] | null;
  /** Partial participants may link only an existing own/shared item. */
  canCreateNew?: boolean;
  /** Opened from an existing bill's detail: attach to that bill. */
  initialBill?: UtilityBill | null;
  onClose: () => void;
  onSaved: (bill: UtilityBill) => void;
}

export function DocumentExtractModal({
  open,
  serviceId,
  serviceType,
  meterId,
  groupLabel,
  contractLabel,
  services = [],
  assignmentOptions = [],
  selectedAssignmentKey,
  members = [],
  hasSolarService = false,
  defaultDistribution = 'shared',
  defaultPrivateOwnerId = null,
  splitParticipants,
  canCreateNew = true,
  initialBill = null,
  onClose,
  onSaved,
}: DocumentExtractModalProps) {
  const { addNotification } = useNotificationStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [usage, setUsage] = useState<UtilityDocumentUsage | null>(null);
  const [extraction, setExtraction] = useState<UtilityDocumentExtraction | null>(null);
  const [busy, setBusy] = useState<'extract' | 'save' | 'undo' | null>(null);
  const [target, setTarget] = useState<UtilityDocumentTarget>('');
  const [linkedBill, setLinkedBill] = useState<UtilityBill | null>(null);
  const [assignmentServiceId, setAssignmentServiceId] = useState(serviceId ? String(serviceId) : '');
  const [assignmentKey, setAssignmentKey] = useState(selectedAssignmentKey ?? '');
  const [manualEntry, setManualEntry] = useState(false);
  const [usageError, setUsageError] = useState(false);
  const [assignmentWarning, setAssignmentWarning] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [distribution, setDistribution] = useState<'shared' | 'private'>(defaultDistribution);
  const [privateOwnerId, setPrivateOwnerId] = useState(defaultPrivateOwnerId ? String(defaultPrivateOwnerId) : '');
  const form = useForm<DocumentFormValues>({
    defaultValues: {
      type: initialBill?.type ?? '',
      total: initialBill ? String(initialBill.total) : '',
      dueDate: initialBill?.dueDate ?? '',
      periodStart: '',
      periodEnd: '',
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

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
    setBusy('extract');
    setErrorMessage(null);
    try {
      const prepared = await prepareFile(file);
      const selectedAssignment = assignmentOptions.find((option) => option.key === assignmentKey);
      const result = await utilitiesClient.extractDocumentDetailed(prepared, {
        serviceId: assignmentServiceId ? Number(assignmentServiceId) : serviceId,
        meterId: selectedAssignment?.meterId ?? meterId,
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
      if (initialBill && !(extractionResult.matches ?? []).some(
        (match) => match.utilityId === initialBill.id,
      )) {
        extractionResult.matches = [
          {
            utilityId: initialBill.id,
            type: initialBill.type,
            total: initialBill.total,
            dueDate: initialBill.dueDate,
            paidDate: initialBill.paidDate ?? null,
            paidByUserId: initialBill.paidByUserId ?? null,
            splitRule: initialBill.splitRule,
            partnerSharePercent: initialBill.partnerSharePercent,
            splitParticipants: initialBill.splitParticipants ?? null,
            privateOwnerUserId: initialBill.privateOwnerUserId ?? null,
            privateOwnerParticipant: initialBill.privateOwnerParticipant ?? null,
            serviceId: initialBill.serviceId ?? null,
            meterId: initialBill.meterId ?? null,
            periodStart: initialBill.periodStart ?? null,
            periodEnd: initialBill.periodEnd ?? null,
            matchLevel: 'possible',
            reasons: ['selectedBill'],
            alreadyLinked: extractionResult.linkedUtilityId === initialBill.id,
            hasDocument: initialBill.documentExtractionId != null,
          },
          ...(extractionResult.matches ?? []),
        ];
      }
      setExtraction(extractionResult);
      setLinkedBill(null);
      const initialTarget = initialBill
        ? `existing:${initialBill.id}` as UtilityDocumentTarget
        : initialUtilityDocumentTarget(extractionResult);
      setTarget(initialTarget);
      setUsage(extractionResult.usage);
      const fields = extractionResult.fields;
      const extractedType = fields.serviceType ?? serviceType;
      const selectedService = services.find((service) => String(service.id) === assignmentServiceId);
      if (selectedService && selectedService.serviceType !== extractedType) {
        setAssignmentServiceId('');
        setAssignmentWarning(
          `A dokumentum típusa (${UTILITY_SERVICE_LABELS[extractedType]}) nem egyezik a kiválasztott szerződéssel. Válaszd ki, melyik ingatlanhoz és szerződéshez tartozik — nem találgatunk.`,
        );
      } else if (!selectedService && !assignmentKey && services.some((service) => service.serviceType === extractedType)) {
        setAssignmentWarning(
          'Válaszd ki, melyik ingatlanhoz és szerződéshez tartozik ez a számla. Ha egyikhez sem, hagyd hozzárendelésre várva.',
        );
      } else {
        setAssignmentWarning(null);
      }
      const recommendedMatch = extractionResult.matches?.find(
        (match) => `existing:${match.utilityId}` === initialTarget,
      );
      form.reset({
        type: recommendedMatch?.type
          ?? contractLabel
          ?? assignmentOptions.find((option) => option.key === assignmentKey)?.contractLabel
          ?? UTILITY_SERVICE_LABELS[extractedType],
        total: fields.total != null ? String(fields.total) : '',
        dueDate: fields.dueDate ?? '',
        periodStart: fields.periodStart ?? '',
        periodEnd: fields.periodEnd ?? '',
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

  const selectedMatch: UtilityDocumentMatch | null =
    extraction?.matches?.find((match) => `existing:${match.utilityId}` === target) ?? null;
  const selectedAssignment = assignmentOptions.find((option) => option.key === assignmentKey);
  const selectedMeterId = selectedAssignment?.meterId
    ?? (assignmentServiceId && Number(assignmentServiceId) === serviceId ? meterId : null);

  const reviewedFields = (values: DocumentFormValues): UtilityDocumentFields => {
    const fields = extraction?.fields;
    const settlementMode = values.settlementMode || null;
    return {
      ...fields,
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
    const match = extraction?.matches?.find(
      (item) => `existing:${item.utilityId}` === next,
    );
    if (match) {
      form.setValue('type', match.type, { shouldDirty: true });
      form.setValue('total', String(match.total), { shouldDirty: true });
      form.setValue('dueDate', match.dueDate, { shouldDirty: true });
      if (match.serviceId != null) setAssignmentServiceId(String(match.serviceId));
    } else if (next === 'new' && extraction) {
      form.setValue('total', extraction.fields.total != null ? String(extraction.fields.total) : '');
      form.setValue('dueDate', extraction.fields.dueDate ?? '');
      if (!form.getValues('type')) {
        form.setValue(
          'type',
          contractLabel
            ?? selectedAssignment?.contractLabel
            ?? UTILITY_SERVICE_LABELS[extraction.fields.serviceType ?? serviceType],
        );
      }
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
        matches: extraction.matches?.map((match) => ({ ...match, alreadyLinked: false })),
      });
      addNotification('A dokumentum kapcsolását visszavontam. A rezsitétel összege, fizetője és elosztása nem változott.', 'success');
    } catch (error) {
      const message = error instanceof Error && error.message !== 'undo failed'
        ? error.message
        : 'A kapcsolás visszavonása nem sikerült.';
      setErrorMessage(message);
      addNotification(message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const onSubmit = async (values: DocumentFormValues) => {
    if (linkedBill || extraction?.alreadyLinked) {
      onClose();
      return;
    }
    if (extraction && !target) {
      const message = 'Válaszd ki, meglévő tételhez kapcsoljuk, vagy kifejezetten új tételt hozunk létre.';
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

    if (extraction && selectedMatch) {
      setBusy('save');
      setErrorMessage(null);
      try {
        const attached = await utilitiesClient.attachDocumentDetailed(
          extraction.extractionId,
          selectedMatch.utilityId,
          {
            serviceId: assignmentServiceId ? Number(assignmentServiceId) : selectedMatch.serviceId ?? null,
            meterId: selectedMeterId ?? selectedMatch.meterId ?? null,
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
          linkedUtilityId: selectedMatch.utilityId,
          matches: extraction.matches?.map((match) => ({
            ...match,
            alreadyLinked: match.utilityId === selectedMatch.utilityId,
          })),
        });
        onSaved(attached.result.bill);
        addNotification(
          `Dokumentum kapcsolva a meglévő tételhez: ${selectedMatch.type}. Nem készült új tétel; a fizető, fizetési állapot és elosztás változatlan maradt.`,
          'success',
        );
      } catch (error) {
        const message = error instanceof Error && error.message !== 'link failed'
          ? error.message
          : 'A dokumentum meglévő tételhez kapcsolása nem sikerült.';
        setErrorMessage(message);
        addNotification(message, 'error');
      } finally {
        setBusy(null);
      }
      return;
    }

    if (!canCreateNew) {
      const message = 'Részleges résztvevőként csak a saját vagy veled közös meglévő tételhez kapcsolhatsz dokumentumot.';
      setErrorMessage(message);
      addNotification(message, 'error');
      return;
    }
    if (distribution === 'private' && !privateOwnerId) {
      addNotification('Magánköltségnél válaszd ki, ki viseli a teljes összeget.', 'error');
      return;
    }
    const total = numberOrNull(values.total);
    if (total == null || !values.dueDate) {
      addNotification('Az összeg és a határidő megadása kötelező a mentéshez.', 'error');
      return;
    }
    setBusy('save');
    try {
      const fields = reviewedFields(values);
      const res = await utilitiesClient.create({
        type:
          values.type
          || assignmentOptions.find((option) => option.key === assignmentKey)?.contractLabel
          || UTILITY_SERVICE_LABELS[serviceType],
        total,
        dueDate: values.dueDate,
        paidDate: null,
        paidBy: null,
        paidByUserId: null,
        splitRule: distribution === 'private' ? 'partner-private' : 'shared',
        partnerSharePercent: 50,
        splitParticipants: distribution === 'private' ? null : splitParticipants ?? null,
        privateOwnerUserId: distribution === 'private' ? Number(privateOwnerId) : null,
        serviceId: assignmentServiceId ? Number(assignmentServiceId) : null,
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
            serviceId: assignmentServiceId ? Number(assignmentServiceId) : null,
            meterId: selectedMeterId,
            fields,
          },
        );
        if (!attached.ok) {
          attachMessage = ` A dokumentum csatolása nem sikerült${attached.message ? `: ${attached.message}` : ''}. A számla ettől még mentve van.`;
        }
      }
      const assignedService = services.find((service) => String(service.id) === assignmentServiceId);
      const place = assignedService
        ? `${assignedService.propertyLabel ? `${assignedService.propertyLabel} · ` : ''}${assignedService.name}`
        : assignmentOptions.find((option) => option.key === assignmentKey)?.label
          ?? groupLabel
          ?? 'Hozzárendelésre vár';
      addNotification(`Új számla rögzítve ide: ${place}. A Rezsi tételek nézetben találod.${attachMessage}`, attachMessage ? 'error' : 'success');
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

  const limitReached = usage != null && usage.remaining <= 0;
  const coreLocked = Boolean(selectedMatch || linkedBill || extraction?.alreadyLinked);
  const formatMoney = (value: number) => `${new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 }).format(value)} Ft`;
  const formatDate = (value: string) => {
    const [year, month, day] = value.split('-');
    return year && month && day ? `${year}. ${month}. ${day}.` : value;
  };

  return (
    <Modal isOpen={open} onClose={onClose} title={initialBill ? `Számla csatolása: ${initialBill.type}` : 'Számla feltöltése'} size="lg">
      <div className="flex flex-col gap-4">
        <p className="text-sm leading-relaxed text-[#43546E]">
          {initialBill
            ? `A dokumentumot ehhez a meglévő tételhez kapcsoljuk: ${initialBill.type} · ${new Intl.NumberFormat('hu-HU', { maximumFractionDigits: 0 }).format(initialBill.total)} Ft · határidő ${initialBill.dueDate}. Nem készül új tétel.`
            : 'Opcionális segítség: képernyőkép vagy PDF a szolgáltatói appból. Nem kötelező — kézzel is rögzítheted, mentés csak jóváhagyás után történik. Pontos egyezésnél meglévő tételhez kapcsoljuk, duplikáció nélkül.'}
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
          className="min-h-11 font-bold"
          disabled={busy !== null || limitReached || usage?.configured === false}
          onClick={() => fileRef.current?.click()}
        >
          {busy === 'extract' ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <FileUp size={16} aria-hidden />}
          {busy === 'extract' ? 'Felismerés folyamatban…' : 'Képernyőkép / PDF feltöltése'}
        </Button>
        {errorMessage ? (
          <p className="inline-flex items-start gap-2 rounded-[12px] bg-[#FDECEC] p-3.5 text-[13px] font-semibold leading-relaxed text-[#7A1F2B]" role="alert">
            <AlertTriangle size={15} aria-hidden className="mt-0.5 shrink-0" /> {errorMessage}
          </p>
        ) : null}
        {limitReached ? (
          <p className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#9A5B06]">
            <AlertTriangle size={15} aria-hidden /> A havi AI-keret elfogyott — a kézi rögzítés továbbra is működik.
          </p>
        ) : null}

        {!extraction && !manualEntry && !initialBill ? (
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 self-start font-bold text-[#125E9F]"
            onClick={() => setManualEntry(true)}
          >
            Inkább kézzel rögzítem ebben az ablakban
          </Button>
        ) : null}

        {extraction || manualEntry ? (
        <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-3">
          {extraction ? (
            <fieldset className="min-w-0 rounded-[12px] border border-[#B9D2EA] bg-[#EEF5FC] p-3.5">
              <legend className="sr-only">Meglévő vagy új rezsitétel</legend>
              <p className="flex min-w-0 items-start gap-2 text-sm font-bold leading-snug text-[#13233B]">
                {extraction.alreadyLinked || linkedBill
                  ? <CheckCircle2 size={17} aria-hidden className="mt-0.5 shrink-0 text-[#1B7A43]" />
                  : <Link2 size={17} aria-hidden className="mt-0.5 shrink-0 text-[#125E9F]" />}
                <span className="min-w-0">
                  {linkedBill
                    ? `Kapcsolva a meglévő tételhez: ${linkedBill.type}`
                    : initialBill && selectedMatch?.utilityId === initialBill.id
                      ? `Ehhez a meglévő tételhez kapcsoljuk: ${initialBill.type}`
                      : utilityDocumentMatchHeading(extraction, selectedMatch)}
                  {selectedMatch
                    ? ` · ${formatMoney(selectedMatch.total)} · határidő ${formatDate(selectedMatch.dueDate)}`
                    : ''}
                </span>
              </p>
              {extraction.cached ? (
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#43546E]">
                  Ezt a dokumentumot már felismertük, ezért most nem fogyott újra az AI-keret.
                </p>
              ) : null}
              {initialBill && selectedMatch?.matchLevel !== 'exact' && !extraction.alreadyLinked ? (
                <p className="mt-1.5 inline-flex items-start gap-1.5 text-[13px] font-semibold leading-relaxed text-[#9A5B06]">
                  <AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0" />
                  A dokumentum összege vagy határideje nem pontosan egyezik ezzel a tétellel — kapcsolás előtt ellenőrizd.
                </p>
              ) : null}
              {selectedMatch ? (
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#43546E]">
                  Nem készül új tétel. A fizető, a fizetési állapot és az elosztás változatlan marad;
                  csak a dokumentum, az időszak, a tarifa/átalány adatok és a szerződés/óra kapcsolat kerül erre a tételre.
                </p>
              ) : (
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#43546E]">
                  Új tétel csak akkor készül, ha kifejezetten azt választod.
                </p>
              )}
              <div className="mt-3 flex flex-col gap-2">
                {(extraction.matches ?? []).map((match) => {
                  const payer = match.paidByUserId != null
                    ? members.find((member) => member.id === match.paidByUserId)?.name
                    : null;
                  return (
                    <label
                      key={match.utilityId}
                      className="flex min-h-11 min-w-0 cursor-pointer items-start gap-2.5 rounded-[10px] border border-[#D9E2EF] bg-white p-3 text-sm leading-snug text-[#13233B]"
                    >
                      <input
                        type="radio"
                        name="utility-document-target"
                        value={`existing:${match.utilityId}`}
                        checked={target === `existing:${match.utilityId}`}
                        disabled={Boolean(linkedBill || extraction.alreadyLinked)}
                        onChange={() => chooseTarget(`existing:${match.utilityId}`)}
                        className="mt-1 shrink-0"
                      />
                      <span className="min-w-0">
                        <span className="font-bold">
                          {match.matchLevel === 'exact' ? 'Pontos egyezés: ' : 'Lehetséges egyezés: '}
                          {match.type} · {formatMoney(match.total)} · határidő {formatDate(match.dueDate)}
                        </span>
                        <span className="mt-0.5 block text-[13px] text-[#43546E]">
                          {match.paidDate
                            ? `Fizetve: ${formatDate(match.paidDate)}${payer ? ` · fizető: ${payer}` : ''}`
                            : `Fizetetlen${payer ? ` · fizető: ${payer}` : ''}`}
                          {' · '}Elosztás: {utilityDocumentSplitLabel(match, members)}
                          {match.propertyLabel || match.serviceName
                            ? ` · ${[match.propertyLabel, match.serviceName].filter(Boolean).join(' · ')}`
                            : ''}
                        </span>
                      </span>
                    </label>
                  );
                })}
                {canCreateNew && !initialBill && !linkedBill && !extraction.alreadyLinked ? (
                  <label className="flex min-h-11 min-w-0 cursor-pointer items-start gap-2.5 rounded-[10px] border border-[#D9E2EF] bg-white p-3 text-sm leading-snug text-[#13233B]">
                    <input
                      type="radio"
                      name="utility-document-target"
                      value="new"
                      checked={target === 'new'}
                      onChange={() => chooseTarget('new')}
                      className="mt-1 shrink-0"
                    />
                    <span className="min-w-0">
                      <span className="font-bold">Új tételt hozok létre</span>
                      <span className="mt-0.5 block text-[13px] text-[#43546E]">
                        Csak akkor válaszd, ha ez valóban nem szerepel még a rezsit tételek között.
                      </span>
                    </span>
                  </label>
                ) : null}
                {!canCreateNew && (extraction.matches ?? []).length === 0 ? (
                  <p className="text-[13px] font-semibold leading-relaxed text-[#9A5B06]">
                    Nem találtam olyan saját vagy veled közös meglévő tételt, amelyhez kapcsolhatnád.
                  </p>
                ) : null}
              </div>
              {extraction.fields.settlementMode === 'advance' ? (
                <p className="mt-3 text-[13px] leading-relaxed text-[#43546E]">
                  Részszámla: az átalánymennyiség
                  {extraction.fields.advanceQuantity != null
                    ? ` (${extraction.fields.advanceQuantity}${extraction.fields.consumptionUnit ? ` ${extraction.fields.consumptionUnit}` : ''})`
                    : ''}
                  {' '}nem óraállás és nem valódi fogyasztás; az AI ügynök így kezeli.
                </p>
              ) : null}
              {linkedBill || extraction.alreadyLinked ? (
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3 min-h-11 font-bold"
                  disabled={busy !== null}
                  onClick={() => void undoLinkedDocument()}
                >
                  {busy === 'undo'
                    ? <Loader2 size={16} className="animate-spin" aria-hidden />
                    : <RotateCcw size={16} aria-hidden />}
                  Kapcsolás visszavonása
                </Button>
              ) : null}
            </fieldset>
          ) : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Ingatlan és szerződés">
              <NativeSelect
                aria-label="Ingatlan és szerződés"
                disabled={coreLocked}
                className="min-h-11"
                value={assignmentKey}
                onChange={(event) => {
                  const key = event.target.value;
                  setAssignmentKey(key);
                  const option = assignmentOptions.find((item) => item.key === key);
                  setAssignmentServiceId(option?.serviceId ? String(option.serviceId) : '');
                  setAssignmentWarning(null);
                }}
              >
                <option value="">Hozzárendelésre vár</option>
                {assignmentOptions
                  .filter((option) => !isInternetUtilityName(option.label))
                  .map((option) => (
                    <option key={option.key} value={option.key}>
                      {option.label}
                    </option>
                  ))}
                {assignmentOptions.length === 0
                  ? services
                      .filter((service) => !isInternetUtilityName(service.name))
                      .map((service) => (
                        <option key={service.id} value={`service:${service.id}`}>
                          {service.propertyLabel ? `${service.propertyLabel} · ` : ''}{service.name}
                        </option>
                      ))
                  : null}
              </NativeSelect>
            </FormField>
            <FormField label="Díj elosztása">
              <NativeSelect
                aria-label="Díj elosztása"
                disabled={coreLocked}
                className="min-h-11"
                value={distribution}
                onChange={(event) => setDistribution(event.target.value as 'shared' | 'private')}
              >
                <option value="shared">
                  Közös{ splitParticipants?.length ? ` (${splitParticipants.map((p) => `${p.percent}%`).join(' / ')})` : '' }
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
          {assignmentWarning ? (
            <p className="inline-flex items-start gap-2 rounded-[12px] bg-[#FCF0DC] p-3.5 text-[13px] font-semibold leading-relaxed text-[#9A5B06]" role="alert">
              <AlertTriangle size={15} aria-hidden className="mt-0.5 shrink-0" /> {assignmentWarning}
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
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {renderField('total', 'number', coreLocked)}
            {renderField('dueDate', 'date', coreLocked)}
          </div>
          <details className="min-w-0 rounded-[10px] border border-[#D9E2EF] p-3">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold text-[#125E9F]">
              További adatok (időszak, fogyasztás, tarifa)
            </summary>
          <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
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
            <p className="inline-flex items-center gap-2 text-[13px] leading-relaxed text-[#43546E]">
              <Camera size={15} aria-hidden className="shrink-0" />
              A sárgával jelölt mezőket az AI bizonytalanul ismerte fel. Javítsd őket, majd hagyd
              jóvá a kapcsolást vagy az új tétel létrehozását.
            </p>
          ) : null}
          <ModalFormFooter
            onCancel={onClose}
            cancelLabel={linkedBill || extraction?.alreadyLinked ? 'Bezárás' : 'Mégse'}
            submitLabel={
              linkedBill || extraction?.alreadyLinked
                ? 'Rendben, bezárom'
                : extraction
                  ? selectedMatch
                    ? 'Meglévő tételhez kapcsolom'
                    : target === 'new'
                      ? 'Új tételt hozok létre és csatolom'
                      : 'Válassz meglévő vagy új tételt'
                  : 'Kézi rögzítés mentése'
            }
            submitDisabled={Boolean(extraction && !target && !linkedBill)}
            loading={busy === 'save'}
          />
        </form>
        ) : null}
      </div>
    </Modal>
  );
}
