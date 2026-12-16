'use client';

import { useState } from 'react';

import classNames from 'classnames';
import { formatHUF, formatDate } from '@/utils';
import { debtsCalculations } from '@/calculations/debts';
import { isPlatformFeatureEnabled } from '@/config/platform-feature-flags';
import { canUseFeature } from '@/helpers/check-access';
import { useAuthStore } from '@/stores/useAuthStore';
import { AttachmentDocumentsCell } from '@/components/attachments/attachment-documents-cell';
import { Button } from '@/components/ui/button';
import {
  EmptyState,
  ProgressBar,
  StatusBadge,
  StatusPill,
  SummaryHeader,
} from '@/components/design';
import { debtPresentation, debtProgressBarClass } from './debt-presentation';
import {
  Banknote,
  Sparkles,
  AlertTriangle,
  History,
  Edit3,
  Trash2,
} from 'lucide-react';
import {
  paidInstallmentPeriods,
  resolveInstallmentPayments,
  resolveLastInstallmentPaidAt,
} from '@/helpers/debt-installment-payments';
import { debtStatusBadge } from '@/calculations/debt-cost';
import { today } from '@/utils/dates';
import type { DebtWithPayoff } from '@/calculations/debts';

export type DebtsTableProps = {
  debtsWithPayoff: DebtWithPayoff[];
  totalDebt: number;
  monthlyMinimum: number;
  isReader: boolean;
  variant?: 'active' | 'completed';
  onPay: (debt: DebtWithPayoff) => void;
  onEdit: (debt: DebtWithPayoff) => void;
  onViewDocuments: (debt: DebtWithPayoff) => void;
  onViewPaymentHistory: (debt: DebtWithPayoff) => void;
  onDelete: (id: number) => void;
  requestDelete: (options: { title: string; message: string; onConfirm: () => void }) => void;
};

