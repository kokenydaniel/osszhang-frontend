'use client';

import { useState } from 'react';
import Link from 'next/link';
import classNames from 'classnames';
import { Check, MoreHorizontal, Pencil, PiggyBank, Plus, Trash2 } from 'lucide-react';
import { budgetCategoryIcon } from './category-icon';
import { formatHUF, formatDate, isDueOverdue, hasSettlementDate, today as todayDate } from '@/utils';
import { formatTransactionAmount, toHuf } from '@/utils/money';
import type { CashTransaction, UtilityBill } from '@/types';
import { savingsCalculations } from '@/calculations/savings';
import { budgetCalculations } from '@/calculations/budget';
import { computeMerchantBreakdown, paymentTimingBadge } from '@/calculations/budget-insights';
import { isExternallyManagedBudgetRow, mapTransactionsToGroupedFeed, type BudgetTableItem } from '@/helpers/budget-feed';
import { parseDebtInstallmentId } from '@/helpers/debt-budget';
import { parseInsurancePremiumId } from '@/helpers/insurance-budget';
import { parseRentalIncomeId } from '@/helpers/rental-budget';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/Modal';
import { DatePicker } from '@/components/ui/DatePicker';
import { EmptyState, ProgressBar, StatusBadge, StatusPill, SubEnvelopeAccordion, SummaryHeader } from '@/components/design';

export type BillPayerOption = { value: NonNullable<UtilityBill['paidBy']>; label: string };

export type BudgetTransactionFeedProps = {
  items: CashTransaction[];
  title: string;
  subtitle?: string;
  totalLabel?: string;
  type: 'income' | 'expense';
  includeBills?: boolean;
  categories: string[];
  monthlyBills: UtilityBill[];
  getBillPortion: (b: UtilityBill) => number;
  today: string;
  isReader: boolean;
  categoryColor?: (name: string) => string | undefined;
  onEdit: (tx: CashTransaction) => void;
  /** Opens the költésnapló; with entryId the entry opens straight in edit mode. */
  onOpenLedger: (txId: number | string, entryId?: number) => void;
  onOpenGoalPayment: (goalRow: CashTransaction) => void;
  onUpdateTransaction: (id: number | string, data: Partial<Omit<CashTransaction, 'id'>>) => Promise<void>;
  onDeleteTransaction: (id: number | string) => Promise<void>;
  /** Utility (rezsi) bill rows: edit in the utilities bill modal. */
  onEditBill?: (bill: UtilityBill) => void;
  /** Utility bill paid state: paidDate + payer (payer only in split mode). */
  onUpdateBill?: (
    bill: UtilityBill,
    patch: { paidDate: string | null; paidBy: UtilityBill['paidBy'] },
  ) => Promise<void>;
  onDeleteBill?: (bill: UtilityBill) => Promise<void>;
  /** Payer choices when utility split is on; null/undefined = no split. */
  billPayerOptions?: BillPayerOption[] | null;
  requestDelete: (options: { title: string; message: string; onConfirm: () => void | Promise<void> }) => void;
  wrapTxPending: (id: number | string, fn: () => Promise<void>) => Promise<void>;
  isTxPending: (id: number | string) => boolean;
  exchangeRates?: Record<string, number>;
};

const SHORT_MONTHS = ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'];
function shortDate(dateStr: string): string {
  const [, month, day] = dateStr.slice(0, 10).split('-').map(Number);
  return month >= 1 && month <= 12 && day >= 1 ? `${SHORT_MONTHS[month - 1]} ${day}.` : formatDate(dateStr);
}
function yesterdayDate(): string {
  const [y, m, d] = todayDate().split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}
function percentPill(pct: number) {
  return pct >= 90 ? 'danger' : pct >= 70 ? 'warning' : pct >= 50 ? 'info' : 'success';
}

