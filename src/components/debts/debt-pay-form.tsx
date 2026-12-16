'use client';

import { useEffect, useRef } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import classNames from 'classnames';
import { formatHUF, formatDate } from '@/utils';
import { yearMonthPrefix } from '@/utils/dates';
import { DatePicker } from '@/components/ui/DatePicker';
import { IconPod, ModalFormFooter, ObjectDetails, InsightBanner } from '@/components/design';
import { Input } from '@/components/ui/input';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { HELP } from '@/config/help';
import {
  Banknote,
  CalendarDays,
  CheckCircle2,
  PiggyBank,
  ReceiptText,
  RefreshCw,
} from 'lucide-react';
import { debtsCalculations } from '@/calculations/debts';
import type { Debt, DebtInstallmentPayment, DebtPaymentKind } from '@/types';
import {
  estimateDebtPaymentBreakdown,
  findInstallmentPaymentsForPeriod,
  formatInstallmentPeriodLabel,
  paymentKind,
  resolveLastInstallmentPaidAt,
} from '@/helpers/debt-installment-payments';

export type DebtPayFormValues = {
  payKind: DebtPaymentKind;
  payAmount: string;
  payDate: string;
  payNote: string;
  principalAmount: string;
  interestAmount: string;
  feeAmount: string;
};

type DebtPayFormProps = {
  form: UseFormReturn<DebtPayFormValues>;
  debt: Debt;
  selectedYear: number;
  selectedMonth: number;
  editingPayment?: DebtInstallmentPayment | null;
  onCancel: () => void;
  onSubmit: ReturnType<UseFormReturn<DebtPayFormValues>['handleSubmit']>;
};

