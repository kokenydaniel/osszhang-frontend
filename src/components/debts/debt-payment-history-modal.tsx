'use client';

import { useMemo, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, StatusPill } from '@/components/design';
import { Button } from '@/components/ui/button';
import { formatHUF, formatDate } from '@/utils';
import { debtsClient } from '@/lib/api-client';
import {
  debtFromPaymentResult,
  paymentResultErrorMessage,
} from '@/lib/api-client/clients/debts-client';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useDebtsStore } from '@/stores/debtsStore';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import {
  duplicateInstallmentPeriods,
  formatInstallmentPeriodLabel,
  installmentPaymentSourceLabel,
  listMissedInstallmentPeriods,
  paymentKind,
  paymentKindLabel,
  resolveInstallmentPayments,
  type SuspectedDuplicateDebtPayment,
} from '@/helpers/debt-installment-payments';
import type { Debt, DebtInstallmentPayment } from '@/types/debts';
import { AlertCircle, Check, Edit3, History, Trash2 } from 'lucide-react';
import { DebtPayModal } from './debt-pay-modal';

function formatShortPeriodLabel(period: string): string {
  const [year, month] = period.split('-');
  if (!year || !month) return period;
  const labels = [
    'jan.', 'feb.', 'márc.', 'ápr.', 'máj.', 'jún.',
    'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.',
  ];
  const idx = Number(month) - 1;
  return `${year}. ${labels[idx] ?? month}`;
}

function breakdownLabel(row: DebtInstallmentPayment): string | null {
  if (
    row.principalAmount == null &&
    row.interestAmount == null &&
    row.feeAmount == null
  ) {
    return null;
  }
  const parts = [
    `tőke ${formatHUF(Number(row.principalAmount) || 0)}`,
    `kamat ${formatHUF(Number(row.interestAmount) || 0)}`,
  ];
  if ((Number(row.feeAmount) || 0) > 0) {
    parts.push(`díj ${formatHUF(Number(row.feeAmount) || 0)}`);
  }
  return parts.join(' · ');
}

type DebtPaymentHistoryModalProps = {
  open: boolean;
  debt: Debt | null;
  selectedYear: number;
  selectedMonth: number;
  canEdit?: boolean;
  suspectedDuplicates?: SuspectedDuplicateDebtPayment[];
  onClose: () => void;
  onDebtUpdated?: (debt: Debt) => void;
};

