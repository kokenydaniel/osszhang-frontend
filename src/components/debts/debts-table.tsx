'use client';

import classNames from 'classnames';
import { formatHUF, formatDate } from '@/utils';
import { debtsCalculations } from '@/calculations/debts';
import { isPlatformFeatureEnabled } from '@/config/platform-feature-flags';
import { canUseFeature } from '@/helpers/check-access';
import { useAuthStore } from '@/stores/useAuthStore';
import { AttachmentDocumentsCell } from '@/components/attachments/attachment-documents-cell';
import { Button } from '@/components/ui/button';
import {
  DataTable,
  SectionPanel,
  EmptyState,
  EntityCell,
  ProgressBar,
  StatusBadge,
  type DataTableColumn,
} from '@/components/design';
import { debtPresentation, debtProgressBarClass } from './debt-presentation';
import {
  Banknote,
  CheckCircle2,
  Landmark,
  Sparkles,
  AlertTriangle,
  History,
  Edit3,
  Trash2,
  FileText,
} from 'lucide-react';
import { resolveInstallmentPayments, resolveLastInstallmentPaidAt } from '@/helpers/debt-installment-payments';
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
  const sortedDebts = debtsWithPayoff.slice().sort((a, b) => b.remaining - a.remaining);

  const requestDeleteDebt = (d: DebtWithPayoff) =>
    requestDelete({
      title: 'Tartozás törlése',
      message: `Biztosan törlöd a „${d.name}" tartozást? Ez a művelet nem vonható vissza.`,
      onConfirm: () => onDelete(d.id),
    });

  const badgeOf = (d: DebtWithPayoff) =>
    debtStatusBadge(
      d,
      today(),
      resolveInstallmentPayments(d).map((p) => p.period),
    );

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

  const columns: DataTableColumn<DebtWithPayoff>[] = [
    {
      key: 'name',
      header: 'Tartozás',
      width: '24%',
      cell: (d) => {
        const paidOffAt = isCompleted ? resolveLastInstallmentPaidAt(d) : null;
        return (
        <EntityCell
          icon={debtPresentation(d.name).icon}
          tone={d.payoff.isUnderwater ? 'danger' : debtPresentation(d.name).tone}
          title={d.name}
          subtitle={
            <>
              {paidOffAt ? (
                <>
                  Kifizetve: {formatDate(paidOffAt)}
                  {' · '}
                </>
              ) : null}
              {d.dueDay ? `Minden hó ${d.dueDay}. · ` : ''}
              Eredeti: {formatHUF(d.targetAmount)}{' '}
              <StatusBadge kind={badgeOf(d).kind} label={badgeOf(d).label} />
            </>
          }
        />
        );
      },
    },
    {
      key: 'progress',
      header: 'Visszafizetve',
      width: '20%',
      cell: (d) => {
        const progress = progressOf(d);
        const barClassName = progressBarClassName(progress);
        return (
          <div className="flex flex-col gap-1.5 w-full">
            <div className="flex justify-between items-center">
              <span className="mr-2 whitespace-nowrap text-[0.7rem] text-muted-foreground tabular-nums">
                {formatHUF(d.paidAmount)}
              </span>
              <span className="text-[0.7rem] font-semibold text-foreground tabular-nums">
                {Math.round(progress)}%
              </span>
            </div>
            <ProgressBar value={d.paidAmount} max={d.targetAmount} size="md" barClassName={barClassName} />
          </div>
        );
      },
    },
    {
      key: 'remaining',
      header: 'Hátralévő',
      align: 'right',
      width: '13%',
      cell: (d) => (
        <span
          className={classNames(
            'text-sm font-bold tabular-nums',
            d.remaining <= 0 ? 'text-[#177A4C]' : 'text-[#211D33]',
          )}
        >
          {formatHUF(d.remaining)}
        </span>
      ),
    },
    {
      key: 'minimum',
      header: 'Havi részlet',
      align: 'right',
      width: '12%',
      cell: (d) =>
        d.minimumPayment ? (
          <div className="flex flex-col items-end">
            <span className="text-sm text-foreground/85 tabular-nums">{formatHUF(d.minimumPayment)}</span>
            {d.annualInterestRate && (
              <span className="text-[0.65rem] text-muted-foreground tabular-nums">
                {String(d.annualInterestRate).replace('.', ',')}% / év
              </span>
            )}
          </div>
        ) : (
          <span className="text-xs text-muted-foreground/60">—</span>
        ),
    },
    {
      key: 'payments',
      header: 'Befizetések',
      align: 'center',
      width: '10%',
      cell: (d) => {
        const count = resolveInstallmentPayments(d).length;
        return (
          <button
            type="button"
            onClick={() => onViewPaymentHistory(d)}
            aria-label={`${d.name} befizetési előzményei`}
            title="Befizetési előzmények"
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 px-1 text-xs font-medium text-primary hover:underline lg:min-h-8 lg:min-w-0"
          >
            <History size={13} aria-hidden />
            <span className="tabular-nums">{count > 0 ? count : '—'}</span>
          </button>
        );
      },
    },
    {
      key: 'documents',
      header: 'Dokumentum',
      align: 'center',
      width: '9%',
      cell: (d) => (
        <span className="inline-flex [&_button]:min-h-11 [&_button]:min-w-11 [&_button]:items-center [&_button]:justify-center">
        <AttachmentDocumentsCell
          count={d.attachmentCount ?? 0}
          enabled={attachmentsEnabled}
          onOpen={() => onViewDocuments(d)}
        />
        </span>
      ),
    },
    {
      key: 'payoff',
      header: 'Lejár',
      align: 'right',
      width: '14%',
      cell: (d) => payoffCell(d, true),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      width: '13%',
      cell: (d) =>
        !isReader ? (
          <div className="flex items-center justify-end gap-1">
            {!isCompleted ? (
              <Button
                variant="outline"
                size="xs"
                className="text-[#177A4C] border-[#BFE6D2] bg-[#E7F6EE] hover:bg-[#E7F6EE] hover:border-[#BFE6D2]"
                onClick={() => onPay(d)}
                aria-label={`${d.name}: befizetés rögzítése`}
              >
                <Banknote size={12} aria-hidden /> Befizetés
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              title="Szerkesztés"
              aria-label={`${d.name} szerkesztése`}
              onClick={() => onEdit(d)}
              className="text-muted-foreground hover:text-foreground"
            >
              <Edit3 size={13} aria-hidden />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              title="Törlés"
              aria-label={`${d.name} törlése`}
              onClick={() => requestDeleteDebt(d)}
              className="ml-1 text-muted-foreground hover:text-destructive"
            >
              <Trash2 size={13} aria-hidden />
            </Button>
          </div>
        ) : null,
    },
  ];

  return (
    <SectionPanel
      icon={isCompleted ? CheckCircle2 : Landmark}
      tone={isCompleted ? 'success' : 'primary'}
      title={
        isCompleted
          ? `Törlesztett tartozások · ${debtsWithPayoff.length}`
          : `Aktív tartozások · ${debtsWithPayoff.length}`
      }
      description={
        isCompleted
          ? 'Teljesen kifizetett hitelek és kölcsönök — előzmények és dokumentumok továbbra is elérhetők.'
          : debtsWithPayoff.length > 0
            ? `Összesen ${formatHUF(totalDebt)} van hátra · havi ${formatHUF(monthlyMinimum)} törlesztés`
            : 'Még nincs rögzítve tartozás'
      }
    >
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
          {/* Mobil: egymás alá rendezett kártyák, vízszintes görgetés nélkül.
              A rejtett változat display:none, így nem fókuszálható; duplikált
              id nincs a kártyákban. */}
          <ul className="flex flex-col gap-2 lg:hidden">
            {sortedDebts.map((d) => {
              const progress = progressOf(d);
              const paidOffAt = isCompleted ? resolveLastInstallmentPaidAt(d) : null;
              const paymentCount = resolveInstallmentPayments(d).length;
              return (
                <li key={d.id} className="rounded-[10px] border border-[#E6E3F2] bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                    <EntityCell
                      icon={debtPresentation(d.name).icon}
                      tone={d.payoff.isUnderwater ? 'danger' : debtPresentation(d.name).tone}
                      title={d.name}
                      wrap
                      className="min-w-0 flex-1"
                      subtitle={
                        <>
                          {paidOffAt ? <>Kifizetve: {formatDate(paidOffAt)}{' · '}</> : null}
                          {d.dueDay ? `Minden hó ${d.dueDay}. · ` : ''}
                          Eredeti: {formatHUF(d.targetAmount)}{' '}
                          <StatusBadge kind={badgeOf(d).kind} label={badgeOf(d).label} />
                        </>
                      }
                    />
                    <div className="shrink-0 text-right">
                      <p
                        className={classNames(
                          'whitespace-nowrap text-base font-semibold tabular-nums leading-tight',
                          d.remaining <= 0 ? 'text-[#177A4C]' : 'text-[#211D33]',
                        )}
                      >
                        {formatHUF(d.remaining)}
                      </p>
                      <p className="text-[0.65rem] text-muted-foreground">hátralévő</p>
                    </div>
                  </div>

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

                  {/* Egysoros műveletsáv: Befizetés szöveggel, a többi művelet
                      ikonnal (+darabszámmal), mindegyik 44px érintőfelülettel
                      és teljes aria-label/title felirattal. */}
                  <div className="mt-2 flex flex-wrap items-center gap-1">
                    {!isReader && !isCompleted ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="min-h-11 flex-1 px-2.5 text-[#177A4C] border-[#BFE6D2] bg-[#E7F6EE] hover:bg-[#E7F6EE] hover:border-[#BFE6D2]"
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
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-11 min-w-11 px-2 text-primary hover:text-primary"
                        onClick={() => onViewDocuments(d)}
                        aria-label={`${d.name} dokumentumai`}
                        title="Dokumentumok"
                      >
                        <FileText size={15} aria-hidden />
                        {(d.attachmentCount ?? 0) > 0 ? (
                          <span className="tabular-nums">{d.attachmentCount}</span>
                        ) : null}
                      </Button>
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
                </li>
              );
            })}
          </ul>
          <div className="hidden lg:block">
            <DataTable columns={columns} data={sortedDebts} rowKey={(d) => d.id} minWidth="740px" />
          </div>
        </>
      )}
    </SectionPanel>
  );
}
