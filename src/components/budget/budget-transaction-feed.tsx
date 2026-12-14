'use client';

import { useState } from 'react';
import classNames from 'classnames';
import { Check, ChevronDown, MoreHorizontal, PiggyBank } from 'lucide-react';
import { budgetCategoryIcon } from './category-icon';
import { formatHUF, formatDate, isDueOverdue, hasSettlementDate, today as todayDate } from '@/utils';
import { formatTransactionAmount, toHuf } from '@/utils/money';
import type { CashTransaction, UtilityBill } from '@/types';
import { savingsCalculations } from '@/calculations/savings';
import { budgetCalculations } from '@/calculations/budget';
import { computeMerchantBreakdown, paymentTimingBadge } from '@/calculations/budget-insights';
import { isExternallyManagedBudgetRow, mapTransactionsToGroupedFeed, type BudgetTableItem } from '@/helpers/budget-feed';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/Modal';
import { DatePicker } from '@/components/ui/DatePicker';
import { EmptyState, ProgressBar, StatusBadge, StatusPill, SubEnvelopeAccordion } from '@/components/design';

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
  onOpenLedger: (txId: number | string) => void;
  onOpenGoalPayment: (goalRow: CashTransaction) => void;
  onUpdateTransaction: (id: number | string, data: Partial<Omit<CashTransaction, 'id'>>) => Promise<void>;
  onDeleteTransaction: (id: number | string) => Promise<void>;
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

