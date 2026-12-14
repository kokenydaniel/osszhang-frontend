'use client';

import { useState } from 'react';
import classNames from 'classnames';
import { formatHUF, formatDate, isDueOverdue, hasSettlementDate, today as todayDate } from '@/utils';
import { formatTransactionAmount, toHuf } from '@/utils/money';
import { CashTransaction, LedgerEntry, UtilityBill } from '@/types';
import { savingsCalculations } from '@/calculations/savings';
import { budgetCalculations } from '@/calculations/budget';

const { goalActual: savingsGoalActual, goalIsFullyPaid: savingsGoalIsFullyPaid, goalBudgetStatus: savingsGoalBudgetStatus } = savingsCalculations;
import { Button } from '@/components/ui/button';
import { InfoTooltip } from '@/components/ui/InfoTooltip';
import { Modal } from '@/components/ui/Modal';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { DatePicker } from '@/components/ui/DatePicker';
import { HELP } from '@/config/help';
import {
  DataTable,
  Section,
  StatusPill,
  StatusToggleButton,
  EmptyState,
  EntityCell,
  DueDateCell,
  ProgressBar,
  RowActions,
  StatusBadge,
  SubEnvelopeAccordion,
  type DataTableColumn,
} from '@/components/design';
import {
  AlertCircle,
  ArrowDownRight,
  ChevronDown,
  ArrowUpRight,
  Building2,
  CheckCircle,
  Clock,
  Folder,
  History,
  PiggyBank,
  Pencil,
  ReceiptText,
  Trash2,
  Wallet,
} from 'lucide-react';
import { isExternallyManagedBudgetRow, mapTransactionsToGroupedFeed, type BudgetTableItem } from '@/helpers/budget-feed';
import { computeMerchantBreakdown, paymentTimingBadge } from '@/calculations/budget-insights';

export type BudgetTransactionFeedProps = {
  items: CashTransaction[];
  title: string;
  type: 'income' | 'expense';
  includeBills?: boolean;
  categories: string[];
  monthlyBills: UtilityBill[];
  getBillPortion: (b: UtilityBill) => number;
  today: string;
  isReader: boolean;
  categoryColor?: (name: string) => string | undefined;
  onEdit: (tx: CashTransaction) => void;
  onOpenLedger: (txId: number | string) => void;
  onOpenGoalPayment: (goalRow: CashTransaction) => void;
  onUpdateTransaction: (
    id: number | string,
    data: Partial<Omit<CashTransaction, 'id'>>,
  ) => Promise<void>;
  onDeleteTransaction: (id: number | string) => Promise<void>;
  requestDelete: (options: { title: string; message: string; onConfirm: () => void | Promise<void> }) => void;
  wrapTxPending: (id: number | string, fn: () => Promise<void>) => Promise<void>;
  isTxPending: (id: number | string) => boolean;
  exchangeRates?: Record<string, number>;
};

const SHORT_MONTHS = ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'];

/** "2026-12-03" -> "dec. 3." for single-line status badges. */
function shortDate(dateStr: string): string {
  const [, month, day] = dateStr.slice(0, 10).split('-').map(Number);
  return month >= 1 && month <= 12 && day >= 1 ? `${SHORT_MONTHS[month - 1]} ${day}.` : formatDate(dateStr);
}