/** Where an externally managed (synthetic) row is edited for real. */
function externalSource(id: string | number): { href: string; moduleLabel: string; note: string } | null {
  if (parseDebtInstallmentId(id)) {
    return { href: '/debts', moduleLabel: 'Tartozások', note: 'Ez a részlet a Tartozások modulból jön: az összeget és a feltételeket ott tudod módosítani. Itt csak a fizetés dátumát rögzítheted.' };
  }
  if (parseInsurancePremiumId(id)) {
    return { href: '/insurance', moduleLabel: 'Biztosítások', note: 'Ez a díj a Biztosítások modulból jön: az összeget és a feltételeket ott tudod módosítani. Itt csak a fizetést jelölheted.' };
  }
  if (parseRentalIncomeId(id)) {
    return { href: '/rental', moduleLabel: 'Bérbeadás', note: 'Ez a bevétel a Bérbeadás modulból jön: a bérleti díjat ott tudod módosítani. Itt csak a beérkezés dátumát rögzítheted.' };
  }
  return null;
}

type RowMenuItem = {
  label: string;
  onClick?: () => void;
  href?: string;
  danger?: boolean;
  note?: string;
};

/**
 * The one row "..." menu for every budget row type: 44px touch target,
 * 44px items, closes on outside tap. Readers never get a menu.
 */
function RowMenu({
  label,
  open,
  onToggle,
  onClose,
  items,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  items: RowMenuItem[];
}) {
  const itemClass = (danger?: boolean) =>
    classNames(
      'flex min-h-11 w-full items-center rounded-[8px] px-3 py-2 text-left text-sm font-semibold',
      danger ? 'text-[#B42332] hover:bg-[#FDEBEC]' : 'text-[#211D33] hover:bg-[#F4F2FE]',
    );
  return (
    <span className="relative shrink-0">
      <button
        type="button"
        aria-label={`${label} műveletek`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); onToggle(); }}
        className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-[#6E6A82] hover:bg-[#EFEDFD] hover:text-[#211D33]"
      >
        <MoreHorizontal size={20} />
      </button>
      {open ? (
        <>
          <button
            type="button"
            aria-label="Menü bezárása"
            className="fixed inset-0 z-10 cursor-default"
            onClick={onClose}
          />
          <span
            role="menu"
            className="absolute right-0 top-11 z-20 flex w-60 max-w-[calc(100vw-2rem)] flex-col rounded-[10px] border border-[#E6E3F2] bg-white p-1 shadow-lg"
          >
            {items.map((item) =>
              item.note ? (
                <span key={item.label} className="px-3 py-2 text-[13px] leading-snug text-[#6E6A82]">
                  {item.note}
                </span>
              ) : item.href ? (
                <Link key={item.label} href={item.href} role="menuitem" className={itemClass(item.danger)} onClick={onClose}>
                  {item.label}
                </Link>
              ) : (
                <button
                  key={item.label}
                  type="button"
                  role="menuitem"
                  className={itemClass(item.danger)}
                  onClick={() => { onClose(); item.onClick?.(); }}
                >
                  {item.label}
                </button>
              ),
            )}
          </span>
        </>
      ) : null}
    </span>
  );
}

type DateModalTarget =
  | { kind: 'tx'; tx: CashTransaction }
  | { kind: 'bill'; bill: UtilityBill };

