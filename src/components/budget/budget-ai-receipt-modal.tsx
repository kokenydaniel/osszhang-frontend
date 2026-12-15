'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import classNames from 'classnames';
import { AlertTriangle, Camera, Check, ImageUp, Loader2, ReceiptText } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DatePicker } from '@/components/ui/DatePicker';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { NativeSelect } from '@/components/ui/native-select';
import { ModalFormFooter } from '@/components/design/ModalFormFooter';
import { aiReceiptClient, budgetClient, sharingClient } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import { today as todayIso } from '@/utils/dates';
import { formatDate, formatHUF } from '@/utils';
import { budgetCalculations } from '@/calculations/budget';
import { transactionSharingFields } from '@/calculations/sharing';
import {
  AI_RECEIPT_ACCEPT,
  defaultReceiptDestination,
  findNewLedgerEntryId,
  validateAiReceiptFile,
} from '@/helpers/ai-receipt';
import { useAuthStore } from '@/stores/useAuthStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import type {
  AiReceiptExtraction,
  AiReceiptField,
  AiReceiptUsage,
  CashTransaction,
  HouseholdSharing,
} from '@/types';

type ReceiptFormValues = {
  merchant: string;
  date: string;
  amount: string;
  currency: string;
  category: string;
  /** 'new' = brand-new expense item, otherwise an envelope (keret) id. */
  destination: string;
};

type AttachRetry = {
  receiptId: number;
  target: { transactionId: number } | { ledgerEntryId: number };
  savedTx: CashTransaction;
};

type BudgetAiReceiptModalProps = {
  open: boolean;
  onClose: () => void;
  categories: string[];
  /** Envelopes of the selected month the receipt can land in. */
  frames: CashTransaction[];
  exchangeRates: Record<string, number>;
  activeWalletId: number | null;
  /** Saved (or updated) transaction; the page merges it into the list. */
  onSaved: (tx: CashTransaction) => void;
};

/**
 * "Nyugta fotózása": photo/upload -> AI extraction -> the user checks
 * and edits every field (uncertain ones are yellow) -> save as a
 * költésnapló entry in an envelope or as a new expense item -> the
 * receipt image is attached to that item and stays next to it.
 * Nothing is saved without the user's explicit Mentés.
 */