export function DebtPaymentHistoryModal({
  open,
  debt,
  selectedYear,
  selectedMonth,
  canEdit = false,
  suspectedDuplicates = [],
  onClose,
  onDebtUpdated,
}: DebtPaymentHistoryModalProps) {
  const { addNotification } = useNotificationStore();
  const { requestDelete, ConfirmDeleteModal } = useConfirmDelete();
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [editingPayment, setEditingPayment] = useState<DebtInstallmentPayment | null>(null);
  const [dismissingWarningKey, setDismissingWarningKey] = useState<string | null>(null);

  // Newest first by payment date (period start when no day was recorded),
  // ties by later period — same order everywhere recorded items are listed.
  const payments = useMemo(
    () =>
      debt
        ? resolveInstallmentPayments(debt)
            .slice()
            .sort(
              (a, b) =>
                (b.paidAt ?? `${b.period}-01`).localeCompare(a.paidAt ?? `${a.period}-01`) ||
                b.period.localeCompare(a.period) ||
                String(b.id ?? '').localeCompare(String(a.id ?? '')),
            )
        : [],
    [debt],
  );

  const missed = useMemo(
    () => (debt ? listMissedInstallmentPeriods(debt, selectedYear, selectedMonth) : []),
    [debt, selectedMonth, selectedYear],
  );

  const duplicatePeriodRows = useMemo(
    () => (debt ? duplicateInstallmentPeriods(debt) : []),
    [debt],
  );
  const duplicatePeriods = useMemo(
    () => new Set(duplicatePeriodRows.map((row) => row.period)),
    [duplicatePeriodRows],
  );

  const suspectedPaymentKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const row of suspectedDuplicates) {
      keys.add(
        row.payment.id != null
          ? `id:${row.payment.id}`
          : `${row.payment.period}-${row.payment.amount}`,
      );
    }
    return keys;
  }, [suspectedDuplicates]);

  const paymentKey = (row: DebtInstallmentPayment, index: number) =>
    row.id != null
      ? `id:${row.id}`
      : `${row.period}-${row.paidAt ?? ''}-${row.amount}-${row.source}-${index}`;

  const isSuspected = (row: DebtInstallmentPayment) =>
    suspectedPaymentKeys.has(
      row.id != null ? `id:${row.id}` : `${row.period}-${row.amount}`,
    );

  const isDuplicateInstallment = (row: DebtInstallmentPayment) =>
    paymentKind(row) === 'installment' && duplicatePeriods.has(row.period);

  const handleDismissDuplicateWarning = async (warningKey: string) => {
    if (!debt || !canEdit) return;
    setDismissingWarningKey(warningKey);
    try {
      const result = await debtsClient.dismissDuplicateWarning(debt.id, warningKey);
      const updated = debtFromPaymentResult(result);
      if (!updated) {
        addNotification(paymentResultErrorMessage(result), 'error');
        return;
      }
      useDebtsStore.getState().patchDebt(debt.id, updated);
      onDebtUpdated?.(updated);
      addNotification('Rendben, nem duplikációként jelölve. Az adatok változatlanul maradnak.', 'success');
    } finally {
      setDismissingWarningKey(null);
    }
  };

  const handleDelete = (row: DebtInstallmentPayment, index: number) => {
    if (!debt || !canEdit) return;
    if (row.id == null) {
      addNotification(
        'Ez a régi befizetés még nem törölhető itt, mert nincs azonosítója.',
        'error',
      );
      return;
    }
    const paymentId = row.id;
    requestDelete({
      title: 'Befizetés törlése',
      message: `Biztosan törlöd a ${formatInstallmentPeriodLabel(row.period)} havi ${paymentKindLabel(paymentKind(row)).toLowerCase()} befizetést (${formatHUF(row.amount)})? A tartozás és a költségvetés is frissül, a visszafizetett összeg csökken.`,
      onConfirm: async () => {
        const key = paymentKey(row, index);
        setDeletingKey(key);
        try {
          const result = await debtsClient.deletePayment(debt.id, paymentId);
          const updated = debtFromPaymentResult(result);
          if (!updated) {
            addNotification(paymentResultErrorMessage(result), 'error');
            return;
          }
          useDebtsStore.getState().patchDebt(debt.id, updated);
          onDebtUpdated?.(updated);
          addNotification('Befizetés törölve.', 'success');
        } finally {
          setDeletingKey(null);
        }
      },
    });
  };

  if (!debt) return null;

  const editingPeriod = editingPayment?.period.split('-').map(Number);

  const rowBadges = (row: DebtInstallmentPayment) => (
    <>
      <StatusPill status={paymentKind(row) === 'extra' ? 'primary' : 'success'} size="xs">
        {paymentKindLabel(paymentKind(row))}
      </StatusPill>
      {isDuplicateInstallment(row) ? (
        <StatusPill status="danger" size="xs">
          gyanús duplikáció
        </StatusPill>
      ) : null}
      {isSuspected(row) ? (
        <StatusPill status="warning" size="xs">
          költségvetési duplikáció?
        </StatusPill>
      ) : null}
    </>
  );

  const rowActions = (row: DebtInstallmentPayment, index: number, wide: boolean) => {
    if (!canEdit) return null;
    const key = paymentKey(row, index);
    const label = `${formatShortPeriodLabel(row.period)} ${paymentKindLabel(paymentKind(row)).toLowerCase()} (${formatHUF(row.amount)})`;
    return (
      <span className={wide ? 'flex w-full gap-2 sm:w-auto' : 'inline-flex items-center gap-1'}>
        <Button
          type="button"
          variant="ghost"
          size={wide ? 'sm' : 'icon-sm'}
          className={
            wide
              ? 'min-h-11 flex-1 px-3 text-primary hover:text-primary sm:flex-none'
              : 'min-h-11 min-w-11 text-muted-foreground hover:text-foreground'
          }
          disabled={row.id == null}
          onClick={() => setEditingPayment(row)}
          title={row.id == null ? 'Régi befizetés azonosító nélkül' : 'Befizetés szerkesztése'}
          aria-label={`${label} szerkesztése`}
        >
          <Edit3 size={14} aria-hidden /> {wide ? 'Szerkesztés' : null}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size={wide ? 'sm' : 'icon-sm'}
          className={
            wide
              ? 'min-h-11 flex-1 px-3 text-destructive hover:bg-destructive/10 hover:text-destructive sm:flex-none'
              : 'min-h-11 min-w-11 text-muted-foreground hover:text-destructive'
          }
          disabled={deletingKey === key || row.id == null}
          onClick={() => handleDelete(row, index)}
          title={row.id == null ? 'Régi befizetés azonosító nélkül' : 'Befizetés törlése'}
          aria-label={`${label} törlése`}
        >
          <Trash2 size={14} aria-hidden /> {wide ? 'Törlés' : null}
        </Button>
      </span>
    );
  };

  return (
    <>
      <Modal
        isOpen={open}
        onClose={onClose}
        title="Befizetési előzmények"
        description={debt.name}
        size="lg"
        animateContent={false}
      >
        {suspectedDuplicates.length > 0 ? (
          <div className="mb-4 flex items-start gap-2.5 rounded-[10px] border border-[#F2DCAE] bg-[#FDF0DC] p-4 text-[#13233B]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9A5F04]" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-foreground">
                Gyanús duplikáció a költségvetésben ({suspectedDuplicates.length})
              </p>
              <ul className="mt-1 space-y-1 text-xs font-medium leading-relaxed text-muted-foreground">
                {suspectedDuplicates.map((row) => (
                  <li key={String(row.transaction.id)}>
                    {formatInstallmentPeriodLabel(row.period)}: a befizetés mellett külön
                    költségvetési tétel is van — „{row.transaction.description}”,{' '}
                    {formatHUF(Math.abs(row.transaction.amount))}
                    {row.transaction.paidDate
                      ? `, ${formatDate(row.transaction.paidDate)}`
                      : ''}
                    .
                    {canEdit ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="ml-2 min-h-11"
                        disabled={dismissingWarningKey === row.warningKey}
                        onClick={() => void handleDismissDuplicateWarning(row.warningKey)}
                      >
                        <Check size={13} aria-hidden /> Nem duplikáció, maradjon
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                Semmit nem töröltünk automatikusan, és a számításokban csak egyszer szerepel.
                Ha így jó, jelöld nem duplikációnak. Ha ugyanaz a pénz, a külön költségvetési tételt töröld a Költségvetés oldalon;
                a befizetés itt marad az egyetlen nyilvántartás.
              </p>
            </div>
          </div>
        ) : null}

        {duplicatePeriods.size > 0 ? (
          <div className="mb-4 flex items-start gap-2.5 rounded-[10px] border border-[#F3C4CA] bg-[#FFF5F6] p-4 text-[#13233B]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B42332]" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-foreground">
                Több részlet ugyanarra a hónapra
              </p>
              <p className="mt-1 text-xs font-medium leading-relaxed text-muted-foreground">
                {[...duplicatePeriods].sort().map(formatInstallmentPeriodLabel).join(' · ')} —
                ezek közül valószínűleg csak az egyik a valódi havi részlet. Ellenőrizd, és a
                felesleget töröld vagy állítsd át előtörlesztésre; automatikusan nem törlünk
                semmit. Ha így jó, jelöld nem duplikációnak:
              </p>
              {canEdit ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {duplicatePeriodRows.map((row) => (
                    <Button
                      key={row.warningKey}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="min-h-11"
                      disabled={dismissingWarningKey === row.warningKey}
                      onClick={() => void handleDismissDuplicateWarning(row.warningKey)}
                    >
                      <Check size={13} aria-hidden /> {formatInstallmentPeriodLabel(row.period)}: nem duplikáció, maradjon
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {missed.length > 0 ? (
          <div className="mb-4 flex items-start gap-2.5 rounded-[10px] border border-[#D9E2EF] bg-[#FDF0DC] p-4 text-[#13233B]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9A5F04]" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-foreground">
                Kihagyott hónapok (szinkron indulás óta)
              </p>
              <p className="mt-1 text-xs font-medium leading-relaxed text-muted-foreground">
                {missed.map(formatInstallmentPeriodLabel).join(' · ')}
              </p>
            </div>
          </div>
        ) : null}

        {payments.length === 0 ? (
          <EmptyState
            icon={History}
            title="Még nincs rögzített befizetés"
            description="A költségvetésben kifizetett havi részletek és a Tartozások „Befizetés” gombja ugyanazt a befizetést rögzíti, és itt jelenik meg."
          />
        ) : (
          <>
            {/* Mobil: kártyák vízszintes görgetés nélkül; a táblázat md-től látszik. */}
            <ul className="flex flex-col gap-3 md:hidden">
              {payments.map((row, index) => {
                const key = paymentKey(row, index);
                const breakdown = breakdownLabel(row);
                return (
                  <li key={key} className="rounded-[10px] border border-[#D9E2EF] bg-white p-4">
                    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                      <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="font-medium text-foreground">
                          {formatShortPeriodLabel(row.period)}
                        </span>
                        {rowBadges(row)}
                      </span>
                      <span className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-foreground">
                        {formatHUF(row.amount)}
                      </span>
                    </div>
                    <dl className="mt-2 grid grid-cols-1 gap-x-3 gap-y-1.5 text-xs min-[420px]:grid-cols-2">
                      <div>
                        <dt className="text-muted-foreground">Dátum</dt>
                        <dd className="whitespace-nowrap tabular-nums text-foreground/85">
                          {row.paidAt ? formatDate(row.paidAt) : '—'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-muted-foreground">Forrás</dt>
                        <dd className="text-foreground/85">
                          {installmentPaymentSourceLabel(row.source)}
                        </dd>
                      </div>
                      {breakdown ? (
                        <div className="min-[420px]:col-span-2">
                          <dt className="text-muted-foreground">Bontás</dt>
                          <dd className="tabular-nums text-foreground/85">{breakdown}</dd>
                        </div>
                      ) : null}
                      {row.note ? (
                        <div className="min-[420px]:col-span-2">
                          <dt className="text-muted-foreground">Megjegyzés</dt>
                          <dd className="break-words text-foreground/85">{row.note}</dd>
                        </div>
                      ) : null}
                    </dl>
                    {canEdit ? (
                      <div className="mt-3 flex justify-end border-t border-[#D9E2EF] pt-3.5">
                        {rowActions(row, index, true)}
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            <div className="-mx-1 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[680px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#D9E2EF] text-left text-xs font-bold uppercase tracking-[0.06em] text-[#5A6B84]">
                    <th className="w-36 px-2 py-2 font-medium">Hónap / típus</th>
                    <th className="w-24 px-2 py-2 font-medium">Dátum</th>
                    <th className="w-24 px-2 py-2 text-right font-medium">Összeg</th>
                    <th className="px-2 py-2 font-medium">Bontás / megjegyzés</th>
                    <th className="w-24 px-2 py-2 font-medium">Forrás</th>
                    {canEdit ? <th className="w-24 px-2 py-2 font-medium" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {payments.map((row, index) => {
                    const key = paymentKey(row, index);
                    const breakdown = breakdownLabel(row);
                    return (
                      <tr key={key} className="border-b border-[#D9E2EF] align-top">
                        <td className="px-2 py-2.5">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="font-medium whitespace-nowrap">
                              {formatShortPeriodLabel(row.period)}
                            </span>
                            {rowBadges(row)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-2 py-2.5 tabular-nums text-muted-foreground">
                          {row.paidAt ? formatDate(row.paidAt) : '—'}
                        </td>
                        <td className="whitespace-nowrap px-2 py-2.5 text-right font-medium tabular-nums">
                          {formatHUF(row.amount)}
                        </td>
                        <td className="min-w-[160px] break-words px-2 py-2.5 text-xs text-foreground">
                          {breakdown ? (
                            <span className="block tabular-nums">{breakdown}</span>
                          ) : null}
                          <span className="block text-muted-foreground">{row.note || '—'}</span>
                        </td>
                        <td className="whitespace-nowrap px-2 py-2.5 text-xs text-muted-foreground">
                          {installmentPaymentSourceLabel(row.source)}
                        </td>
                        {canEdit ? (
                          <td className="px-2 py-2.5 text-right">{rowActions(row, index, false)}</td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Modal>

      <DebtPayModal
        open={editingPayment !== null}
        debt={debt}
        selectedYear={editingPeriod?.[0] ?? selectedYear}
        selectedMonth={editingPeriod?.[1] ?? selectedMonth}
        editingPayment={editingPayment}
        overlayZIndex={410}
        onClose={() => setEditingPayment(null)}
        onPaid={(updated) => {
          useDebtsStore.getState().patchDebt(debt.id, updated);
          onDebtUpdated?.(updated);
          addNotification('Befizetés frissítve.', 'success');
        }}
      />
      <ConfirmDeleteModal />
    </>
  );
}
