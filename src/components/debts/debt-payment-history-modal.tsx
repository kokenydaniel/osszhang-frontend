'use client';

import { useMemo, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/design';
import { Button } from '@/components/ui/button';
import { formatHUF, formatDate } from '@/utils';
import { debtsClient } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useDebtsStore } from '@/stores/debtsStore';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import {
  buildDebtRemoveInstallmentPaymentUpdate,
  formatInstallmentPeriodLabel,
  installmentPaymentSourceLabel,
  listMissedInstallmentPeriods,
  resolveInstallmentPayments,
} from '@/helpers/debt-installment-payments';
import type { Debt, DebtInstallmentPayment } from '@/types/debts';
import { AlertCircle, History, Trash2 } from 'lucide-react';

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

type DebtPaymentHistoryModalProps = {
  open: boolean;
  debt: Debt | null;
  selectedYear: number;
  selectedMonth: number;
  canEdit?: boolean;
  onClose: () => void;
  onDebtUpdated?: (debt: Debt) => void;
};

export function DebtPaymentHistoryModal({
  open,
  debt,
  selectedYear,
  selectedMonth,
  canEdit = false,
  onClose,
  onDebtUpdated,
}: DebtPaymentHistoryModalProps) {
  const { addNotification } = useNotificationStore();
  const { requestDelete, ConfirmDeleteModal } = useConfirmDelete();
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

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
                b.period.localeCompare(a.period),
            )
        : [],
    [debt],
  );

  const missed = useMemo(
    () => (debt ? listMissedInstallmentPeriods(debt, selectedYear, selectedMonth) : []),
    [debt, selectedMonth, selectedYear],
  );

  const paymentKey = (row: DebtInstallmentPayment, index: number) =>
    `${row.period}-${row.paidAt ?? ''}-${row.amount}-${row.source}-${index}`;

  const handleDelete = (row: DebtInstallmentPayment, index: number) => {
    if (!debt || !canEdit) return;
    requestDelete({
      title: 'Befizetés törlése',
      message: `Biztosan törlöd a ${formatInstallmentPeriodLabel(row.period)} havi befizetést (${formatHUF(row.amount)})? A visszafizetett összeg is csökken.`,
      onConfirm: async () => {
        const payload = buildDebtRemoveInstallmentPaymentUpdate(debt, row);
        if (!payload) {
          addNotification('A befizetés nem található.', 'error');
          return;
        }
        const key = paymentKey(row, index);
        setDeletingKey(key);
        try {
          const res = await debtsClient.update(debt.id, payload);
          if (!res || res[0] !== StatusCodes.Http200) throw new Error();
          useDebtsStore.getState().patchDebt(debt.id, res[1]);
          onDebtUpdated?.(res[1]);
          addNotification('Befizetés törölve.', 'success');
        } catch {
          addNotification('A befizetés törlése nem sikerült.', 'error');
        } finally {
          setDeletingKey(null);
        }
      },
    });
  };

  if (!debt) return null;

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
        {missed.length > 0 ? (
          <div className="mb-4 flex items-start gap-2.5 rounded-[10px] border border-[#E6E3F2] bg-[#FDF0DC] p-4 text-[#211D33]">
            <AlertCircle className="h-4 w-4 text-[#9A5F04] shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-foreground">
                Kihagyott hónapok (szinkron indulás óta)
              </p>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed font-medium">
                {missed.map(formatInstallmentPeriodLabel).join(' · ')}
              </p>
            </div>
          </div>
        ) : null}

        {payments.length === 0 ? (
          <EmptyState
            icon={History}
            title="Még nincs rögzített befizetés"
            description="A költségvetésben kifizetett havi részletek és a Tartozások „Befizetés” gombja itt jelenik meg."
          />
        ) : (
          <>
          {/* Mobil: kártyák vízszintes görgetés nélkül; a táblázat md-től látszik.
              A rejtett változat display:none, így nem fókuszálható. */}
          <ul className="flex flex-col gap-3 md:hidden">
            {payments.map((row, index) => {
              const key = paymentKey(row, index);
              return (
                <li key={key} className="rounded-[10px] border border-[#E6E3F2] bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                    <span className="font-medium text-foreground">
                      {formatShortPeriodLabel(row.period)}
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
                      <dd className="text-foreground/85">{installmentPaymentSourceLabel(row.source)}</dd>
                    </div>
                    {row.note ? (
                      <div className="min-[420px]:col-span-2">
                        <dt className="text-muted-foreground">Megjegyzés</dt>
                        <dd className="break-words text-foreground/85">{row.note}</dd>
                      </div>
                    ) : null}
                  </dl>
                  {canEdit ? (
                    <div className="mt-3 flex justify-end border-t border-[#E6E3F2] pt-3.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-11 w-full px-3 text-destructive hover:bg-destructive/10 hover:text-destructive sm:w-auto"
                        disabled={deletingKey === key}
                        onClick={() => handleDelete(row, index)}
                        aria-label={`${formatShortPeriodLabel(row.period)} befizetés törlése (${formatHUF(row.amount)})`}
                      >
                        <Trash2 size={14} aria-hidden /> Törlés
                      </Button>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <div className="hidden overflow-x-auto -mx-1 md:block">
            <table className="w-full text-sm border-collapse min-w-[580px]">
              <thead>
                <tr className="text-left text-xs font-bold uppercase tracking-[0.06em] text-[#6E6A82] border-b border-[#E6E3F2]">
                  <th className="py-2 px-2 font-medium w-24">Hónap</th>
                  <th className="py-2 px-2 font-medium w-24">Dátum</th>
                  <th className="py-2 px-2 font-medium text-right w-24">Összeg</th>
                  <th className="py-2 px-2 font-medium w-24">Forrás</th>
                  <th className="py-2 px-2 font-medium">Megjegyzés</th>
                  {canEdit ? <th className="py-2 px-2 font-medium w-10" /> : null}
                </tr>
              </thead>
              <tbody>
                {payments.map((row, index) => {
                  const key = paymentKey(row, index);
                  return (
                    <tr key={key} className="border-b border-[#E6E3F2]">
                      <td className="py-2.5 px-2 font-medium whitespace-nowrap">
                        {formatShortPeriodLabel(row.period)}
                      </td>
                      <td className="py-2.5 px-2 text-muted-foreground tabular-nums whitespace-nowrap">
                        {row.paidAt ? formatDate(row.paidAt) : '—'}
                      </td>
                      <td className="py-2.5 px-2 text-right tabular-nums font-medium whitespace-nowrap">
                        {formatHUF(row.amount)}
                      </td>
                      <td className="py-2.5 px-2 text-muted-foreground text-xs whitespace-nowrap">
                        {installmentPaymentSourceLabel(row.source)}
                      </td>
                      <td className="py-2.5 px-2 text-foreground text-xs break-words min-w-[120px]">
                        {row.note || '—'}
                      </td>
                      {canEdit ? (
                        <td className="py-2.5 px-2 text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            disabled={deletingKey === key}
                            onClick={() => handleDelete(row, index)}
                            title="Befizetés törlése"
                            aria-label={`${formatShortPeriodLabel(row.period)} befizetés törlése (${formatHUF(row.amount)})`}
                            className="ml-2 text-muted-foreground hover:text-destructive"
                          >
                            <Trash2 size={14} aria-hidden />
                          </Button>
                        </td>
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
      <ConfirmDeleteModal />
    </>
  );
}