export function BudgetAiReceiptModal({
  open,
  onClose,
  categories,
  frames,
  exchangeRates,
  activeWalletId,
  onSaved,
}: BudgetAiReceiptModalProps) {
  const { addNotification } = useNotificationStore();
  const currentUserId = useAuthStore((s) => s.user?.id);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const destinationTouchedRef = useRef(false);

  const [step, setStep] = useState<'pick' | 'extracting' | 'review'>('pick');
  const [usage, setUsage] = useState<AiReceiptUsage | null>(null);
  const [usageError, setUsageError] = useState<string | null>(null);
  const [extraction, setExtraction] = useState<AiReceiptExtraction | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [attachRetry, setAttachRetry] = useState<AttachRetry | null>(null);
  const [sharing, setSharing] = useState<HouseholdSharing | null>(null);

  const form = useForm<ReceiptFormValues>({
    defaultValues: {
      merchant: '',
      date: todayIso(),
      amount: '',
      currency: 'HUF',
      category: categories[0] ?? '',
      destination: 'new',
    },
  });
  const category = form.watch('category');
  const destination = form.watch('destination');
  const amountValue = form.watch('amount');

  const resetAll = useCallback(() => {
    setStep('pick');
    setExtraction(null);
    setPickedFile(null);
    setError(null);
    setSaving(false);
    setAttachRetry(null);
    destinationTouchedRef.current = false;
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    form.reset({
      merchant: '',
      date: todayIso(),
      amount: '',
      currency: 'HUF',
      category: categories[0] ?? '',
      destination: 'new',
    });
  }, [categories, form]);

  useEffect(() => {
    if (!open) return;
    resetAll();
    let cancelled = false;
    void aiReceiptClient.getUsage().then(([status, body]) => {
      if (cancelled) return;
      if (status === StatusCodes.Http200) {
        setUsage(body as AiReceiptUsage);
        setUsageError(null);
      } else {
        setUsage(null);
        setUsageError((body as { message: string }).message);
      }
    });
    void sharingClient
      .getSharing()
      .then((res) => {
        if (!cancelled) setSharing(res && res[0] === StatusCodes.Http200 ? res[1] : null);
      })
      .catch(() => {
        if (!cancelled) setSharing(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, resetAll]);

  // Revoke the preview object URL when the modal unmounts for good.
  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  const categoryOptions = useMemo(() => {
    const extracted = extraction?.categoryName;
    const base = extracted && !categories.includes(extracted)
      ? [...categories, extracted]
      : categories;
    return category && !base.includes(category) ? [...base, category] : base;
  }, [categories, category, extraction?.categoryName]);

  const selectedFrame = useMemo(
    () => frames.find((frame) => String(frame.id) === destination) ?? null,
    [destination, frames],
  );
  const frameRemainingAfter = useMemo(() => {
    if (!selectedFrame) return null;
    const spent = budgetCalculations.ledgerSpentAmount(
      selectedFrame,
      exchangeRates,
      selectedFrame.currency,
    );
    const amount = Number(amountValue.replace(',', '.')) || 0;
    return selectedFrame.amount - spent - amount;
  }, [amountValue, exchangeRates, selectedFrame]);

  const limitReached = usage !== null && usage.remaining <= 0;
  const notConfigured = usage !== null && !usage.configured;
  const pickDisabled = limitReached || notConfigured;

  async function runExtract(file: File) {
    setStep('extracting');
    setError(null);
    const [status, body] = await aiReceiptClient.extract(file);
    if (status !== StatusCodes.Http200) {
      const failure = body as { message: string; usage?: AiReceiptUsage };
      if (failure.usage) setUsage(failure.usage);
      setError(failure.message);
      setStep('pick');
      return;
    }
    const result = body as AiReceiptExtraction;
    setExtraction(result);
    setUsage(result.usage);
    destinationTouchedRef.current = false;
    form.reset({
      merchant: result.merchant ?? '',
      date: result.date ?? todayIso(),
      amount: result.amount !== null ? String(result.amount) : '',
      currency: result.currency || 'HUF',
      category: result.categoryName ?? categories[0] ?? '',
      destination: defaultReceiptDestination(frames, result.categoryName),
    });
    setStep('review');
  }

  function handlePicked(fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file) return;
    const validationError = validateAiReceiptFile(file);
    if (validationError) {
      setError(validationError);
      return;
    }
    setPickedFile(file);
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    void runExtract(file);
  }

  async function attachAndFinish(retry: AttachRetry) {
    const [status, body] = await aiReceiptClient.attach(retry.receiptId, retry.target);
    if (status !== StatusCodes.Http200) {
      setAttachRetry(retry);
      setError(
        `A tétel mentve van, de a nyugtakép csatolása nem sikerült: ${(body as { message: string }).message}`,
      );
      return false;
    }
    setAttachRetry(null);
    onSaved(retry.savedTx);
    addNotification('Nyugta rögzítve, a kép a tétel mellett marad.', 'success');
    onClose();
    return true;
  }

  const submit = form.handleSubmit(async (values) => {
    if (!extraction || saving) return;
    const amount = Number(values.amount.replace(',', '.'));
    if (!values.merchant.trim()) {
      form.setError('merchant', { message: 'Add meg a bolt / szolgáltató nevét.' });
      return;
    }
    if (!amount || amount <= 0) {
      form.setError('amount', { message: 'Az összeg legalább 1 Ft kell legyen.' });
      return;
    }
    if (!values.date) {
      form.setError('date', { message: 'Add meg a vásárlás dátumát.' });
      return;
    }
    if (!values.category) {
      form.setError('category', { message: 'Válassz kategóriát.' });
      return;
    }

    setSaving(true);
    setError(null);
    try {
      // A previous attempt already saved the item; only the image
      // attach is retried, never the item itself (no duplicates).
      if (attachRetry) {
        await attachAndFinish(attachRetry);
        return;
      }

      if (selectedFrame) {
        const beforeIds = new Set((selectedFrame.subItems ?? []).map((item) => item.id));
        const res = await budgetClient.addItem(selectedFrame.id, {
          date: values.date,
          amount: -Math.abs(amount),
          reason: values.merchant.trim(),
        });
        if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
          setError('A költés mentése nem sikerült. Próbáld újra.');
          return;
        }
        const ledgerEntryId = findNewLedgerEntryId(beforeIds, res[1].subItems);
        if (ledgerEntryId === null) {
          onSaved(res[1]);
          setError('A költés mentve van, de a nyugtakép csatolásához nem található a tétel.');
          return;
        }
        await attachAndFinish({
          receiptId: extraction.receiptId,
          target: { ledgerEntryId },
          savedTx: res[1],
        });
        return;
      }

      const res = await budgetClient.create({
        type: 'expense',
        description: values.merchant.trim(),
        category: values.category,
        amount: Math.abs(amount),
        currency: values.currency || 'HUF',
        dueDate: values.date,
        paidDate: values.date,
        isBudget: false,
        isReserve: false,
        walletId: activeWalletId ?? undefined,
        ...transactionSharingFields({
          mode: sharing?.mode,
          type: 'expense',
          payerUserId: currentUserId ?? null,
          sharingRule: '',
        }),
      });
      if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
        setError('A tétel mentése nem sikerült. Próbáld újra.');
        return;
      }
      await attachAndFinish({
        receiptId: extraction.receiptId,
        target: { transactionId: Number(res[1].id) },
        savedTx: res[1],
      });
    } finally {
      setSaving(false);
    }
  });

  const uncertain = (field: AiReceiptField) =>
    extraction?.uncertainFields.includes(field) ?? false;

  const fieldShell = (field: AiReceiptField, label: string, children: React.ReactNode, hint?: string) => (
    <div
      className={classNames(
        'min-w-0 space-y-1.5',
        uncertain(field) && 'rounded-[10px] border border-[#E8C766] bg-[#FFF7E0] p-2.5',
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <FieldLabel hint={hint}>{label}</FieldLabel>
        {uncertain(field) ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FDF0DC] px-2 py-0.5 text-[11px] font-bold text-[#9A5F04]">
            <AlertTriangle size={11} /> Ellenőrizd
          </span>
        ) : null}
      </div>
      {children}
    </div>
  );

  const usageLine = usage ? (
    <p className="text-[13px] text-[#6E6A82]">
      Ebben a hónapban: <b className="text-[#211D33]">{usage.used} / {usage.limit}</b> nyugta
      {usage.remaining > 0 ? ` · még ${usage.remaining} fér bele` : ' · a havi limit betelt'}
    </p>
  ) : usageError ? (
    <p className="text-[13px] text-[#9A5F04]">{usageError}</p>
  ) : (
    <p className="text-[13px] text-[#6E6A82]">Havi keret betöltése…</p>
  );

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title="Nyugta fotózása"
      icon={<ReceiptText size={18} />}
      description="Fotózd le a nyugtát, az AI kitölti a mezőket, te ellenőrzöd és mented. Semmi nem mentődik magától."
      contentKey={step}
    >
      <input
        ref={cameraInputRef}
        type="file"
        className="hidden"
        accept={AI_RECEIPT_ACCEPT}
        capture="environment"
        aria-label="Nyugta fotózása kamerával"
        onChange={(e) => {
          handlePicked(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={uploadInputRef}
        type="file"
        className="hidden"
        accept={AI_RECEIPT_ACCEPT}
        aria-label="Nyugtakép kiválasztása"
        onChange={(e) => {
          handlePicked(e.target.files);
          e.target.value = '';
        }}
      />

      {step !== 'review' ? (
        <div className="flex min-w-0 flex-col gap-3">
          {usageLine}
          {notConfigured ? (
            <p className="rounded-[10px] border border-[#F2DCAE] bg-[#FDF0DC] px-3.5 py-3 text-sm text-[#9A5F04]">
              Az AI nyugta nincs beállítva, ezért most nem használható.
            </p>
          ) : null}
          {limitReached && !notConfigured ? (
            <p className="rounded-[10px] border border-[#F2DCAE] bg-[#FDF0DC] px-3.5 py-3 text-sm text-[#9A5F04]">
              Elérted a havi AI nyugta limitet ({usage?.used}/{usage?.limit}). Próbáld újra a
              következő hónapban, addig kézzel rögzítheted a tételt.
            </p>
          ) : null}
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
            <img
              src={previewUrl}
              alt="A kiválasztott nyugta képe"
              className="max-h-64 w-full rounded-[10px] border border-[#E6E3F2] object-contain"
            />
          ) : null}
          {error ? (
            <p className="rounded-[10px] border border-[#F3C2C8] bg-[#FDEBEC] px-3.5 py-3 text-sm text-[#B42332]">
              {error}
            </p>
          ) : null}
          {step === 'extracting' ? (
            <p className="flex items-center gap-2 text-sm font-bold text-[#5748D6]">
              <Loader2 size={16} className="animate-spin" /> Az AI olvassa a nyugtát…
            </p>
          ) : (
            <div className="grid min-w-0 grid-cols-1 gap-2 min-[420px]:grid-cols-2">
              <Button
                type="button"
                className="min-h-11 min-w-0 w-full"
                disabled={pickDisabled}
                onClick={() => cameraInputRef.current?.click()}
              >
                <Camera size={16} /> Nyugta fotózása
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 min-w-0 w-full"
                disabled={pickDisabled}
                onClick={() => uploadInputRef.current?.click()}
              >
                <ImageUp size={16} /> Kép kiválasztása
              </Button>
            </div>
          )}
          {error && pickedFile && step === 'pick' && !pickDisabled ? (
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-full"
              onClick={() => void runExtract(pickedFile)}
            >
              Ugyanez a kép újra
            </Button>
          ) : null}
          <p className="text-[13px] leading-relaxed text-[#6E6A82]">
            A kép csak akkor kerül feldolgozásra, ha te indítod. Mentés után a nyugta képe a
            tétel mellett marad, később is megnézheted.
          </p>
          <Button type="button" variant="outline" className="min-h-11 w-full" onClick={onClose}>
            Mégse
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex min-w-0 flex-col gap-3">
          {usageLine}
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
            <img
              src={previewUrl}
              alt="A beolvasott nyugta képe"
              className="max-h-44 w-full rounded-[10px] border border-[#E6E3F2] object-contain"
            />
          ) : null}
          {extraction && extraction.uncertainFields.length > 0 ? (
            <p className="rounded-[10px] border border-[#E8C766] bg-[#FFF7E0] px-3.5 py-3 text-sm text-[#9A5F04]">
              A sárgán jelölt mezőket az AI bizonytalanul olvasta ki — mentés előtt ellenőrizd
              őket.
            </p>
          ) : null}
          {extraction?.duplicate.exists ? (
            <p className="rounded-[10px] border border-[#F2DCAE] bg-[#FDF0DC] px-3.5 py-3 text-sm text-[#9A5F04]">
              <b>Lehet, hogy duplikáció:</b>{' '}
              {extraction.duplicate.message ??
                'azonos összegű kiadás már szerepel a közeli napokban.'}
              {extraction.duplicate.matchedAmount !== null
                ? ` (${formatHUF(extraction.duplicate.matchedAmount)}${
                    extraction.duplicate.matchedDate
                      ? `, ${formatDate(extraction.duplicate.matchedDate)}`
                      : ''
                  })`
                : ''}{' '}
              Ha mégis új vásárlás, mentheted.
            </p>
          ) : null}
          {error ? (
            <p className="rounded-[10px] border border-[#F3C2C8] bg-[#FDEBEC] px-3.5 py-3 text-sm text-[#B42332]">
              {error}
            </p>
          ) : null}

          {fieldShell(
            'merchant',
            'Bolt / szolgáltató',
            <>
              <Input
                placeholder="pl. Heti bevásárlás helye"
                className="min-h-11"
                {...form.register('merchant')}
              />
              {form.formState.errors.merchant ? (
                <p className="text-xs text-destructive">{form.formState.errors.merchant.message}</p>
              ) : null}
            </>,
          )}

          <div className="grid min-w-0 grid-cols-1 gap-3 min-[420px]:grid-cols-2">
            {fieldShell(
              'amount',
              'Összeg',
              <>
                <div className="flex min-w-0 gap-2">
                  <Input
                    type="number"
                    placeholder="0"
                    step="any"
                    inputMode="decimal"
                    className="min-h-11 min-w-0 flex-1"
                    {...form.register('amount')}
                  />
                  <NativeSelect
                    className="min-h-11"
                    wrapperClassName="w-24 shrink-0"
                    aria-label="Pénznem"
                    {...form.register('currency')}
                    value={form.watch('currency')}
                  >
                    <option value="HUF">HUF</option>
                    <option value="EUR">EUR</option>
                    <option value="USD">USD</option>
                  </NativeSelect>
                </div>
                {form.formState.errors.amount ? (
                  <p className="text-xs text-destructive">{form.formState.errors.amount.message}</p>
                ) : null}
              </>,
            )}
            {fieldShell(
              'date',
              'Dátum',
              <>
                <Controller
                  control={form.control}
                  name="date"
                  render={({ field }) => (
                    <DatePicker value={field.value} onChange={field.onChange} placeholder="Válassz dátumot" />
                  )}
                />
                {form.formState.errors.date ? (
                  <p className="text-xs text-destructive">{form.formState.errors.date.message}</p>
                ) : null}
              </>,
            )}
          </div>

          {fieldShell(
            'category',
            'Kategória',
            <>
              <NativeSelect
                className="min-h-11"
                wrapperClassName="min-w-0"
                {...form.register('category', {
                  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
                    if (!destinationTouchedRef.current) {
                      form.setValue(
                        'destination',
                        defaultReceiptDestination(frames, e.target.value),
                      );
                    }
                  },
                })}
                value={category}
              >
                {categoryOptions.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </NativeSelect>
              {form.formState.errors.category ? (
                <p className="text-xs text-destructive">{form.formState.errors.category.message}</p>
              ) : null}
            </>,
          )}

          <div className="min-w-0 space-y-1.5">
            <FieldLabel hint="Keretbe mentve a költésnaplóba kerül; új tételként külön kiadás lesz, kifizetve a nyugta dátumával.">
              Hova kerüljön?
            </FieldLabel>
            <NativeSelect
              className="min-h-11"
              wrapperClassName="min-w-0"
              {...form.register('destination', {
                onChange: () => {
                  destinationTouchedRef.current = true;
                },
              })}
              value={destination}
            >
              {frames.map((frame) => (
                <option key={String(frame.id)} value={String(frame.id)}>
                  {frame.category} · {frame.description} keret
                </option>
              ))}
              <option value="new">Új kiadás tételként</option>
            </NativeSelect>
            {selectedFrame && frameRemainingAfter !== null ? (
              <p className="text-[13px] text-[#6E6A82]">
                {frameRemainingAfter >= 0
                  ? `Keretből maradna: ${formatHUF(Math.round(frameRemainingAfter))}`
                  : `Túllépnénk a keretet ${formatHUF(Math.round(Math.abs(frameRemainingAfter)))} összeggel`}
              </p>
            ) : null}
          </div>

          <ModalFormFooter
            onCancel={onClose}
            cancelLabel="Mégse"
            submitLabel={attachRetry ? 'Kép csatolása újra' : 'Mentés'}
            submitIcon={<Check size={13} />}
            loading={saving}
            loadingLabel="Mentés…"
          />
        </form>
      )}
    </Modal>
  );
}
