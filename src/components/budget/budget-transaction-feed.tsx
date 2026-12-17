'use client';

import { useState } from 'react';
import Link from 'next/link';
import classNames from 'classnames';
import { CalendarCheck, Check, ExternalLink, MoreHorizontal, Pencil, PiggyBank, Trash2, Wallet, type LucideIcon } from 'lucide-react';
import { budgetCategoryIcon } from './category-icon';
import { formatHUF, formatDate, isDueOverdue, hasSettlementDate, today as todayDate } from '@/utils';
import { formatTransactionAmount, toHuf } from '@/utils/money';
import { frameRemainingText } from '@/utils/frame-label';
import type { CashTransaction, UtilityBill } from '@/types';
import { savingsCalculations } from '@/calculations/savings';
import { budgetCalculations } from '@/calculations/budget';
import { computeMerchantBreakdown, paymentTimingBadge } from '@/calculations/budget-insights';
import { isExternallyManagedBudgetRow, mapTransactionsToGroupedFeed, type BudgetTableItem } from '@/helpers/budget-feed';
import { parseDebtInstallmentId, parseDebtPaymentId } from '@/helpers/debt-budget';
import { parseInsurancePremiumId } from '@/helpers/insurance-budget';
import { parseRentalIncomeId } from '@/helpers/rental-budget';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/Modal';
import { DatePicker } from '@/components/ui/DatePicker';
import { EmptyState, ProgressBar, StatusBadge, StatusPill, SubEnvelopeAccordion, SummaryHeader } from '@/components/design';

/** A household member who can be recorded as a utility bill's payer. */
export type BillPayerOption = {
  value: number;
  label: string;
  side: NonNullable<UtilityBill['paidBy']>;
};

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
  /** Delete one költésnapló entry of an envelope (caller confirms in UI). */
  onDeleteLedgerEntry?: (txId: number | string, entryId: number) => Promise<void>;
  onOpenGoalPayment: (goalRow: CashTransaction) => void;
  onUpdateTransaction: (id: number | string, data: Partial<Omit<CashTransaction, 'id'>>) => Promise<void>;
  onDeleteTransaction: (id: number | string) => Promise<void>;
  /** Utility (rezsi) bill rows: edit in the utilities bill modal. */
  onEditBill?: (bill: UtilityBill) => void;
  /** Utility bill paid state: paidDate + payer person and derived side. */
  onUpdateBill?: (
    bill: UtilityBill,
    patch: {
      paidDate: string | null;
      paidBy: UtilityBill['paidBy'];
      paidByUserId: number | null;
    },
  ) => Promise<void>;
  onDeleteBill?: (bill: UtilityBill) => Promise<void>;
  /** Payer choices (household members by name); null/undefined = none. */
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
/** Category state pill: colour always paired with words, never % alone
 *  when the state matters (kész / túllépve / lejárt). */
function categoryPill(params: {
  allEnvelopes: boolean;
  paid: number;
  groupTotal: number;
  pct: number;
  overdueCount: number;
}): { status: 'success' | 'danger' | 'warning' | 'info'; label: string } {
  const { allEnvelopes, paid, groupTotal, pct, overdueCount } = params;
  if (allEnvelopes) {
    if (paid > groupTotal) return { status: 'danger', label: 'Túllépve' };
    if (groupTotal > 0 && paid / groupTotal >= 0.8) return { status: 'warning', label: 'Közel a kerethez' };
    return { status: 'info', label: `${pct}%` };
  }
  if (overdueCount > 0) return { status: 'danger', label: `${overdueCount} lejárt` };
  if (groupTotal > 0 && paid >= groupTotal) return { status: 'success', label: '✓ Kész' };
  return { status: 'info', label: `${pct}%` };
}