function yesterdayDate(): string {
  const [y, m, d] = todayDate().split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

export function BudgetTransactionFeed({
  items,
  title,
  type,
  includeBills = false,
  categories,
  monthlyBills,
  getBillPortion,
  today,
  categoryColor,
  onEdit,
  onOpenLedger,
  onOpenGoalPayment,
  onUpdateTransaction,
  onDeleteTransaction,
  requestDelete,
  wrapTxPending,
  isTxPending,
  isReader,
  exchangeRates = { HUF: 1 },
}: BudgetTransactionFeedProps) {
  const [dateModalTx, setDateModalTx] = useState<CashTransaction | null>(null);
  const [openEnvelopeIds, setOpenEnvelopeIds] = useState<ReadonlySet<string>>(new Set());
  const toggleEnvelope = (id: number | string, open?: boolean) =>
    setOpenEnvelopeIds((prev) => {
      const next = new Set(prev);
      const key = String(id);
      if (open ?? !next.has(key)) next.add(key);
      else next.delete(key);
      return next;
    });
  const [selectedDate, setSelectedDate] = useState<string>(todayDate());

  const openDateModal = (tx: CashTransaction) => {
    setDateModalTx(tx);
    const initialDate = tx.paidDate ? tx.paidDate.slice(0, 10) : todayDate();
    setSelectedDate(initialDate);
  };

  const grouped = mapTransactionsToGroupedFeed(items, type, includeBills, categories, monthlyBills, getBillPortion);
  const totalCount = Object.values(grouped).reduce((s, arr) => s + arr.length, 0);

  if (Object.keys(grouped).length === 0) {
    return (
      <Section
        title={title}
        description={`Még nincs ${type === 'income' ? 'bevétel' : 'kiadás'} rögzítve ebben a hónapban.`}
      >
        <EmptyState
          icon={type === 'income' ? ArrowUpRight : ArrowDownRight}
          title={`Nincs ${type === 'income' ? 'bevétel' : 'kiadás'}`}
          description="Használd a jobb felső sarokban az „Új tétel” gombot az első tétel rögzítéséhez."
        />
      </Section>
    );
  }

  const flatItems = Object.entries(grouped).flatMap(([cat, list]) =>
    list.map((item) => ({ ...item, _category: cat })),
  );

  const isEnvelopeRow = (t: BudgetTableItem) => Boolean(t.isBudget && !t.isSavingsGoal && !t.isBill);
  const renderEnvelopeAccordion = (t: BudgetTableItem) => (
    <SubEnvelopeAccordion
      breakdown={computeMerchantBreakdown(t.subItems ?? [], {
        currency: t.currency,
        exchangeRates,
      })}
      frameAmount={toHuf(t.amount, t.currency, exchangeRates)}
      spentAmount={budgetCalculations.ledgerSpentAmount(
        t as unknown as CashTransaction,
        exchangeRates ?? {},
        t.currency,
      )}
      open={openEnvelopeIds.has(String(t.id))}
      onOpenChange={(open) => toggleEnvelope(t.id, open)}
      onAdd={isReader ? undefined : () => onOpenLedger(t.id)}
    />
  );
  const timingBadge = (t: BudgetTableItem) => {
    const badge = paymentTimingBadge(t.dueDate, t.paidDate);
    if (!badge || !t.paidDate) return null;
    return (
      <StatusBadge
        className="whitespace-nowrap px-1.5 py-0.5 text-[0.6rem] leading-none"
        kind={badge.kind}
        label={badge.label}
      />
    );
  };

  const columns: DataTableColumn<BudgetTableItem & { _category: string }>[] = [
    {
      key: 'description',
      header: 'Megnevezés',
      width: '26%',
      cell: (t) => {
        const settled = hasSettlementDate(t.paidDate);
        const isOverdue = isDueOverdue(t, today);
        const Icon = t.isBill ? ReceiptText : t.isSavingsGoal ? PiggyBank : type === 'income' ? ArrowUpRight : ArrowDownRight;
        const tone = t.isSavingsGoal
          ? 'primary'
          : settled
            ? 'success'
            : isOverdue
              ? 'danger'
              : type === 'income'
                ? 'success'
                : 'warning';
        return (
          <EntityCell
            icon={Icon}
            tone={tone}
            title={t.description}
            wrap
            badge={
              t.isBill ? (
                <StatusPill status="primary" size="xs" className="whitespace-nowrap">
                  <Building2 size={9} /> rezsi
                </StatusPill>
              ) : t.isSavingsGoal ? (
                <StatusPill status="primary" size="xs" className="whitespace-nowrap">
                  <PiggyBank size={9} /> cél
                </StatusPill>
              ) : undefined
            }
          />
        );
      },
    },
    {
      key: 'date',
      header: 'Határidő',
      width: '21%',
      cell: (t) => {
        if (t.isSavingsGoal) {
          const actual = savingsGoalActual(t.subItems);
          const overdue = !savingsGoalIsFullyPaid(t.amount, actual) && today > t.dueDate;
          return (
            <DueDateCell
              date={t.dueDate}
              today={today}
              settled={savingsGoalIsFullyPaid(t.amount, actual)}
              overdue={overdue}
            />
          );
        }
        return (
          <DueDateCell
            date={t.dueDate}
            today={today}
            settled={hasSettlementDate(t.paidDate)}
            overdue={isDueOverdue(t, today)}
          />
        );
      },
    },
    {
      key: 'budget',
      header: 'Felhasználva',
      width: '19%',
      cell: (t) => {
        if (!t.isBudget) return <span className="text-xs text-muted-foreground/60">—</span>;
        const spent = budgetCalculations.ledgerSpentAmount(t, exchangeRates ?? {}, t.currency);
        const content = (
          <>
            <span className="text-[0.65rem] text-primary inline-flex items-center gap-1 group-hover/budget:underline">
              <History size={10} /> {t.subItems?.length || 0} költés · {formatHUF(spent)}/{formatHUF(t.amount)}
            </span>
            <ProgressBar value={spent} max={t.amount} size="md" tone="thresholds" />
          </>
        );
        const envelopeToggle = (
          <button
            type="button"
            aria-expanded={openEnvelopeIds.has(String(t.id))}
            onClick={(e) => {
              e.stopPropagation();
              toggleEnvelope(t.id);
            }}
            className="hidden min-h-11 items-center gap-1 self-start text-[0.65rem] font-medium text-primary hover:underline lg:inline-flex"
          >
            <ChevronDown
              size={11}
              aria-hidden
              className={openEnvelopeIds.has(String(t.id)) ? 'rotate-180 transition-transform' : 'transition-transform'}
            />
            Hely szerinti bontás
          </button>
        );
        if (isReader) {
          return (
            <div className="flex flex-col gap-1 w-full opacity-80">
              {content}
              {envelopeToggle}
            </div>
          );
        }
        return (
          <div className="flex flex-col gap-1 w-full">
            <button
              onClick={(e) => {
                e.stopPropagation();
                onOpenLedger(t.id);
              }}
              className="flex flex-col gap-1 w-full text-left group/budget"
            >
              {content}
            </button>
            {envelopeToggle}
          </div>
        );
      },
    },
    {
      key: 'amount',
      header: 'Összeg',
      align: 'right',
      width: '14%',
      cell: (t) => {
        const spent =
          t.isBudget && t.subItems
            ? budgetCalculations.ledgerSpentAmount(t, exchangeRates ?? {}, t.currency)
            : 0;
        const remaining = toHuf(t.amount, t.currency, exchangeRates) - spent;
        const display = formatTransactionAmount(t.amount, t.currency, exchangeRates);
        return (
          <div className="flex flex-col items-end">
            <span
              className={classNames(
                'text-sm font-semibold tabular-nums whitespace-nowrap',
                type === 'income' ? 'text-emerald-600' : 'text-foreground',
              )}
            >
              {display}
            </span>
            {t.isBudget && (
              <span
                className={classNames(
                  'text-[0.65rem] tabular-nums',
                  remaining < 0 ? 'text-rose-600 font-semibold' : 'text-muted-foreground',
                )}
              >
                marad {formatHUF(Math.round(remaining))}
              </span>
            )}
          </div>
        );
      },
    },
    {
      key: 'status',
      header: (
        <span className="inline-flex items-center justify-center gap-1 w-full">
          <span>Státusz</span>
          <InfoTooltip content={HELP.budget.statusToggle} side="top" label="Státusz – kattintható" />
        </span>
      ),
      align: 'center',
      width: '12%',
      cell: (t) => {
        if (t.isSavingsGoal) {
          const actual = savingsGoalActual(t.subItems);
          const status = savingsGoalBudgetStatus(t.amount, actual, t.dueDate, today);

          if (status === 'paid') {
            return (
              <span className="inline-flex min-h-6 items-center justify-center lg:min-h-11">
                <StatusPill status="success" size="xs" dot className="whitespace-nowrap">
                  <CheckCircle size={9} /> {formatHUF(actual)} befizetve
                </StatusPill>
              </span>
            );
          }

          if (isReader) {
            return (
              <span className="inline-flex min-h-6 items-center justify-center lg:min-h-11">
                <StatusPill status={status === 'overdue' ? 'danger' : 'warning'} size="xs" dot className="whitespace-nowrap">
                  {status === 'overdue' ? 'Lejárt' : 'Nincs befizetés'}
                </StatusPill>
              </span>
            );
          }

          return (
            <Button
              type="button"
              size="xs"
              variant={status === 'overdue' ? 'destructive' : 'default'}
              className={classNames(
                'h-7 gap-1 text-[0.65rem] font-semibold',
                status === 'pending' && 'bg-amber-500/15 text-amber-800 hover:bg-amber-500/25 border-amber-500/30',
              )}
              onClick={(e) => {
                e.stopPropagation();
                onOpenGoalPayment(t as unknown as CashTransaction);
              }}
            >
              {status === 'overdue' ? (
                <>
                  <AlertCircle size={11} /> Lejárt — Befizetés
                </>
              ) : actual > 0 ? (
                <>
                  <Wallet size={11} /> További befizetés
                </>
              ) : (
                <>
                  <Wallet size={11} /> Befizetés
                </>
              )}
            </Button>
          );
        }
        if (t.isBill) {
          const settled = hasSettlementDate(t.paidDate);
          return (
            <span className="inline-flex min-h-6 flex-col items-center justify-center gap-1 lg:min-h-11">
              {settled ? (
                <>
                  <StatusPill status="success" size="xs" dot className="whitespace-nowrap">
                    kész · {shortDate(t.paidDate!)}
                  </StatusPill>
                  {timingBadge(t)}
                </>
              ) : (
                <StatusPill status="warning" size="xs" dot className="whitespace-nowrap">
                  függőben
                </StatusPill>
              )}
            </span>
          );
        }
        const settled = hasSettlementDate(t.paidDate);
        const isOverdue = isDueOverdue(t, today);
        const statusLabel = settled
          ? `Kifizetve (${formatDate(t.paidDate!)}) — kattints visszaállításhoz`
          : isOverdue
            ? 'Lejárt — kattints kifizetettként jelöléshez'
            : 'Függőben — kattints kifizetettként jelöléshez';
        return (
          <span className="inline-flex min-h-6 flex-col items-center justify-center gap-1 lg:min-h-11">
          <StatusToggleButton
            status={settled ? 'success' : isOverdue ? 'danger' : 'warning'}
            title={statusLabel}
            disabled={isReader}
            onClick={() => {
              if (isReader) return;
              openDateModal(t as unknown as CashTransaction);
            }}
          >
            {settled ? (
              <>
                <CheckCircle size={9} /> {formatDate(t.paidDate!)}
              </>
            ) : isOverdue ? (
              <>
                <AlertCircle size={9} /> lejárt
              </>
            ) : (
              <>
                <Clock size={9} /> függőben
              </>
            )}
          </StatusToggleButton>
          {timingBadge(t)}
          </span>
        );
      },
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      width: '8%',
      cell: (t) =>
        !t.isBill && !t.isSavingsGoal && !isExternallyManagedBudgetRow(t.id) && !isReader ? (
          <RowActions
            onEdit={() => {
              const original = items.find((item) => item.id === t.id);
              if (original) onEdit(original);
            }}
            onDelete={() =>
              requestDelete({
                title: 'Tétel törlése',
                message: `Biztosan törlöd a „${t.description}" tételt? Ez a művelet nem vonható vissza.`,
                onConfirm: () => onDeleteTransaction(t.id as number),
              })
            }
          />
        ) : isExternallyManagedBudgetRow(t.id) ? (
          <span className="text-[0.65rem] text-muted-foreground" title="A Tartozások / Biztosítások modulban szerkeszthető">
            szinkron
          </span>
        ) : null,
    },
  ];

  return (
    <Section title={`${title} · ${totalCount}`}>
      {/* Mobile: stacked cards (no horizontal scroll). Desktop keeps the table below.
          Only one variant is displayed (display:none), so hidden controls are not focusable/usable. */}
      <div className="flex flex-col gap-4 lg:hidden">
        {Object.entries(grouped).map(([group, rows]) => {
          const groupTotal = rows.reduce((s, r) => s + toHuf(r.amount, r.currency, exchangeRates), 0);
          const color = categoryColor?.(group);
          return (
            <div key={group} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <span
                  className="inline-flex items-center gap-2 text-[0.7rem] font-semibold uppercase tracking-wider"
                  style={{ color: color ?? undefined }}
                >
                  <Folder size={11} strokeWidth={2.2} style={{ color: color ?? undefined }} />
                  {group}
                </span>
                <span className="text-xs font-semibold tabular-nums text-foreground">{formatHUF(groupTotal)}</span>
              </div>
              <ul className="flex flex-col gap-1.5">
                {rows.map((row, rowIndex) => {
                  const t = { ...row, _category: group };
                  const showActions =
                    !t.isBill && !t.isSavingsGoal && !isExternallyManagedBudgetRow(t.id) && !isReader;
                  return (
                    <li key={`${group}-${t.id}`} className="rounded-lg border border-border bg-card px-3 py-2.5 shadow-soft">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">{columns[0].cell(t, rowIndex)}</div>
                        <div className="shrink-0">{columns[3].cell(t, rowIndex)}</div>
                      </div>
                      {t.isBudget ? (
                        <div className="mt-1.5 [&_button]:min-h-11">{columns[2].cell(t, rowIndex)}</div>
                      ) : null}
                      {isEnvelopeRow(t) ? <div className="mt-2">{renderEnvelopeAccordion(t)}</div> : null}
                      {/* Egysoros műveletsáv: határidő + státusz balra, szerkesztés/törlés jobbra. */}
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 [&_button]:min-h-11">
                        {columns[1].cell(t, rowIndex)}
                        {columns[4].cell(t, rowIndex)}
                        {isExternallyManagedBudgetRow(t.id) ? (
                          <span
                            className="text-[0.65rem] text-muted-foreground"
                            title="A Tartozások / Biztosítások modulban szerkeszthető"
                          >
                            szinkron
                          </span>
                        ) : null}
                        {showActions ? (
                        <div className="ml-auto flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            className="min-h-11 min-w-11 text-muted-foreground hover:text-foreground"
                            aria-label={`Szerkesztés: ${t.description}`}
                            title="Szerkesztés"
                            onClick={() => {
                              const original = items.find((item) => item.id === t.id);
                              if (original) onEdit(original);
                            }}
                          >
                            <Pencil size={15} />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            className="min-h-11 min-w-11 text-muted-foreground hover:text-destructive"
                            aria-label={`Törlés: ${t.description}`}
                            title="Törlés"
                            onClick={() =>
                              requestDelete({
                                title: 'Tétel törlése',
                                message: `Biztosan törlöd a „${t.description}" tételt? Ez a művelet nem vonható vissza.`,
                                onConfirm: () => onDeleteTransaction(t.id as number),
                              })
                            }
                          >
                            <Trash2 size={15} />
                          </Button>
                        </div>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      <div className="hidden lg:block">
      <DataTable
        columns={columns}
        data={flatItems}
        rowKey={(t) => `${t._category}-${t.id}`}
        groupBy={(t) => t._category}
        groupHeader={(group, rows) => {
          const groupTotal = rows.reduce((s, r) => s + toHuf(r.amount, r.currency, exchangeRates), 0);
          const color = categoryColor?.(group);
          return (
            <div className="flex items-center justify-between">
              <span
                className="inline-flex items-center gap-2 text-[0.7rem] font-semibold uppercase tracking-wider"
                style={{ color: color ?? undefined }}
              >
                <Folder size={11} strokeWidth={2.2} style={{ color: color ?? undefined }} />
                {group}
              </span>
              <span className="text-xs font-semibold tabular-nums text-foreground">{formatHUF(groupTotal)}</span>
            </div>
          );
        }}
        minWidth="650px"
        renderExpandedRow={(t) =>
          isEnvelopeRow(t) && openEnvelopeIds.has(String(t.id)) ? renderEnvelopeAccordion(t) : null
        }
      />
      </div>

      <Modal
        isOpen={dateModalTx !== null}
        onClose={() => setDateModalTx(null)}
        title={type === 'income' ? 'Mikor érkezett be?' : 'Mikor fizetted be?'}
        description={dateModalTx ? `„${dateModalTx.description}" tétel igazolása` : undefined}
        size="sm"
      >
        {dateModalTx && (
          <div className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <FieldLabel>
                {type === 'income' ? 'Mikor érkezett be az összeg?' : 'Mikor történt a kifizetés?'}
              </FieldLabel>
              <DatePicker
                value={selectedDate}
                onChange={(val) => setSelectedDate(val)}
                placeholder="Válassz dátumot"
              />
              <div className="flex items-center gap-2 pt-1">
                <Button
                  type="button"
                  size="xs"
                  variant={selectedDate === todayDate() ? 'default' : 'secondary'}
                  onClick={() => setSelectedDate(todayDate())}
                  className="text-[0.7rem] min-h-11 font-normal"
                >
                  Ma ({formatDate(todayDate())})
                </Button>
                <Button
                  type="button"
                  size="xs"
                  variant={selectedDate === yesterdayDate() ? 'default' : 'secondary'}
                  onClick={() => setSelectedDate(yesterdayDate())}
                  className="text-[0.7rem] min-h-11 font-normal"
                >
                  Tegnap ({formatDate(yesterdayDate())})
                </Button>
                {dateModalTx.dueDate && (
                  <Button
                    type="button"
                    size="xs"
                    variant="secondary"
                    onClick={() => setSelectedDate(dateModalTx.dueDate.slice(0, 10))}
                    className="text-[0.7rem] min-h-11 font-normal"
                  >
                    Határidő ({formatDate(dateModalTx.dueDate)})
                  </Button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border w-full">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setDateModalTx(null)}
                >
                  Mégse
                </Button>
                {hasSettlementDate(dateModalTx.paidDate) && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    className="text-xs"
                    onClick={() => {
                      void onUpdateTransaction(dateModalTx.id, { paidDate: null });
                      setDateModalTx(null);
                    }}
                  >
                    Visszaállítás
                  </Button>
                )}
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  void onUpdateTransaction(dateModalTx.id, { paidDate: selectedDate });
                  setDateModalTx(null);
                }}
              >
                <CheckCircle size={14} className="mr-1.5 shrink-0" />
                Mentés
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </Section>
  );
}