function parseAmount(raw: string): number {
  const value = Number(String(raw).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(value) ? value : 0;
}

export function DebtPayForm({
  form,
  debt,
  selectedYear,
  selectedMonth,
  editingPayment = null,
  onCancel,
  onSubmit,
}: DebtPayFormProps) {
  const {
    register,
    watch,
    setValue,
    formState: { errors, isSubmitting, dirtyFields },
  } = form;

  const payKind = watch('payKind');
  const payAmount = watch('payAmount');
  const payDate = watch('payDate');
  const principalAmount = watch('principalAmount');
  const interestAmount = watch('interestAmount');
  const feeAmount = watch('feeAmount');

  const remaining = debtsCalculations.remaining(debt);
  const period = yearMonthPrefix(selectedYear, selectedMonth);
  const periodLabel = formatInstallmentPeriodLabel(period);
  const existingInstallments = findInstallmentPaymentsForPeriod(
    debt,
    selectedYear,
    selectedMonth,
  ).filter((row) => row.id == null || row.id !== editingPayment?.id);
  const parsedAmount = debtsCalculations.parsePaymentAmount(payAmount);
  const breakdownSum =
    parseAmount(principalAmount) + parseAmount(interestAmount) + parseAmount(feeAmount);
  const breakdownDiff = parsedAmount === null ? null : breakdownSum - parsedAmount;
  const breakdownMatches = breakdownDiff !== null && Math.abs(breakdownDiff) <= 0.01;
  const duplicateInstallment =
    payKind === 'installment' && existingInstallments.length > 0;
  const willFullyPay =
    parsedAmount !== null &&
    parseAmount(principalAmount) >= remaining &&
    remaining > 0 &&
    !editingPayment;
  const lastPaidAt = resolveLastInstallmentPaidAt(debt);

  // The split is auto-estimated from amount + kind until the user edits
  // it by hand; after that their numbers stay and the sum check guards
  // against a mismatch.
  const breakdownTouched =
    !!dirtyFields.principalAmount ||
    !!dirtyFields.interestAmount ||
    !!dirtyFields.feeAmount;
  const lastEstimatedFor = useRef<string>('');
  useEffect(() => {
    const signature = `${payKind}:${payAmount}:${editingPayment?.id ?? 'new'}`;
    if (lastEstimatedFor.current === signature) return;
    const firstForThisPayment = !lastEstimatedFor.current.endsWith(
      `:${editingPayment?.id ?? 'new'}`,
    );
    lastEstimatedFor.current = signature;
    if (breakdownTouched || parsedAmount === null) return;
    // Opening the editor keeps the stored split; only a later amount or
    // kind change re-estimates.
    if (editingPayment && firstForThisPayment) return;
    const estimate = estimateDebtPaymentBreakdown(debt, parsedAmount, payKind, {
      remainingBefore: editingPayment
        ? remaining + (Number(editingPayment.principalAmount) || 0)
        : undefined,
    });
    setValue('principalAmount', String(estimate.principalAmount), { shouldDirty: false });
    setValue('interestAmount', String(estimate.interestAmount), { shouldDirty: false });
    setValue('feeAmount', String(estimate.feeAmount), { shouldDirty: false });
  }, [
    breakdownTouched,
    debt,
    editingPayment,
    parsedAmount,
    payAmount,
    payKind,
    remaining,
    setValue,
  ]);

  const kindOptions: Array<{
    kind: DebtPaymentKind;
    label: string;
    hint: string;
    icon: typeof ReceiptText;
  }> = [
    {
      kind: 'installment',
      label: 'Részlet',
      hint: `${periodLabel} havi részlete`,
      icon: ReceiptText,
    },
    {
      kind: 'extra',
      label: 'Előtörlesztés',
      hint: 'A részleten felüli plusz befizetés',
      icon: PiggyBank,
    },
  ];

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      {errors.root?.message ? (
        <p className="text-sm text-destructive" role="alert">
          {errors.root.message}
        </p>
      ) : null}
      <ObjectDetails
        compact
        columns={2}
        groups={[
          {
            items: [
              { label: 'Hátralévő', value: formatHUF(remaining) },
              { label: 'Eredeti összeg', value: formatHUF(Number(debt.targetAmount)) },
              {
                label: 'Havi részlet',
                value: debt.minimumPayment ? formatHUF(Number(debt.minimumPayment)) : '—',
              },
              {
                label: 'Kamat',
                value: debt.annualInterestRate ? `${debt.annualInterestRate}% / év` : '—',
              },
            ],
          },
        ]}
        className="rounded-[10px] border border-[#D9E2EF] bg-white p-4"
      />

      <div className="space-y-2">
        <FieldLabel info={HELP.debts.payKind}>Befizetés típusa</FieldLabel>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Befizetés típusa">
          {kindOptions.map((option) => {
            const Icon = option.icon;
            const active = payKind === option.kind;
            return (
              <button
                key={option.kind}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setValue('payKind', option.kind, { shouldDirty: true })}
                className={classNames(
                  'flex min-h-11 min-w-0 items-start gap-2.5 rounded-[10px] border p-3 text-left transition-colors',
                  active
                    ? 'border-[#1673C4] bg-[#E3EEF9] ring-1 ring-[#1673C4]/30'
                    : 'border-[#D9E2EF] bg-white hover:bg-[#EEF4FB]',
                )}
              >
                <IconPod icon={Icon} tone="primary" />
                <span className="min-w-0">
                  <span className="block text-sm font-bold leading-tight text-[#13233B]">
                    {option.label}
                  </span>
                  <span className="mt-0.5 block text-xs leading-snug text-[#5A6B84]">
                    {option.hint}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2 rounded-[10px] border border-[#D9E2EF] bg-[#E3EEF9] p-4">
        <div className="flex items-start gap-2.5">
          <IconPod icon={CalendarDays} tone="primary" />
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-medium text-foreground">
              Törlesztési hónap: <span className="text-primary">{periodLabel}</span>
            </p>
            <p className="text-[0.72rem] leading-relaxed text-muted-foreground">
              Egy befizetés, egy nyilvántartás: ugyanaz a rekord csökkenti a tartozást és
              jelenik meg a költségvetésben is — nem kell külön rögzíteni.
            </p>
          </div>
        </div>
        {existingInstallments.length > 0 ? (
          <InsightBanner
            tone="warning"
            title={
              duplicateInstallment
                ? 'Erre a hónapra már van részlet'
                : 'A havi részlet már rögzítve van'
            }
          >
            {existingInstallments.map((row, index) => (
              <span key={`${row.id ?? index}-${row.paidAt}-${row.amount}`}>
                {index > 0 ? ' · ' : ''}
                {formatHUF(row.amount)}
                {row.paidAt ? ` (${formatDate(row.paidAt)})` : ''}
              </span>
            ))}
            {duplicateInstallment
              ? '. Ugyanarra a hónapra nem rögzíthető második részlet — ha ez plusz pénz, válaszd az Előtörlesztést.'
              : '. Ez a befizetés előtörlesztésként kerül mellé.'}
          </InsightBanner>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
        <div className="space-y-1.5">
          <FieldLabel info={HELP.debts.payAmount}>Összeg (Ft)</FieldLabel>
          <Input
            type="number"
            inputMode="decimal"
            step="any"
            min={0}
            placeholder="0"
            aria-label="Befizetés összege forintban"
            className="max-md:h-11"
            {...register('payAmount', { required: 'Kötelező mező' })}
          />
          {errors.payAmount?.message ? (
            <p className="text-xs text-destructive">{errors.payAmount.message}</p>
          ) : debt.minimumPayment &&
            payKind === 'installment' &&
            Number(payAmount) > 0 &&
            Number(payAmount) !== Number(debt.minimumPayment) ? (
            <p className="text-[0.7rem] text-muted-foreground">
              Eltér a havi részlettől ({formatHUF(debt.minimumPayment)})
            </p>
          ) : null}
        </div>
        <div className="space-y-1.5">
          <FieldLabel info={HELP.debts.payDate}>Befizetés napja</FieldLabel>
          <DatePicker
            value={payDate}
            onChange={(value) => setValue('payDate', value, { shouldDirty: true })}
          />
          <p className="text-[0.7rem] text-muted-foreground">
            Mikor történt a tényleges befizetés
            {payDate ? `: ${formatDate(payDate)}` : ''}.
          </p>
        </div>
      </div>

      <fieldset className="space-y-2 rounded-[10px] border border-[#D9E2EF] bg-[#F7F9FC] p-4">
        <legend className="px-1 text-sm font-bold text-[#13233B]">
          Az összeg bontása
        </legend>
        <p className="text-xs leading-relaxed text-[#5A6B84]">
          {payKind === 'extra'
            ? 'Előtörlesztésnél alapból az egész összeg tőke. Ha a bank díjat vont le, írd át.'
            : 'Becslés: a kamat a hátralévő összeg egy havi kamata, a maradék tőke. A banki értesítő alapján átírhatod.'}
        </p>
        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
          <div className="space-y-1.5">
            <FieldLabel info={HELP.debts.payPrincipal}>Tőke (Ft)</FieldLabel>
            <Input
              type="number"
              inputMode="decimal"
              step="any"
              min={0}
              aria-label="Tőke forintban"
              className="max-md:h-11"
              {...register('principalAmount')}
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel info={HELP.debts.payInterest}>Kamat (Ft)</FieldLabel>
            <Input
              type="number"
              inputMode="decimal"
              step="any"
              min={0}
              aria-label="Kamat forintban"
              className="max-md:h-11"
              {...register('interestAmount')}
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel info={HELP.debts.payFee}>Díj (Ft)</FieldLabel>
            <Input
              type="number"
              inputMode="decimal"
              step="any"
              min={0}
              aria-label="Díj forintban"
              className="max-md:h-11"
              {...register('feeAmount')}
            />
          </div>
        </div>
        {parsedAmount !== null ? (
          <p
            className={classNames(
              'text-xs font-medium tabular-nums',
              breakdownMatches ? 'text-[#177A4C]' : 'text-[#B42332]',
            )}
            role={breakdownMatches ? undefined : 'alert'}
          >
            Tőke + kamat + díj = {formatHUF(breakdownSum)}
            {breakdownMatches
              ? ' — egyezik az összeggel.'
              : ` — ${formatHUF(Math.abs(breakdownDiff ?? 0))} ${
                  (breakdownDiff ?? 0) > 0 ? 'több' : 'kevesebb'
                }, mint a befizetés összege (${formatHUF(parsedAmount)}).`}
          </p>
        ) : null}
        {errors.principalAmount?.message ? (
          <p className="text-xs text-destructive">{errors.principalAmount.message}</p>
        ) : null}
      </fieldset>

      {parsedAmount !== null && payDate ? (
        <InsightBanner tone="success" icon={CheckCircle2} title="Rögzítés előnézet">
          {formatHUF(parsedAmount)} ·{' '}
          {payKind === 'extra' ? 'előtörlesztés' : `${periodLabel} havi részlet`} · befizetve{' '}
          {formatDate(payDate)}
          {willFullyPay ? ' · a tartozás ezzel rendezve lesz' : ''}. Mentés után a
          Tartozások és a Költségvetés oldalon is ez az egy befizetés látszik.
        </InsightBanner>
      ) : null}
      {remaining <= 0 && lastPaidAt && !editingPayment ? (
        <InsightBanner tone="success" icon={CheckCircle2} title="Teljesen kifizetve">
          Ez a tartozás már rendezve ({formatDate(lastPaidAt)}).
        </InsightBanner>
      ) : null}

      <div className="space-y-1.5">
        <FieldLabel info={HELP.debts.payNote}>Megjegyzés</FieldLabel>
        <Input
          placeholder={
            editingPayment && paymentKind(editingPayment) === 'extra'
              ? 'pl. Bónuszból előtörlesztés'
              : 'pl. Júniusi részlet'
          }
          {...register('payNote')}
        />
      </div>

      <ModalFormFooter
        onCancel={onCancel}
        submitLabel={editingPayment ? 'Befizetés mentése' : 'Befizetés rögzítése'}
        submitIcon={
          isSubmitting ? (
            <RefreshCw size={13} className="animate-spin" />
          ) : (
            <Banknote size={13} />
          )
        }
        loading={isSubmitting}
        submitDisabled={duplicateInstallment || (parsedAmount !== null && !breakdownMatches)}
      />
    </form>
  );
}