export function BudgetTransactionFeed(props: BudgetTransactionFeedProps) {
  const {
    items, title, subtitle, totalLabel, type, includeBills = false, categories, monthlyBills,
    getBillPortion, today, isReader, onEdit, onOpenLedger, onOpenGoalPayment,
    onUpdateTransaction, onDeleteTransaction, requestDelete, exchangeRates = { HUF: 1 },
  } = props;
  const [dateModalTx, setDateModalTx] = useState<CashTransaction | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(todayDate());
  const [openEnvelopeIds, setOpenEnvelopeIds] = useState<ReadonlySet<string>>(new Set());
  // Categories/sections start collapsed (summary only); choice remembered per session.
  const storageKey = `budget-open:${title}`;
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(() => {
    try {
      const raw = sessionStorage.getItem(storageKey);
      return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
    } catch { return new Set(); }
  });
  const persistGroups = (next: ReadonlySet<string>) => {
    setOpenGroups(next);
    try { sessionStorage.setItem(storageKey, JSON.stringify([...next])); } catch { /* session only */ }
  };
  const toggleGroup = (group: string) => {
    const next = new Set(openGroups);
    if (next.has(group)) next.delete(group); else next.add(group);
    persistGroups(next);
  };
  const [menuId, setMenuId] = useState<string | null>(null);
  const toggleEnvelope = (id: number | string, open?: boolean) =>
    setOpenEnvelopeIds((prev) => {
      const next = new Set(prev); const key = String(id);
      if (open ?? !next.has(key)) next.add(key); else next.delete(key);
      return next;
    });
  const openDateModal = (tx: CashTransaction) => {
    setDateModalTx(tx);
    setSelectedDate(tx.paidDate ? tx.paidDate.slice(0, 10) : todayDate());
  };
  const grouped = mapTransactionsToGroupedFeed(items, type, includeBills, categories, monthlyBills, getBillPortion);
  const flat = Object.values(grouped).flat();
  const total = flat.reduce((s, r) => s + toHuf(r.amount, r.currency, exchangeRates), 0);
  const groupedView = type === 'expense' && includeBills;

  const paidOf = (t: BudgetTableItem): number => {
    if (t.isBudget && !t.isSavingsGoal) return budgetCalculations.ledgerSpentAmount(t as CashTransaction, exchangeRates, t.currency);
    if (t.isSavingsGoal) return toHuf(savingsCalculations.goalActual(t.subItems), t.currency, exchangeRates);
    return hasSettlementDate(t.paidDate) ? toHuf(t.amount, t.currency, exchangeRates) : 0;
  };

  const renderItem = (t: BudgetTableItem) => {
    if (t.isBudget && !t.isSavingsGoal && !t.isBill) {
      const spent = paidOf(t);
      return (
        <div key={t.id} className="py-2.5">
          <SubEnvelopeAccordion
            title={t.description}
            breakdown={computeMerchantBreakdown(t.subItems ?? [], { currency: t.currency, exchangeRates })}
            frameAmount={toHuf(t.amount, t.currency, exchangeRates)}
            spentAmount={spent}
            open={openEnvelopeIds.has(String(t.id))}
            onOpenChange={(open) => toggleEnvelope(t.id, open)}
            onAdd={isReader ? undefined : () => onOpenLedger(t.id)}
            addLabel={`+ Új költés a ${t.description} keretbe`}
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
    const canToggle = !isReader && !t.isBill;
    const showMenu = !t.isBill && !t.isSavingsGoal && !isExternallyManagedBudgetRow(t.id) && !isReader;
    const signed = `${type === 'income' ? '+' : '−'}${formatTransactionAmount(t.amount, t.currency, exchangeRates)}`;
    return (
      <div key={t.id} className="relative flex min-w-0 flex-wrap items-center gap-x-[11px] gap-y-2 border-b border-[#E6E3F2] py-2.5 last:border-0">
        <button
          type="button"
          disabled={!canToggle}
          aria-label={done ? `${t.description}: fizetve` : `${t.description}: fizetettnek jelölés`}
          title={canToggle ? 'Kifizetés rögzítése' : undefined}
          onClick={() => {
            if (t.isSavingsGoal) onOpenGoalPayment(t as unknown as CashTransaction);
            else openDateModal(t as unknown as CashTransaction);
          }}
          className={classNames(
            'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-white',
            done ? 'border-[#1E9E6A] bg-[#1E9E6A]' : overdue ? 'border-[#DE3B4B] bg-[#FDEBEC]' : 'border-[#d1d5db] bg-white',
            canToggle && 'cursor-pointer',
          )}
        >
          {done ? <Check size={14} strokeWidth={3} /> : null}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <b className="min-w-0 break-words text-[15px] leading-snug text-[#211D33]">{t.description}</b>
            {t.isBill ? <span className="rounded-full bg-[#f3f4f6] px-2 py-px text-[11px] font-bold text-[#4b5563]">rezsi</span> : null}
            {t.isSavingsGoal ? <span className="rounded-full bg-[#f3f4f6] px-2 py-px text-[11px] font-bold text-[#4b5563]">cél</span> : null}
            {isExternallyManagedBudgetRow(t.id) ? <span className="rounded-full bg-[#f3f4f6] px-2 py-px text-[11px] font-bold text-[#4b5563]" title="A saját moduljából jön, csak egyszer számolva">szinkron</span> : null}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13px] text-[#6E6A82]">
            <span>{t.dueDate ? shortDate(t.dueDate) : '—'}{overdue ? ' · lejárt, fizetendő' : !done ? ' · várható' : ''}</span>
            {badge && t.paidDate ? <StatusBadge kind={badge.kind} label={badge.label} /> : null}
          </div>
        </div>
        {t.isSavingsGoal && !goalPaid && !isReader ? (
          <Button type="button" size="sm" variant="outline" onClick={() => onOpenGoalPayment(t as unknown as CashTransaction)}>
            {goalActual > 0 ? 'További befizetés' : 'Befizetés'}
          </Button>
        ) : (
          <StatusPill status={done ? 'success' : overdue ? 'danger' : 'warning'}>
            {done ? (type === 'income' ? 'Fizetve' : 'Fizetve') : overdue ? 'Lejárt' : 'Fizetendő'}
          </StatusPill>
        )}
        <b className="ml-auto whitespace-nowrap text-right text-[15px] tabular-nums text-[#211D33] sm:min-w-[104px]">{signed}</b>
        {showMenu ? (
          <span className="relative shrink-0">
            <button type="button" aria-label={`${t.description} műveletek`} aria-expanded={menuId === String(t.id)}
              onClick={() => setMenuId(menuId === String(t.id) ? null : String(t.id))}
              className="inline-flex h-8 w-6 items-center justify-center text-[#6E6A82] hover:text-[#211D33]">
              <MoreHorizontal size={18} />
            </button>
            {menuId === String(t.id) ? (
              <span className="absolute right-0 top-8 z-20 flex w-36 flex-col rounded-lg border border-[#E6E3F2] bg-white p-1 shadow-lg">
                <button type="button" className="rounded-md px-3 py-2 text-left text-sm font-semibold hover:bg-[#F4F2FE]"
                  onClick={() => { setMenuId(null); const o = items.find((i) => i.id === t.id); if (o) onEdit(o); }}>Szerkesztés</button>
                <button type="button" className="rounded-md px-3 py-2 text-left text-sm font-semibold text-[#B42332] hover:bg-[#FDEBEC]"
                  onClick={() => { setMenuId(null); requestDelete({ title: 'Tétel törlése', message: `Biztosan törlöd a „${t.description}" tételt? Ez a művelet nem vonható vissza.`, onConfirm: () => onDeleteTransaction(t.id as number) }); }}>Törlés</button>
              </span>
            ) : null}
          </span>
        ) : <span className="w-6 shrink-0" />}
      </div>
    );
  };

  return (
    <section className="rounded-[10px] border border-[#E6E3F2] bg-white p-[22px] max-sm:p-4" aria-label={title}>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-[17px] font-bold leading-tight text-[#211D33]">{title}</h2>
        <span className="flex items-center gap-3">
          {flat.length > 0 ? (
            <button
              type="button"
              className="text-[13px] font-bold text-[#5748D6] hover:underline"
              onClick={() => {
                const keys = groupedView ? Object.keys(grouped) : ['__section__'];
                persistGroups(openGroups.size >= keys.length ? new Set() : new Set(keys));
              }}
            >
              {openGroups.size >= (groupedView ? Object.keys(grouped).length : 1) ? 'Összes becsukása' : 'Összes kinyitása'}
            </button>
          ) : null}
          <b className="text-[15px] tabular-nums text-[#211D33]">{totalLabel ?? formatHUF(Math.round(total))}</b>
        </span>
      </div>
      {subtitle ? <p className="mb-3 mt-1 text-[13px] text-[#6E6A82]">{subtitle}</p> : <div className="mb-2" />}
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
              <div key={group} className="border-b border-[#E6E3F2] py-3.5 last:border-0">
                <button type="button" aria-expanded={openGroups.has(group)} onClick={() => toggleGroup(group)} className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-2.5 text-left">
                  <span className="flex min-w-0 items-center gap-[9px] font-bold text-[#211D33]">
                    <span className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#EFEDFD] text-[#5748D6]"><Icon size={18} /></span>
                    <span className="min-w-0 truncate">{group}</span>
                  </span>
                  <span className="flex min-w-0 flex-wrap items-center justify-end gap-2">
                    <b className="whitespace-nowrap tabular-nums">{formatHUF(Math.round(allEnvelopes ? paid : groupTotal))}</b>
                    {allEnvelopes ? <span className="text-[13px] text-[#6E6A82]">/ keret {formatHUF(Math.round(groupTotal))}</span> : null}
                    <StatusPill status={percentPill(pct)}>{pct}%</StatusPill>
                    <ChevronDown size={16} className={classNames('text-[#6E6A82] transition-transform', openGroups.has(group) && 'rotate-180')} />
                  </span>
                </button>
                <div className="my-2.5"><ProgressBar value={paid} max={groupTotal} size="md" tone="thresholds" /></div>
                <div className="mb-1.5 flex flex-wrap justify-between gap-2 text-[13px] text-[#6E6A82]">
                  <span>Kifizetve {formatHUF(Math.round(paid))} · még fizetendő {formatHUF(Math.round(Math.max(0, groupTotal - paid)))}</span>
                  {allEnvelopes ? <span>keretből marad {formatHUF(Math.round(groupTotal - paid))}</span> : null}
                </div>
                {openGroups.has(group) ? (
                  <>
                    {rows.some((r) => r.isBudget && !r.isSavingsGoal) ? (
                      <p className="mb-1 mt-0.5 text-[13px] text-[#6E6A82]">Alkeretek saját költésnaplóval. A sorra kattintva helyben nyílik a részletezés, nem új oldalon.</p>
                    ) : null}
                    <div>{rows.map(renderItem)}</div>
                  </>
                ) : null}
              </div>
            );
          })}
          <div className="mt-3 flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-[#6E6A82]">
            <span><i className="mr-1 inline-block h-2 w-[22px] rounded-full bg-[#1E9E6A] align-middle" />rendben</span>
            <span><i className="mr-1 inline-block h-2 w-[22px] rounded-full bg-[#2E7CD6] align-middle" />félúton</span>
            <span><i className="mr-1 inline-block h-2 w-[22px] rounded-full bg-[#E8890C] align-middle" />figyelj</span>
            <span><i className="mr-1 inline-block h-2 w-[22px] rounded-full bg-[#DE3B4B] align-middle" />majdnem tele / túllépve</span>
          </div>
        </>
      ) : (
        <>
          <button type="button" aria-expanded={openGroups.has('__section__')} onClick={() => toggleGroup('__section__')}
            className="flex w-full flex-wrap items-center justify-between gap-2 py-1 text-left text-[13px] text-[#6E6A82]">
            <span>
              {flat.length} tétel · {type === 'income' ? 'befolyt' : 'kifizetve'}{' '}
              {formatHUF(Math.round(flat.reduce((s, r) => s + paidOf(r), 0)))} · még várható{' '}
              {formatHUF(Math.round(Math.max(0, total - flat.reduce((s, r) => s + paidOf(r), 0))))}
            </span>
            <ChevronDown size={16} className={classNames('transition-transform', openGroups.has('__section__') && 'rotate-180')} />
          </button>
          {openGroups.has('__section__') ? <div>{flat.map(renderItem)}</div> : null}
        </>
      )}
      <Modal
        isOpen={dateModalTx !== null}
        onClose={() => setDateModalTx(null)}
        title={type === 'income' ? 'Mikor érkezett be?' : 'Mikor fizetted be?'}
        description={dateModalTx ? `${dateModalTx.description} · Határidő: ${shortDate(dateModalTx.dueDate)}` : undefined}
        size="sm"
      >
        {dateModalTx && (
          <div className="flex min-w-0 flex-col gap-3.5">
            <div className="flex min-w-0 items-center justify-between gap-3 rounded-[13px] border border-[#E6E3F2] bg-[#FAF9FF] px-3.5 py-3">
              <span className="text-[13px] text-[#6E6A82]">{type === 'income' ? 'Beérkezett összeg' : 'Kifizetett összeg'}</span>
              <b className="whitespace-nowrap tabular-nums">{formatTransactionAmount(dateModalTx.amount, dateModalTx.currency, exchangeRates)}</b>
            </div>
            <div className="space-y-1.5">
              <DatePicker
                value={selectedDate}
                onChange={(val) => setSelectedDate(val)}
                placeholder="Válassz dátumot"
              />
              <div className="my-2.5 flex flex-wrap gap-2">
                {[{label:'Ma',date:todayDate()},{label:'Tegnap',date:yesterdayDate()}].map((q)=>(
                  <button key={q.label} type="button" onClick={()=>setSelectedDate(q.date)}
                    className={selectedDate===q.date?'rounded-full bg-[#6D5DF6] px-[11px] py-1.5 text-[13px] font-bold text-white':'rounded-full bg-[#EFEDFD] px-[11px] py-1.5 text-[13px] font-bold text-[#5748D6]'}>{q.label}</button>
                ))}
                <span className="rounded-full bg-[#EFEDFD] px-[11px] py-1.5 text-[13px] font-bold text-[#5748D6]">Másik nap…</span>
              </div>
              {(() => { const b = paymentTimingBadge(dateModalTx.dueDate, selectedDate); return b ? <p><StatusBadge kind={b.kind} label={b.label.replace(/^Kifizetve: [^·]+· /,'')} /></p> : null; })()}
            </div>

            <div className="grid w-full grid-cols-2 gap-2 border-t border-[#E6E3F2] pt-3.5">
              <div className="contents">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 w-full"
                  onClick={() => setDateModalTx(null)}
                >
                  Mégse
                </Button>
                {hasSettlementDate(dateModalTx.paidDate) && (
                  <Button
                    type="button"
                    variant="destructive"
                    className="min-h-11 w-full text-xs"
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
                className={hasSettlementDate(dateModalTx.paidDate) ? 'col-span-2 min-h-11 w-full' : 'min-h-11 w-full'}
                onClick={() => {
                  void onUpdateTransaction(dateModalTx.id, { paidDate: selectedDate });
                  setDateModalTx(null);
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