/** Where an externally managed (synthetic) row is edited for real. */
function externalSource(id: string | number): { href: string; moduleLabel: string; note: string } | null {
  if (parseDebtPaymentId(id)) {
    return { href: '/debts', moduleLabel: 'Tartozások', note: 'Ez az előtörlesztés egy befizetési rekord: itt a dátumát módosíthatod vagy törölheted, az összeget és a bontást a Tartozások oldalon szerkesztheted. Ugyanaz a befizetés látszik mindkét helyen.' };
  }
  if (parseDebtInstallmentId(id)) {
    return { href: '/debts', moduleLabel: 'Tartozások', note: 'Ez a részlet egy befizetési rekord: itt a fizetés dátumát rögzítheted vagy vonhatod vissza, az összeget és a bontást a Tartozások oldalon szerkesztheted. Ugyanaz a befizetés látszik mindkét helyen.' };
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
  icon?: LucideIcon;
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
      'flex min-h-11 w-full items-center gap-2.5 rounded-[8px] px-3 py-2 text-left text-sm font-semibold',
      danger ? 'text-[#B42332] hover:bg-[#FDEBEC]' : 'text-[#13233B] hover:bg-[#EEF4FB]',
    );
  return (
    <span className="relative shrink-0">
      <button
        type="button"
        aria-label={`${label} műveletek`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); onToggle(); }}
        className="inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-[#5A6B84] hover:bg-[#E3EEF9] hover:text-[#13233B]"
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
            className="absolute right-0 top-11 z-20 flex w-60 max-w-[calc(100vw-2rem)] flex-col rounded-[10px] border border-[#D9E2EF] bg-white p-1 shadow-lg"
          >
            {items.map((item) =>
              item.note ? (
                <span key={item.label} className="px-3 py-2 text-[13px] leading-snug text-[#5A6B84]">
                  {item.note}
                </span>
              ) : item.href ? (
                <Link key={item.label} href={item.href} role="menuitem" className={itemClass(item.danger)} onClick={onClose}>
                  {item.icon ? <item.icon size={16} aria-hidden /> : null}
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
                  {item.icon ? <item.icon size={16} aria-hidden /> : null}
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
    getBillPortion, today, isReader, onEdit, onOpenLedger, onDeleteLedgerEntry, onOpenGoalPayment,
    onUpdateTransaction, onDeleteTransaction, onEditBill, onUpdateBill, onDeleteBill,
    billPayerOptions, requestDelete, exchangeRates = { HUF: 1 },
  } = props;
  const [dateModal, setDateModal] = useState<DateModalTarget | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(todayDate());
  const [selectedPayer, setSelectedPayer] = useState<number | null>(null);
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
    setSelectedPayer(
      bill.paidByUserId ??
        billPayerOptions?.find((o) => o.side === bill.paidBy)?.value ??
        billPayerOptions?.[0]?.value ??
        null,
    );
  };
  const grouped = mapTransactionsToGroupedFeed(items, type, includeBills, categories, monthlyBills, getBillPortion);
  const flat = Object.values(grouped).flat();
  const total = flat.reduce((s, r) => s + toHuf(r.amount, r.currency, exchangeRates), 0);
  const groupedView = type === 'expense' && includeBills;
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
        <div key={t.id} className="min-w-0 py-1.5">
          <SubEnvelopeAccordion
            title={t.description}
            breakdown={computeMerchantBreakdown(t.subItems ?? [], { currency: t.currency, exchangeRates })}
            frameAmount={toHuf(t.amount, t.currency, exchangeRates)}
            spentAmount={spent}
            open={openEnvelopeIds.has(String(t.id))}
            onOpenChange={(open) => toggleEnvelope(t.id, open)}
            onAdd={isReader ? undefined : () => onOpenLedger(t.id)}
            addLabel={`Új költés a ${t.description} keretbe`}
            onEdit={!isReader && original ? () => onEdit(original) : undefined}
            editLabel="Keret szerkesztése"
            onDelete={
              isReader
                ? undefined
                : () =>
                    requestDelete({
                      title: 'Keret törlése',
                      message: `Törlöd a „${t.description}" keretet? Keret: ${formatHUF(Math.round(toHuf(t.amount, t.currency, exchangeRates)))}, költésnaplójában ${(t.subItems ?? []).length} tétel van, a csatolt nyugtaképek is törlődnek. Ezt nem lehet visszavonni.`,
                      onConfirm: () => onDeleteTransaction(t.id),
                    })
            }
            deleteLabel="Keret törlése"
            onEntryTap={isReader ? undefined : (entry) => onOpenLedger(t.id, entry.id)}
            onEntryDelete={
              isReader || !onDeleteLedgerEntry
                ? undefined
                : (entry) =>
                    requestDelete({
                      title: 'Költés törlése',
                      message: `Törlöd ezt a költést? ${entry.reason} · −${formatHUF(Math.abs(entry.spentAmount))} · ${shortDate(entry.date)}. A csatolt nyugta képe is törlődik. Ezt nem lehet visszavonni.`,
                      onConfirm: () => onDeleteLedgerEntry(t.id, entry.id),
                    })
            }
            onMerchantTap={isReader ? undefined : () => onOpenLedger(t.id)}
          />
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
          ...(bill && onEditBill ? [{ label: 'Szerkesztés', icon: Pencil, onClick: () => onEditBill(bill) }] : []),
          ...(bill && onUpdateBill ? [{ label: dateLabel, icon: CalendarCheck, onClick: () => openBillDateModal(bill) }] : []),
          ...(bill && onDeleteBill
            ? [{
                label: 'Törlés',
                icon: Trash2,
                danger: true,
                onClick: () =>
                  requestDelete({
                    title: 'Rezsi tétel törlése',
                    message: `Törlöd a „${t.description}" rezsi tételt (${signed})? Ezt nem lehet visszavonni.`,
                    onConfirm: () => onDeleteBill(bill),
                  }),
              }]
            : []),
        ]
      : t.isSavingsGoal
        ? [
            { label: 'Befizetés', icon: Wallet, onClick: () => onOpenGoalPayment(t as unknown as CashTransaction) },
            { label: 'Cél szerkesztése / törlése a Megtakarítás oldalon', icon: ExternalLink, href: '/savings' },
          ]
        : external
          ? [
              { label: 'note', note: external.note },
              { label: dateLabel, icon: CalendarCheck, onClick: () => openTxDateModal(t as unknown as CashTransaction) },
              ...(parseDebtPaymentId(t.id)
                ? [{
                    label: 'Törlés',
                    icon: Trash2,
                    danger: true,
                    onClick: () =>
                      requestDelete({
                        title: 'Előtörlesztés törlése',
                        message: `Törlöd a „${t.description}" befizetést (${signed})? A tartozás és a költségvetés is frissül. Ezt nem lehet visszavonni.`,
                        onConfirm: () => onDeleteTransaction(t.id),
                      }),
                  }]
                : []),
              { label: `Megnyitás: ${external.moduleLabel}`, icon: ExternalLink, href: external.href },
            ]
          : [
              ...(original ? [{ label: 'Szerkesztés', icon: Pencil, onClick: () => onEdit(original) }] : []),
              { label: dateLabel, icon: CalendarCheck, onClick: () => openTxDateModal(t as unknown as CashTransaction) },
              {
                label: 'Törlés',
                icon: Trash2,
                danger: true,
                onClick: () =>
                  requestDelete({
                    title: 'Tétel törlése',
                    message: `Törlöd a „${t.description}" tételt (${signed})? A csatolt fájlok is törlődnek. Ezt nem lehet visszavonni.`,
                    onConfirm: () => onDeleteTransaction(t.id),
                  }),
              },
            ];

    const nameBlock = (
      <>
        <span className="flex min-w-0 items-center gap-2">
          <b className="min-w-0 truncate text-[15px] leading-snug text-[#13233B] sm:whitespace-normal">{t.description}</b>
          {t.isBill ? <span className="rounded-full bg-[#f3f4f6] px-2 py-px text-[11px] font-bold text-[#4b5563]">rezsi</span> : null}
          {t.isSavingsGoal ? <span className="rounded-full bg-[#f3f4f6] px-2 py-px text-[11px] font-bold text-[#4b5563]">cél</span> : null}
          {external ? <span className="rounded-full bg-[#f3f4f6] px-2 py-px text-[11px] font-bold text-[#4b5563]" title="A saját moduljából jön, csak egyszer számolva">szinkron</span> : null}
        </span>
        <span className="mt-0.5 flex min-w-0 items-center gap-1.5 truncate text-[13px] text-[#5A6B84] sm:flex-wrap sm:whitespace-normal">
          <span className="whitespace-nowrap">{t.dueDate ? shortDate(t.dueDate) : '—'}{overdue ? ' · lejárt, fizetendő' : !done ? ' · várható' : ''}</span>
          {badge && t.paidDate ? <StatusBadge kind={badge.kind} label={badge.label} /> : null}
        </span>
      </>
    );

    return (
      <div key={t.id} className="relative flex min-w-0 items-center gap-x-1 border-b border-[#D9E2EF] py-1.5 last:border-0 sm:items-start sm:gap-x-[11px] sm:py-2.5">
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
                className="min-h-11 w-full min-w-0 rounded-[8px] px-1 py-1 text-left hover:bg-[#EEF4FB]"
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
                className="ml-auto inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-[8px] px-1 text-right text-[15px] font-bold tabular-nums text-[#13233B] hover:bg-[#EEF4FB] max-sm:order-1 max-sm:min-h-6 sm:ml-0 sm:min-w-[104px] sm:justify-end"
              >
                {signed}
              </button>
            ) : (
              <b className="ml-auto inline-flex min-h-11 shrink-0 items-center whitespace-nowrap px-1 text-right text-[15px] tabular-nums text-[#13233B] max-sm:order-1 max-sm:min-h-6 sm:ml-0 sm:min-w-[104px] sm:justify-end">{signed}</b>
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

  return (
    <section className="section-panel-body rounded-[10px] border border-[#D9E2EF] bg-white p-[22px] max-sm:p-4" aria-label={title}>
      <div className="flex min-w-0 flex-row flex-wrap items-center gap-x-3 gap-y-1">
        {groupedView ? (
          <>
            <h2 className="min-w-0 flex-1 truncate text-[17px] font-bold leading-tight text-[#13233B] sm:whitespace-normal">{title}</h2>
            <span className="max-sm:hidden"><StatusPill status={statusTone}>{statusLabel}</StatusPill></span>
            <b className="shrink-0 whitespace-nowrap text-[15px] tabular-nums text-[#13233B]">{totalLabel ?? formatHUF(Math.round(total))}</b>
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
              amount={<b className="text-[15px] text-[#13233B]">{totalLabel ?? formatHUF(Math.round(total))}</b>}
              open={openGroups.has('__section__')}
              chevronSize={18}
            />
          </button>
        )}
      </div>
      {subtitle && sectionOpen ? <p className="mb-3 mt-1 text-[13px] text-[#5A6B84] max-sm:mb-2 max-sm:line-clamp-2">{subtitle}</p> : null}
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
            const groupOverdue = rows.filter(
              (r) => !r.isBudget && isDueOverdue(r, today) && !hasSettlementDate(r.paidDate),
            ).length;
            const pill = categoryPill({ allEnvelopes, paid, groupTotal, pct, overdueCount: groupOverdue });
            const allPaid = !allEnvelopes && groupTotal > 0 && paid >= groupTotal;
            const subtitle = allEnvelopes
              ? `Keret ${formatHUF(Math.round(groupTotal))} · ${frameRemainingText(Math.round(groupTotal - paid), formatHUF)}`
              : allPaid
                ? `${rows.length} tétel · minden kifizetve`
                : `${rows.length} tétel · kifizetve ${formatHUF(Math.round(paid))} · még fizetendő ${formatHUF(Math.round(Math.max(0, groupTotal - paid)))}`;
            const Icon = budgetCategoryIcon(group);
            const groupOpen = openGroups.has(group);
            return (
              <div key={group} className="border-b border-[#D9E2EF] py-2.5 last:border-0 max-sm:py-2">
                <button type="button" aria-expanded={groupOpen} onClick={() => toggleGroup(group)} className="flex min-h-11 w-full cursor-pointer items-center rounded-[8px] text-left hover:bg-[#F7FBFF]">
                  <SummaryHeader
                    icon={<span className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#E3EEF9] text-[#125E9F]"><Icon size={18} /></span>}
                    title={group}
                    subtitle={subtitle}
                    titleClassName="text-base text-[#13233B]"
                    pills={<StatusPill status={pill.status}>{pill.label}</StatusPill>}
                    amount={<b className="text-[#13233B]">{formatHUF(Math.round(allEnvelopes ? paid : groupTotal))}</b>}
                    open={groupOpen}
                    chevronSize={16}
                  />
                </button>
                <div className="ml-[46px] mt-1.5 max-sm:ml-0">
                  <ProgressBar
                    value={paid}
                    max={groupTotal}
                    size="sm"
                    tone={allEnvelopes ? 'frame' : groupOverdue > 0 ? 'danger' : 'completion'}
                    ariaLabel={
                      allEnvelopes
                        ? `${group}: ${formatHUF(Math.round(paid))} a ${formatHUF(Math.round(groupTotal))} keretből`
                        : `${group}: ${formatHUF(Math.round(paid))} kifizetve a ${formatHUF(Math.round(groupTotal))} összegből`
                    }
                  />
                </div>
                {groupOpen ? (
                  <div className="ml-[46px] mt-2 border-l-2 border-[#D9E2EF] pl-3 max-sm:ml-1 max-sm:pl-2">
                    <p className="mb-1 text-xs text-[#5A6B84]">
                      <b className="text-[#0B3D6E]">{group}</b> › {allEnvelopes ? 'keretek › költésnapló' : 'tételek'}
                    </p>
                    <div>{rows.map(renderItem)}</div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </>
      ) : (
        openGroups.has('__section__') ? (
          <>
            <p className="py-1 text-[13px] text-[#5A6B84]">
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
            <div className="flex min-w-0 items-center justify-between gap-3 rounded-[13px] border border-[#D9E2EF] bg-[#F7F9FC] px-3.5 py-3">
              <span className="min-w-0 text-[13px] text-[#5A6B84]">{type === 'income' ? 'Beérkezett összeg' : 'Kifizetett összeg'}</span>
              <b className="shrink-0 whitespace-nowrap tabular-nums">{dateModalAmount}</b>
            </div>
            {billSplit ? (
              <div className="space-y-1.5">
                <p className="text-[13px] font-bold text-[#13233B]">Ki fizette?</p>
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
                          ? 'bg-[#1673C4] text-white'
                          : 'bg-[#E3EEF9] text-[#125E9F] hover:bg-[#C9DDF2]',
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
                      selectedDate === q.date ? 'bg-[#1673C4] text-white' : 'bg-[#E3EEF9] text-[#125E9F] hover:bg-[#C9DDF2]',
                    )}>{q.label}</button>
                ))}
              </div>
              {dateModalDue ? (() => { const b = paymentTimingBadge(dateModalDue, selectedDate); return b ? <p><StatusBadge kind={b.kind} label={b.label.replace(/^Kifizetve: [^·]+· /, '')} /></p> : null; })() : null}
            </div>

            <div className="grid w-full grid-cols-2 gap-2 border-t border-[#D9E2EF] pt-3.5">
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
                      void onUpdateBill?.(dateModal.bill, {
                        paidDate: null,
                        paidBy: null,
                        paidByUserId: null,
                      });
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
                      paidBy: billSplit
                        ? (billPayerOptions.find((o) => o.value === selectedPayer)?.side ??
                          'household')
                        : dateModal.bill.paidBy,
                      paidByUserId: billSplit ? selectedPayer : dateModal.bill.paidByUserId,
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