export function BudgetTransactionFeed(props: BudgetTransactionFeedProps) {
  const {
    items, title, subtitle, totalLabel, type, includeBills = false, categories, monthlyBills,
    getBillPortion, today, isReader, onEdit, onOpenLedger, onOpenGoalPayment,
    onUpdateTransaction, onDeleteTransaction, onEditBill, onUpdateBill, onDeleteBill,
    billPayerOptions, requestDelete, exchangeRates = { HUF: 1 },
  } = props;
  const [dateModal, setDateModal] = useState<DateModalTarget | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(todayDate());
  const [selectedPayer, setSelectedPayer] = useState<UtilityBill['paidBy']>(null);
  const [openEnvelopeIds, setOpenEnvelopeIds] = useState<ReadonlySet<string>>(new Set());
  // Categories/sections start COLLAPSED (mobile + desktop): the summary
  // shows title + total + status only, details open on tap. An explicit
  // choice is remembered per session under a v3 key (the old v2
  // default-open choice is discarded).
  const storageKey = `budget-open-v3:${title}`;
  const [openGroupsChoice, setOpenGroupsChoice] = useState<ReadonlySet<string> | null>(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      return raw ? new Set(JSON.parse(raw) as string[]) : null;
    } catch { return null; }
  });
  const persistGroups = (next: ReadonlySet<string>) => {
    setOpenGroupsChoice(next);
    try { sessionStorage.setItem(storageKey, JSON.stringify([...next])); } catch { /* session only */ }
  };
  const [menuId, setMenuId] = useState<string | null>(null);
  const rowMenu = (id: string | number, label: string, menuItems: RowMenuItem[]) =>
    isReader ? null : (
      <RowMenu
        label={label}
        open={menuId === String(id)}
        onToggle={() => setMenuId(menuId === String(id) ? null : String(id))}
        onClose={() => setMenuId(null)}
        items={menuItems}
      />
    );
  const toggleEnvelope = (id: number | string, open?: boolean) =>
    setOpenEnvelopeIds((prev) => {
      const next = new Set(prev); const key = String(id);
      if (open ?? !next.has(key)) next.add(key); else next.delete(key);
      return next;
    });
  const openTxDateModal = (tx: CashTransaction) => {
    setDateModal({ kind: 'tx', tx });
    setSelectedDate(tx.paidDate ? tx.paidDate.slice(0, 10) : todayDate());
  };
  const billOf = (t: BudgetTableItem): UtilityBill | undefined =>
    monthlyBills.find((b) => `bill-${b.id}` === String(t.id));
  const openBillDateModal = (bill: UtilityBill) => {
    setDateModal({ kind: 'bill', bill });
    setSelectedDate(hasSettlementDate(bill.paidDate) ? (bill.paidDate as string).slice(0, 10) : todayDate());
    setSelectedPayer(bill.paidBy ?? billPayerOptions?.[0]?.value ?? null);
  };
  const grouped = mapTransactionsToGroupedFeed(items, type, includeBills, categories, monthlyBills, getBillPortion);
  const flat = Object.values(grouped).flat();
  const total = flat.reduce((s, r) => s + toHuf(r.amount, r.currency, exchangeRates), 0);
  const groupedView = type === 'expense' && includeBills;
  const allGroupKeys = groupedView ? Object.keys(grouped) : ['__section__'];
  const openGroups: ReadonlySet<string> = openGroupsChoice ?? new Set<string>();
  const toggleGroup = (group: string) => {
    const next = new Set(openGroups);
    if (next.has(group)) next.delete(group); else next.add(group);
    persistGroups(next);
  };

  const paidOf = (t: BudgetTableItem): number => {
    if (t.isBudget && !t.isSavingsGoal) return budgetCalculations.ledgerSpentAmount(t as CashTransaction, exchangeRates, t.currency);
    if (t.isSavingsGoal) return toHuf(savingsCalculations.goalActual(t.subItems), t.currency, exchangeRates);
    return hasSettlementDate(t.paidDate) ? toHuf(t.amount, t.currency, exchangeRates) : 0;
  };

  const renderItem = (t: BudgetTableItem) => {
    // Envelope (saját keret): header edit + ... menu edit/delete the frame
    // itself; költésnapló entries and place rows open the ledger (entry
    // straight in edit mode). Readers get none of the affordances.
    if (t.isBudget && !t.isSavingsGoal && !t.isBill) {
      const spent = paidOf(t);
      const original = items.find((i) => String(i.id) === String(t.id));
      return (
        <div key={t.id} className="min-w-0 py-2.5">
          <SubEnvelopeAccordion
            title={t.description}
            breakdown={computeMerchantBreakdown(t.subItems ?? [], { currency: t.currency, exchangeRates })}
            frameAmount={toHuf(t.amount, t.currency, exchangeRates)}
            spentAmount={spent}
            open={openEnvelopeIds.has(String(t.id))}
            onOpenChange={(open) => toggleEnvelope(t.id, open)}
            onEntryTap={isReader ? undefined : (entry) => onOpenLedger(t.id, entry.id)}
            onMerchantTap={isReader ? undefined : () => onOpenLedger(t.id)}
          />
          {!isReader ? (
            <div className="mt-2 grid grid-cols-3 gap-2">
              <Button
                type="button"
                variant="outline"
                className="min-h-11 min-w-0 px-2"
                aria-label={`${t.description} keret szerkesztése`}
                disabled={!original}
                onClick={() => { if (original) onEdit(original); }}
              >
                <Pencil size={15} /> Szerkesztés
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 min-w-0 px-2"
                aria-label={`Új költés rögzítése a ${t.description} keretbe`}
                onClick={() => onOpenLedger(t.id)}
              >
                <Plus size={15} /> Új költés
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 min-w-0 px-2 text-[#B42332] hover:bg-[#FDEBEC]"
                aria-label={`${t.description} keret törlése`}
                onClick={() =>
                  requestDelete({
                    title: 'Keret törlése',
                    message: `Biztosan törlöd a „${t.description}" keretet a költésnaplójával együtt? Ez a művelet nem vonható vissza.`,
                    onConfirm: () => onDeleteTransaction(t.id),
                  })
                }
              >
                <Trash2 size={15} /> Törlés
              </Button>
            </div>
          ) : null}
        </div>
      );
    }
    const settled = hasSettlementDate(t.paidDate);
    const overdue = isDueOverdue(t, today) && !settled;
    const goalActual = t.isSavingsGoal ? savingsCalculations.goalActual(t.subItems) : 0;
    const goalPaid = t.isSavingsGoal && savingsCalculations.goalIsFullyPaid(t.amount, goalActual);
    const done = settled || goalPaid;
    const badge = paymentTimingBadge(t.dueDate, t.paidDate);
    const external = isExternallyManagedBudgetRow(t.id) ? externalSource(t.id) : null;
    const bill = t.isBill ? billOf(t) : undefined;
    const original = items.find((i) => String(i.id) === String(t.id));
    const canToggle = !isReader && (!t.isBill || (bill !== undefined && onUpdateBill !== undefined));
    const signed = `${type === 'income' ? '+' : '−'}${formatTransactionAmount(t.amount, t.currency, exchangeRates)}`;
    const dateLabel = type === 'income' ? 'Mikor érkezett be?' : 'Mikor fizetted be?';

    // Row name/amount tap = the row's main edit action per type.
    const rowTap: (() => void) | null = isReader
      ? null
      : t.isBill
        ? bill && onEditBill
          ? () => onEditBill(bill)
          : null
        : t.isSavingsGoal
          ? () => onOpenGoalPayment(t as unknown as CashTransaction)
          : external
            ? () => openTxDateModal(t as unknown as CashTransaction)
            : original
              ? () => onEdit(original)
              : null;
    const rowTapLabel = t.isBill
      ? `${t.description} rezsi tétel szerkesztése`
      : t.isSavingsGoal
        ? `${t.description}: befizetés rögzítése`
        : external
          ? `${t.description}: ${dateLabel}`
          : `${t.description} szerkesztése`;

    const menuItems: RowMenuItem[] = t.isBill
      ? [
          ...(bill && onEditBill ? [{ label: 'Szerkesztés', onClick: () => onEditBill(bill) }] : []),
          ...(bill && onUpdateBill ? [{ label: dateLabel, onClick: () => openBillDateModal(bill) }] : []),
          ...(bill && onDeleteBill
            ? [{
                label: 'Törlés',
                danger: true,
                onClick: () =>
                  requestDelete({
                    title: 'Rezsi tétel törlése',
                    message: `Biztosan törlöd a „${t.description}" rezsi tételt? Ez a művelet nem vonható vissza.`,
                    onConfirm: () => onDeleteBill(bill),
                  }),
              }]
            : []),
        ]
      : t.isSavingsGoal
        ? [
            { label: 'Befizetés', onClick: () => onOpenGoalPayment(t as unknown as CashTransaction) },
            { label: 'Cél szerkesztése / törlése a Megtakarítás oldalon', href: '/savings' },
          ]
        : external
          ? [
              { label: 'note', note: external.note },
              { label: dateLabel, onClick: () => openTxDateModal(t as unknown as CashTransaction) },
              { label: `Megnyitás: ${external.moduleLabel}`, href: external.href },
            ]
          : [
              ...(original ? [{ label: 'Szerkesztés', onClick: () => onEdit(original) }] : []),
              { label: dateLabel, onClick: () => openTxDateModal(t as unknown as CashTransaction) },
              {
                label: 'Törlés',
                danger: true,
                onClick: () =>
                  requestDelete({
                    title: 'Tétel törlése',
                    message: `Biztosan törlöd a „${t.description}" tételt? Ez a művelet nem vonható vissza.`,
                    onConfirm: () => onDeleteTransaction(t.id),
                  }),
              },
            ];

    const nameBlock = (
      <>
        <span className="flex min-w-0 items-center gap-2">
          <b className="min-w-0 truncate text-[15px] leading-snug text-[#211D33] sm:whitespace-normal">{t.description}</b>
          {t.isBill ? <span className="rounded-full bg-[#f3f4f6] px-2 py-px text-[11px] font-bold text-[#4b5563]">rezsi</span> : null}
          {t.isSavingsGoal ? <span className="rounded-full bg-[#f3f4f6] px-2 py-px text-[11px] font-bold text-[#4b5563]">cél</span> : null}
          {external ? <span className="rounded-full bg-[#f3f4f6] px-2 py-px text-[11px] font-bold text-[#4b5563]" title="A saját moduljából jön, csak egyszer számolva">szinkron</span> : null}
        </span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1.5 truncate text-[13px] text-[#6E6A82] sm:flex-wrap sm:whitespace-normal">
          <span className="whitespace-nowrap">{t.dueDate ? shortDate(t.dueDate) : '—'}{overdue ? ' · lejárt, fizetendő' : !done ? ' · várható' : ''}</span>
          {badge && t.paidDate ? <StatusBadge kind={badge.kind} label={badge.label} /> : null}
        </span>
      </>
    );

    return (
      <div key={t.id} className="relative flex min-w-0 items-center gap-x-1 border-b border-[#E6E3F2] py-1.5 last:border-0 sm:items-start sm:gap-x-[11px] sm:py-2.5">
        <button
          type="button"
          disabled={!canToggle}
          aria-label={done ? `${t.description}: fizetve` : `${t.description}: fizetettnek jelölés`}
          title={canToggle ? 'Kifizetés rögzítése' : undefined}
          onClick={() => {
            if (t.isSavingsGoal) onOpenGoalPayment(t as unknown as CashTransaction);
            else if (t.isBill) { if (bill) openBillDateModal(bill); }
            else openTxDateModal(t as unknown as CashTransaction);
          }}
          className={classNames(
            'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white',
            canToggle && 'cursor-pointer',
          )}
        >
          <span
            className={classNames(
              'inline-flex h-6 w-6 items-center justify-center rounded-full border-2',
              done ? 'border-[#1E9E6A] bg-[#1E9E6A]' : overdue ? 'border-[#DE3B4B] bg-[#FDEBEC]' : 'border-[#d1d5db] bg-white',
            )}
          >
            {done ? <Check size={14} strokeWidth={3} /> : null}
          </span>
        </button>
        <div className="flex min-w-0 flex-1 flex-row items-center gap-x-2 sm:gap-x-3">
          <div className="min-w-0 flex-1">
            {rowTap ? (
              <button
                type="button"
                aria-label={rowTapLabel}
                onClick={rowTap}
                className="min-h-11 w-full min-w-0 rounded-[8px] px-1 py-1 text-left hover:bg-[#F4F2FE]"
              >
                {nameBlock}
              </button>
            ) : (
              <div className="min-h-11 min-w-0 px-1 py-1">{nameBlock}</div>
            )}
          </div>
          <div className="flex shrink-0 flex-row items-center gap-x-1 px-1 sm:gap-x-3">
            <div className="flex flex-col items-end gap-y-0.5 max-sm:[&>*:first-child]:order-2 sm:contents">
            {t.isSavingsGoal && !goalPaid && !isReader ? (
              <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => onOpenGoalPayment(t as unknown as CashTransaction)}>
                {goalActual > 0 ? 'További befizetés' : 'Befizetés'}
              </Button>
            ) : (
              <StatusPill status={done ? 'success' : overdue ? 'danger' : 'warning'}>
                {done ? 'Fizetve' : overdue ? 'Lejárt' : 'Fizetendő'}
              </StatusPill>
            )}
            {rowTap ? (
              <button
                type="button"
                aria-label={rowTapLabel}
                onClick={rowTap}
                className="ml-auto inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-[8px] px-1 text-right text-[15px] font-bold tabular-nums text-[#211D33] hover:bg-[#F4F2FE] max-sm:order-1 max-sm:min-h-6 sm:ml-0 sm:min-w-[104px] sm:justify-end"
              >
                {signed}
              </button>
            ) : (
              <b className="ml-auto inline-flex min-h-11 shrink-0 items-center whitespace-nowrap px-1 text-right text-[15px] tabular-nums text-[#211D33] max-sm:order-1 max-sm:min-h-6 sm:ml-0 sm:min-w-[104px] sm:justify-end">{signed}</b>
            )}
            </div>
            {menuItems.length > 0 ? rowMenu(t.id, t.description, menuItems) : null}
          </div>
        </div>
      </div>
    );
  };

  const dateModalTitle = type === 'income' ? 'Mikor érkezett be?' : 'Mikor fizetted be?';
  const dateModalName = dateModal?.kind === 'bill' ? dateModal.bill.type : dateModal?.tx.description;
  const dateModalDue = dateModal?.kind === 'bill' ? dateModal.bill.dueDate : dateModal?.tx.dueDate;
  const dateModalPaid = dateModal?.kind === 'bill' ? dateModal.bill.paidDate : dateModal?.tx.paidDate;
  const dateModalAmount =
    dateModal?.kind === 'bill'
      ? formatHUF(Math.round(getBillPortion(dateModal.bill)))
      : dateModal
        ? formatTransactionAmount(dateModal.tx.amount, dateModal.tx.currency, exchangeRates)
        : '';
  const billSplit = dateModal?.kind === 'bill' && !!billPayerOptions && billPayerOptions.length > 0;
  const dateSaveDisabled = billSplit && selectedPayer === null;

  const paidTotal = flat.reduce((sum, r) => sum + paidOf(r), 0);
  const remainingTotal = Math.max(0, total - paidTotal);
  const overdueCount = flat.filter(
    (r) => isDueOverdue(r, today) && !hasSettlementDate(r.paidDate),
  ).length;
  const sectionOpen = groupedView ? openGroups.size > 0 : openGroups.has('__section__');
  const statusLabel =
    flat.length === 0
      ? 'Nincs tétel'
      : overdueCount > 0
        ? `${overdueCount} lejárt`
        : remainingTotal > 0
          ? `${flat.length} tétel · ${type === 'income' ? 'még várható' : 'még fizetendő'}`
          : `${flat.length} tétel · rendezve`;
  const statusTone = overdueCount > 0 ? 'danger' : remainingTotal > 0 ? 'warning' : 'success';
  const allOpen = allGroupKeys.length > 0 && allGroupKeys.every((k) => openGroups.has(k));

  return (
    <section className="section-panel-body rounded-[10px] border border-[#E6E3F2] bg-white p-[22px] max-sm:p-4" aria-label={title}>
      <div className="flex min-w-0 flex-row flex-wrap items-center gap-x-3 gap-y-1">
        {groupedView ? (
          <>
            <h2 className="min-w-0 flex-1 truncate text-[17px] font-bold leading-tight text-[#211D33] sm:whitespace-normal">{title}</h2>
            <span className="max-sm:hidden"><StatusPill status={statusTone}>{statusLabel}</StatusPill></span>
            <b className="shrink-0 whitespace-nowrap text-[15px] tabular-nums text-[#211D33]">{totalLabel ?? formatHUF(Math.round(total))}</b>
          </>
        ) : (
          <button
            type="button"
            aria-expanded={openGroups.has('__section__')}
            onClick={() => toggleGroup('__section__')}
            className="flex min-h-11 w-full min-w-0 items-center text-left"
          >
            <SummaryHeader
              title={title}
              pills={<StatusPill status={statusTone}>{statusLabel}</StatusPill>}
              amount={<b className="text-[15px] text-[#211D33]">{totalLabel ?? formatHUF(Math.round(total))}</b>}
              open={openGroups.has('__section__')}
              chevronSize={18}
            />
          </button>
        )}
      </div>
      {flat.length > 0 ? (
        <button
          type="button"
          className="inline-flex min-h-11 items-center text-[13px] font-bold text-[#5748D6] hover:underline"
          onClick={() => persistGroups(allOpen ? new Set<string>() : new Set(allGroupKeys))}
        >
          {allOpen ? 'Összes becsukása' : 'Összes kinyitása'}
        </button>
      ) : null}
      {subtitle && sectionOpen ? <p className="mb-3 mt-1 text-[13px] text-[#6E6A82] max-sm:mb-2 max-sm:line-clamp-2">{subtitle}</p> : null}
      {flat.length === 0 ? (
        <EmptyState icon={PiggyBank} title={`Nincs ${type === 'income' ? 'bevétel' : 'kiadás'}`}
          description="Használd az „Új tétel” gombot az első tétel rögzítéséhez." />
      ) : groupedView ? (
        <>
          {Object.entries(grouped).map(([group, rows]) => {
            const groupTotal = rows.reduce((s, r) => s + toHuf(r.amount, r.currency, exchangeRates), 0);
            const paid = rows.reduce((s, r) => s + paidOf(r), 0);
            const allEnvelopes = rows.length > 0 && rows.every((r) => r.isBudget && !r.isSavingsGoal);
            const pct = groupTotal > 0 ? Math.round((paid / groupTotal) * 100) : 0;
            const Icon = budgetCategoryIcon(group);
            return (
              <div key={group} className="border-b border-[#E6E3F2] py-3.5 last:border-0 max-sm:py-2">
                <button type="button" aria-expanded={openGroups.has(group)} onClick={() => toggleGroup(group)} className="flex min-h-11 w-full cursor-pointer items-center text-left">
                  <SummaryHeader
                    icon={<span className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#EFEDFD] text-[#5748D6]"><Icon size={18} /></span>}
                    title={group}
                    titleClassName="text-base text-[#211D33]"
                    pills={<StatusPill status={percentPill(pct)}>{pct}%</StatusPill>}
                    amount={<b className="text-[#211D33]">{formatHUF(Math.round(allEnvelopes ? paid : groupTotal))}</b>}
                    open={openGroups.has(group)}
                    chevronSize={16}
                  />
                </button>
                {openGroups.has(group) ? (
                  <>
                    <div className="my-2.5 max-sm:my-1.5"><ProgressBar value={paid} max={groupTotal} size="md" tone="thresholds" /></div>
                    <div className="mb-1.5 flex flex-wrap justify-between gap-2 text-[13px] text-[#6E6A82] max-sm:text-xs">
                      <span className="min-w-0">Kifizetve <span className="whitespace-nowrap tabular-nums">{formatHUF(Math.round(paid))}</span> · még fizetendő <span className="whitespace-nowrap tabular-nums">{formatHUF(Math.round(Math.max(0, groupTotal - paid)))}</span>{allEnvelopes ? <> · keret <span className="whitespace-nowrap tabular-nums">{formatHUF(Math.round(groupTotal))}</span></> : null}</span>
                      {allEnvelopes ? <span className="whitespace-nowrap">keretből marad <span className="tabular-nums">{formatHUF(Math.round(groupTotal - paid))}</span></span> : null}
                    </div>
                  </>
                ) : null}
                {openGroups.has(group) ? (
                  <>
                    {rows.some((r) => r.isBudget && !r.isSavingsGoal) ? (
                      <p className="mb-1 mt-0.5 text-[13px] text-[#6E6A82]">Alkeretek saját költésnaplóval. A keret nevére koppintva nyílik a költésnapló; a keretet magát a „Szerkesztés” gombbal módosítod, a költésre koppintva azt a költést szerkeszted.</p>
                    ) : null}
                    <div>{rows.map(renderItem)}</div>
                  </>
                ) : null}
              </div>
            );
          })}
          {sectionOpen ? (
          <div className="mt-3 flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-[#6E6A82]">
            <span><i className="mr-1 inline-block h-2 w-[22px] rounded-full bg-[#1E9E6A] align-middle" />rendben</span>
            <span><i className="mr-1 inline-block h-2 w-[22px] rounded-full bg-[#2E7CD6] align-middle" />félúton</span>
            <span><i className="mr-1 inline-block h-2 w-[22px] rounded-full bg-[#E8890C] align-middle" />figyelj</span>
            <span><i className="mr-1 inline-block h-2 w-[22px] rounded-full bg-[#DE3B4B] align-middle" />majdnem tele / túllépve</span>
          </div>
          ) : null}
        </>
      ) : (
        openGroups.has('__section__') ? (
          <>
            <p className="py-1 text-[13px] text-[#6E6A82]">
              {flat.length} tétel · {type === 'income' ? 'befolyt' : 'kifizetve'}{' '}
              <span className="whitespace-nowrap tabular-nums">{formatHUF(Math.round(paidTotal))}</span> · még várható{' '}
              <span className="whitespace-nowrap tabular-nums">{formatHUF(Math.round(remainingTotal))}</span>
            </p>
            <div>{flat.map(renderItem)}</div>
          </>
        ) : null
      )}
      <Modal
        isOpen={dateModal !== null}
        onClose={() => setDateModal(null)}
        title={dateModalTitle}
        description={dateModal && dateModalDue ? `${dateModalName} · Határidő: ${shortDate(dateModalDue)}` : undefined}
        size="sm"
      >
        {dateModal && (
          <div className="flex min-w-0 flex-col gap-3.5">
            <div className="flex min-w-0 items-center justify-between gap-3 rounded-[13px] border border-[#E6E3F2] bg-[#FAF9FF] px-3.5 py-3">
              <span className="min-w-0 text-[13px] text-[#6E6A82]">{type === 'income' ? 'Beérkezett összeg' : 'Kifizetett összeg'}</span>
              <b className="shrink-0 whitespace-nowrap tabular-nums">{dateModalAmount}</b>
            </div>
            {billSplit ? (
              <div className="space-y-1.5">
                <p className="text-[13px] font-bold text-[#211D33]">Ki fizette?</p>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Ki fizette?">
                  {billPayerOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={selectedPayer === option.value}
                      onClick={() => setSelectedPayer(option.value)}
                      className={classNames(
                        'inline-flex min-h-11 items-center rounded-full px-4 text-sm font-bold',
                        selectedPayer === option.value
                          ? 'bg-[#6D5DF6] text-white'
                          : 'bg-[#EFEDFD] text-[#5748D6] hover:bg-[#E3DEFC]',
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="space-y-1.5">
              <DatePicker
                value={selectedDate}
                onChange={(val) => setSelectedDate(val)}
                placeholder="Válassz dátumot"
              />
              <div className="my-2.5 flex flex-wrap gap-2">
                {[{ label: 'Ma', date: todayDate() }, { label: 'Tegnap', date: yesterdayDate() }].map((q) => (
                  <button key={q.label} type="button" onClick={() => setSelectedDate(q.date)}
                    className={classNames(
                      'inline-flex min-h-11 items-center rounded-full px-4 text-[13px] font-bold',
                      selectedDate === q.date ? 'bg-[#6D5DF6] text-white' : 'bg-[#EFEDFD] text-[#5748D6] hover:bg-[#E3DEFC]',
                    )}>{q.label}</button>
                ))}
              </div>
              {dateModalDue ? (() => { const b = paymentTimingBadge(dateModalDue, selectedDate); return b ? <p><StatusBadge kind={b.kind} label={b.label.replace(/^Kifizetve: [^·]+· /, '')} /></p> : null; })() : null}
            </div>

            <div className="grid w-full grid-cols-2 gap-2 border-t border-[#E6E3F2] pt-3.5">
              <Button
                type="button"
                variant="outline"
                className="min-h-11 w-full"
                onClick={() => setDateModal(null)}
              >
                Mégse
              </Button>
              {hasSettlementDate(dateModalPaid) ? (
                <Button
                  type="button"
                  variant="destructive"
                  className="min-h-11 w-full text-xs"
                  onClick={() => {
                    if (dateModal.kind === 'bill') {
                      void onUpdateBill?.(dateModal.bill, { paidDate: null, paidBy: null });
                    } else {
                      void onUpdateTransaction(dateModal.tx.id, { paidDate: null });
                    }
                    setDateModal(null);
                  }}
                >
                  Visszaállítás
                </Button>
              ) : null}
              <Button
                type="button"
                disabled={dateSaveDisabled}
                className={hasSettlementDate(dateModalPaid) ? 'col-span-2 min-h-11 w-full' : 'min-h-11 w-full'}
                onClick={() => {
                  if (dateModal.kind === 'bill') {
                    void onUpdateBill?.(dateModal.bill, {
                      paidDate: selectedDate,
                      paidBy: billSplit ? selectedPayer : dateModal.bill.paidBy,
                    });
                  } else {
                    void onUpdateTransaction(dateModal.tx.id, { paidDate: selectedDate });
                  }
                  setDateModal(null);
                }}
              >
                Mentés
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </section>
  );
}