export function DebtsTable({
  debtsWithPayoff,
  totalDebt,
  monthlyMinimum,
  isReader,
  variant = 'active',
  onPay,
  onEdit,
  onViewDocuments,
  onViewPaymentHistory,
  onDelete,
  requestDelete,
}: DebtsTableProps) {
  const user = useAuthStore((s) => s.user);
  const attachmentsEnabled =
    isPlatformFeatureEnabled(user, 'enable_attachments') && canUseFeature(user, 'attachments');

  const isCompleted = variant === 'completed';
  const badgeOf = (d: DebtWithPayoff) =>
    debtStatusBadge(
      d,
      today(),
      paidInstallmentPeriods(d),
    );
  const sortedDebts = debtsWithPayoff.slice().sort((a, b) => {
    const rank = (d: DebtWithPayoff) =>
      d.payoff.isUnderwater ? 0 : badgeOf(d).kind === 'overdue' ? 1 : 2;
    return rank(a) - rank(b) || b.remaining - a.remaining;
  });
  // Debts start collapsed (compact summary row); explicit opens are
  // remembered for the session, separately for active/completed.
  const storageKey = `debts-open-v1:${variant}`;
  const [openIds, setOpenIds] = useState<ReadonlySet<number>>(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      return raw ? new Set(JSON.parse(raw) as number[]) : new Set<number>();
    } catch {
      return new Set<number>();
    }
  });
  const persistOpen = (next: ReadonlySet<number>) => {
    setOpenIds(next);
    try {
      sessionStorage.setItem(storageKey, JSON.stringify([...next]));
    } catch {
      /* session only */
    }
  };
  const toggleDebt = (id: number) => {
    const next = new Set(openIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    persistOpen(next);
  };
  const allOpen =
    sortedDebts.length > 0 && sortedDebts.every((d) => openIds.has(d.id));

  const requestDeleteDebt = (d: DebtWithPayoff) =>
    requestDelete({
      title: 'Tartozás törlése',
      message: `Biztosan törlöd a „${d.name}" tartozást? Ez a művelet nem vonható vissza.`,
      onConfirm: () => onDelete(d.id),
    });

  const progressOf = (d: DebtWithPayoff) =>
    d.targetAmount > 0 ? Math.min(100, (d.paidAmount / d.targetAmount) * 100) : 0;

  const progressBarClassName = debtProgressBarClass;

  // inline: mobil kártyán a „Lejár” címke sorában egy sorban fér el az érték.
  const payoffCell = (d: DebtWithPayoff, alignRight: boolean, inline = false) => {
    if (d.payoff.isUnderwater) {
      if (inline) {
        return (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#B42332] tabular-nums">
            <AlertTriangle size={11} strokeWidth={2.2} aria-hidden />
            Nincs vége · kell: {formatHUF(d.payoff.minimumViablePayment)}/hó
          </span>
        );
      }
      return (
        <div className={classNames('flex flex-col', alignRight && 'items-end')}>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-[#B42332]">
            <AlertTriangle size={11} strokeWidth={2.2} aria-hidden />
            Nincs vége
          </span>
          <span className="text-[0.65rem] text-muted-foreground tabular-nums">
            kell: {formatHUF(d.payoff.minimumViablePayment)}/hó
          </span>
        </div>
      );
    }
    if (!d.payoff.months) {
      return <span className="text-xs text-muted-foreground/60">—</span>;
    }
    if (inline) {
      return (
        <span className="text-sm font-medium text-foreground tabular-nums">
          {debtsCalculations.formatPayoffDate(d.payoff.payoffDate)}
          <span className="text-xs font-normal text-muted-foreground">
            {' · '}
            {debtsCalculations.formatTerm(d.payoff.months)}
          </span>
        </span>
      );
    }
    return (
      <div className={classNames('flex flex-col', alignRight && 'items-end')}>
        <span className="text-sm font-medium text-foreground tabular-nums">
          {debtsCalculations.formatPayoffDate(d.payoff.payoffDate)}
        </span>
        <span className="text-[0.65rem] text-muted-foreground">
          {debtsCalculations.formatTerm(d.payoff.months)}
        </span>
      </div>
    );
  };

  const title = isCompleted
    ? `Törlesztett tartozások · ${debtsWithPayoff.length}`
    : `Aktív tartozások · ${debtsWithPayoff.length}`;

  return (
    <section
      aria-label={title}
      className="rounded-[10px] border border-[#D9E2EF] bg-white p-[22px] max-sm:p-3"
    >
      <div className="flex min-w-0 flex-col gap-y-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3">
        <h2 className="min-w-0 break-normal text-[17px] font-bold leading-tight text-[#13233B] [overflow-wrap:normal] hyphens-none sm:flex-1">
          {title}
        </h2>
        <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 sm:contents">
          <span className="max-sm:hidden">
            <StatusPill status={isCompleted ? 'success' : debtsWithPayoff.length > 0 ? 'warning' : 'success'}>
              {isCompleted ? 'rendezve' : debtsWithPayoff.length > 0 ? 'fizetendő' : 'nincs tartozás'}
            </StatusPill>
          </span>
          {!isCompleted && debtsWithPayoff.length > 0 ? (
            <b className="ml-auto shrink-0 whitespace-nowrap text-[15px] tabular-nums text-[#13233B] sm:ml-0">
              {formatHUF(totalDebt)}
            </b>
          ) : null}
        </span>
      </div>
      {sortedDebts.length > 0 ? (
        <button
          type="button"
          className="inline-flex min-h-11 items-center text-[13px] font-bold text-[#125E9F] hover:underline"
          onClick={() =>
            persistOpen(allOpen ? new Set<number>() : new Set(sortedDebts.map((d) => d.id)))
          }
        >
          {allOpen ? 'Összes becsukása' : 'Összes kinyitása'}
        </button>
      ) : null}
      {debtsWithPayoff.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title={isCompleted ? 'Nincs törlesztett tartozás' : 'Nincs aktív tartozás'}
          description={
            isCompleted
              ? 'A teljesen kifizetett tartozások itt jelennek meg.'
              : isReader
                ? 'Még nincs rögzítve tartozás.'
                : 'Adj hozzá egy hitelt vagy kölcsönt a jobb felső sarokban lévő „Új tartozás” gombbal.'
          }
        />
      ) : (
        <>
          {!isCompleted ? (
            <p className="mb-1 text-[13px] text-[#5A6B84] max-sm:hidden">
              Összesen {formatHUF(totalDebt)} van hátra · havi {formatHUF(monthlyMinimum)}{' '}
              törlesztés. Koppints egy tartozásra a részletekért és a műveletekért.
            </p>
          ) : (
            <p className="mb-1 text-[13px] text-[#5A6B84] max-sm:hidden">
              Teljesen kifizetett hitelek és kölcsönök — előzmények és dokumentumok továbbra is
              elérhetők a tartozás kinyitásával.
            </p>
          )}
          <ul className="flex flex-col">
            {sortedDebts.map((d) => {
              const progress = progressOf(d);
              const paidOffAt = isCompleted ? resolveLastInstallmentPaidAt(d) : null;
              const paymentCount = resolveInstallmentPayments(d).length;
              const open = openIds.has(d.id);
              const presentation = debtPresentation(d.name);
              const Icon = presentation.icon;
              const badge = badgeOf(d);
              return (
                <li key={d.id} className="border-b border-[#D9E2EF] py-1 last:border-0">
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => toggleDebt(d.id)}
                    className="flex min-h-11 w-full min-w-0 items-center py-1 text-left"
                  >
                    <SummaryHeader
                      icon={
                        <span className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#E3EEF9] text-[#125E9F]">
                          <Icon size={18} aria-hidden />
                        </span>
                      }
                      title={d.name}
                      titleClassName="text-base text-[#13233B] max-sm:text-[15px]"
                      className="max-sm:flex-row max-sm:items-center max-sm:gap-x-2 max-sm:[&>span:nth-child(2)]:shrink-0 max-sm:[&>span:nth-child(2)]:pl-0"
                      subtitle={
                        <span className="hidden text-xs tabular-nums text-[#5A6B84] max-sm:block">
                          {[
                            d.dueDay ? `hó ${d.dueDay}.` : null,
                            d.minimumPayment ? `${formatHUF(d.minimumPayment)}/hó` : null,
                            isCompleted ? null : `${Math.round(progress)}% visszafizetve`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      }
                      pills={
                        <span className={badge.kind === 'overdue' ? undefined : 'max-sm:hidden'}>
                          <StatusBadge kind={badge.kind} label={badge.label} />
                        </span>
                      }
                      amount={
                        <b className={d.remaining <= 0 ? 'text-[#177A4C]' : 'text-[#13233B]'}>
                          {formatHUF(d.remaining)}
                        </b>
                      }
                      open={open}
                      chevronSize={16}
                    />
                  </button>
                  {!open && !isCompleted ? (
                    <div className="hidden pb-2 pl-[46px] max-sm:block" aria-hidden>
                      <ProgressBar
                        value={d.paidAmount}
                        max={d.targetAmount}
                        size="sm"
                        barClassName={progressBarClassName(progress)}
                      />
                    </div>
                  ) : null}
                  {open ? (
                    <div className="pb-3 pl-[44px] max-sm:pl-0">
                      <p className="text-[13px] text-[#5A6B84]">
                        {paidOffAt ? <>Kifizetve: {formatDate(paidOffAt)}{' · '}</> : null}
                        {d.dueDay ? `Minden hó ${d.dueDay}. · ` : ''}
                        Eredeti: {formatHUF(d.targetAmount)}
                      </p>
                      <div className="mt-2">
                        <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs">
                          <span className="text-muted-foreground">Visszafizetve</span>
                          <span className="whitespace-nowrap font-semibold text-foreground tabular-nums">
                            {formatHUF(d.paidAmount)}
                            <span className="ml-1.5 font-normal text-muted-foreground">
                              {Math.round(progress)}%
                            </span>
                          </span>
                        </div>
                        <ProgressBar
                          value={d.paidAmount}
                          max={d.targetAmount}
                          size="md"
                          barClassName={progressBarClassName(progress)}
                        />
                      </div>
                      <dl className="mt-1.5 space-y-0.5 text-sm">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                          <dt className="text-xs text-muted-foreground">Havi részlet</dt>
                          <dd className="whitespace-nowrap font-medium tabular-nums text-foreground">
                            {d.minimumPayment ? formatHUF(d.minimumPayment) : '—'}
                            {d.annualInterestRate ? (
                              <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                                {String(d.annualInterestRate).replace('.', ',')}% / év
                              </span>
                            ) : null}
                          </dd>
                        </div>
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                          <dt className="text-xs text-muted-foreground">Lejár</dt>
                          <dd>{payoffCell(d, true, true)}</dd>
                        </div>
                      </dl>
                      <div className="mt-2 flex flex-wrap items-center gap-1">
                        {!isReader && !isCompleted ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="min-h-11 flex-1 px-2.5 text-[#177A4C] border-[#BFE6D2] bg-[#E7F6EE] hover:bg-[#E7F6EE] hover:border-[#BFE6D2] sm:flex-none"
                            onClick={() => onPay(d)}
                            aria-label={`${d.name}: befizetés rögzítése`}
                          >
                            <Banknote size={13} aria-hidden /> Befizetés
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="min-h-11 min-w-11 px-2 text-primary hover:text-primary"
                          onClick={() => onViewPaymentHistory(d)}
                          aria-label={`${d.name} befizetési előzményei`}
                          title="Befizetési előzmények"
                        >
                          <History size={15} aria-hidden />
                          {paymentCount > 0 ? (
                            <span className="tabular-nums">{paymentCount}</span>
                          ) : null}
                        </Button>
                        {attachmentsEnabled ? (
                          <span className="inline-flex [&_button]:min-h-11 [&_button]:min-w-11 [&_button]:items-center [&_button]:justify-center">
                            <AttachmentDocumentsCell
                              count={d.attachmentCount ?? 0}
                              enabled={attachmentsEnabled}
                              onOpen={() => onViewDocuments(d)}
                            />
                          </span>
                        ) : null}
                        {!isReader ? (
                          <div className="ml-auto flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="min-h-11 min-w-11 px-2 text-muted-foreground hover:text-foreground"
                              onClick={() => onEdit(d)}
                              aria-label={`${d.name} szerkesztése`}
                              title="Szerkesztés"
                            >
                              <Edit3 size={15} aria-hidden />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="min-h-11 min-w-11 px-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => requestDeleteDebt(d)}
                              aria-label={`${d.name} törlése`}
                              title="Törlés"
                            >
                              <Trash2 size={15} aria-hidden />
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
