'use client';

import React from 'react';
import classNames from 'classnames';

import { formatHUF, today, hasSettlementDate } from '@/utils';
import { utilitiesCalculations } from '@/calculations/utilities';
import { paymentTimingBadge } from '@/calculations/budget-insights';
import { utilitiesClient } from '@/lib/api-client';
import { useUtilitiesStore } from '@/stores/utilitiesStore';
import { StatusCodes } from '@/types/api';
import { Button } from '@/components/ui/button';
import { ClickableSelect } from '@/components/ui/clickable-select';
import { DatePicker } from '@/components/ui/DatePicker';
import { Modal } from '@/components/ui/Modal';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import { BillRowActions } from './bill-row-actions';
import {
  StatusBadge,
  StatusPill,
  StatusToggleButton,
  EmptyState,
  DueDateCell,
} from '@/components/design';
import {
  CalendarDays,
  CheckCircle,
  ChevronDown,
  Clock,
  Receipt,
  Users,
  User,
  XCircle,
} from 'lucide-react';
import type { UtilityBill, UtilitySplitRule } from '@/types';
import type { UtilitySplitLabels } from '@/calculations/utilities';
import { utilityVisual } from '../utility-visual';
import { compactUtilityPaidLabel, shortUtilityDate } from '../bill-payment-label';

interface BillsTableProps {
  sortedBills: UtilityBill[];
  filteredBills: UtilityBill[];
  selectedMonth: number;
  selectedYear: number;
  utilitySplitEnabled: boolean;
  utilityLabels: UtilitySplitLabels;
  isReader: boolean;
  onEditBill: (bill: UtilityBill) => void;
  onRefresh: () => void;
}

type Payer = NonNullable<UtilityBill['paidBy']>;

interface PaymentDraft {
  bill: UtilityBill;
  /** Who paid; null while the payer still has to be chosen (split mode). */
  payer: Payer | null;
  date: string;
  /** True when the "Másik nap" date picker is the active choice. */
  custom: boolean;
}

function yesterdayOf(todayStr: string): string {
  const [y, m, d] = todayStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

function getRuleBadge(rule: UtilitySplitRule, utilityLabels: UtilitySplitLabels) {
  if (rule === 'shared') {
    return (
      <StatusPill status="info" size="xs">
        <Users size={9} strokeWidth={2.4} /> Közös 50/50
      </StatusPill>
    );
  }
  return (
    <StatusPill status="neutral" size="xs">
      <User size={9} strokeWidth={2.4} /> {utilitiesCalculations.privateRuleOwnerLabel(rule, utilityLabels)}
    </StatusPill>
  );
}

/**
 * Row status line: payer + paid date stay visible on the row itself.
 * Paid bills get the compact budget-style badge ("Kifizetve: dec. 3. ·
 * 3 nap késéssel"); editors can tap it to change payer/date or unpay,
 * readers only see it.
 */
function BillStatusLine({
  bill,
  utilitySplitEnabled,
  utilityLabels,
  isOverdue,
  isReader,
  pending,
  onOpenPayment,
}: {
  bill: UtilityBill;
  utilitySplitEnabled: boolean;
  utilityLabels: UtilitySplitLabels;
  isOverdue: boolean;
  isReader: boolean;
  pending: boolean;
  onOpenPayment: (bill: UtilityBill) => void;
}) {
  const unsettled = utilitiesCalculations.isBillUnsettled(bill, utilitySplitEnabled);
  const timing = paymentTimingBadge(bill.dueDate, bill.paidDate);
  const paidLabel = compactUtilityPaidLabel(bill.dueDate, bill.paidDate);

  const paidBadge = (
    <StatusBadge
      kind={timing?.kind ?? 'paid'}
      label={paidLabel ?? 'Kifizetve · dátum nélkül'}
    />
  );

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {!unsettled ? (
        isReader ? (
          paidBadge
        ) : (
          <button
            type="button"
            disabled={pending}
            onClick={() => onOpenPayment(bill)}
            title={`${bill.type}: fizető és fizetési dátum módosítása`}
            aria-label={`${bill.type}: fizető és fizetési dátum módosítása`}
            className="inline-flex items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 disabled:cursor-not-allowed disabled:opacity-60 max-lg:min-h-11"
          >
            {paidBadge}
          </button>
        )
      ) : isOverdue ? (
        <StatusBadge kind="overdue" label="Lejárt" />
      ) : (
        <StatusBadge kind="pending" label="Függőben" />
      )}
      {bill.paidBy && (utilitySplitEnabled || hasSettlementDate(bill.paidDate)) ? (
        <StatusPill status="neutral" size="xs">
          <User size={9} strokeWidth={2.4} aria-hidden />{' '}
          {utilitiesCalculations.payerSideLabel(bill.paidBy, utilityLabels)} fizette
        </StatusPill>
      ) : null}
      {unsettled && hasSettlementDate(bill.paidDate) ? (
        <StatusPill status="warning" size="xs">
          <CalendarDays size={9} strokeWidth={2.4} aria-hidden /> {shortUtilityDate(bill.paidDate as string)} ·
          fizető hiányzik
        </StatusPill>
      ) : null}
      {utilitySplitEnabled ? getRuleBadge(bill.splitRule, utilityLabels) : null}
    </span>
  );
}

export function UtilitiesBillsTable({
  sortedBills,
  selectedMonth,
  selectedYear,
  utilitySplitEnabled,
  utilityLabels,
  isReader,
  onEditBill,
  onRefresh,
}: BillsTableProps) {
  const { requestDelete, ConfirmDeleteModal } = useConfirmDelete();
  const patchBill = useUtilitiesStore((s) => s.patchBill);
  const todayStr = today();
  const { householdPayerLabel, partnerPayerLabel } = utilityLabels;
  const [pendingId, setPendingId] = React.useState<number | null>(null);
  const [paymentDraft, setPaymentDraft] = React.useState<PaymentDraft | null>(null);
  // Bills start collapsed (compact summary row); explicit opens are
  // remembered for the session.
  const [openIds, setOpenIds] = React.useState<ReadonlySet<number>>(() => {
    try {
      const raw = sessionStorage.getItem('utilities-bills-open-v1');
      return raw ? new Set(JSON.parse(raw) as number[]) : new Set<number>();
    } catch {
      return new Set<number>();
    }
  });
  const persistOpen = (next: ReadonlySet<number>) => {
    setOpenIds(next);
    try {
      sessionStorage.setItem('utilities-bills-open-v1', JSON.stringify([...next]));
    } catch {
      /* session only */
    }
  };
  const toggleBill = (id: number) => {
    const next = new Set(openIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    persistOpen(next);
  };

  const billOverdue = (row: UtilityBill) =>
    utilitiesCalculations.isBillOverdue(row, { splitEnabled: utilitySplitEnabled, today: todayStr });

  const updateBill = async (bill: UtilityBill, payload: Record<string, unknown>): Promise<boolean> => {
    const previous = bill;
    patchBill(bill.id, { ...bill, ...payload } as UtilityBill);
    setPendingId(bill.id);
    try {
      const res = await utilitiesClient.update(bill.id, payload);
      if (!res || res[0] !== StatusCodes.Http200) throw new Error('API Error');
      patchBill(bill.id, res[1]);
      return true;
    } catch (error) {
      patchBill(bill.id, previous);
      console.error('[UtilitiesBillsTable] update failed', error);
      return false;
    } finally {
      setPendingId(null);
    }
  };

  /**
   * Opens the budget-style "Mikor fizetted be?" modal. `payerOverride`
   * carries the payer just picked in the row select (null = the
   * "Fizetendő" choice, confirmed inside the modal); without it the
   * bill's current payer/date are preselected for editing.
   */
  const openPayment = (bill: UtilityBill, payerOverride?: Payer | null) => {
    if (isReader) return;
    const date = hasSettlementDate(bill.paidDate) ? (bill.paidDate as string).slice(0, 10) : todayStr;
    setPaymentDraft({
      bill,
      payer: payerOverride !== undefined ? payerOverride : bill.paidBy,
      date,
      custom: date !== todayStr && date !== yesterdayOf(todayStr),
    });
  };

  const draftPending = paymentDraft !== null && pendingId === paymentDraft.bill.id;
  const draftTiming = paymentDraft
    ? paymentTimingBadge(paymentDraft.bill.dueDate, paymentDraft.date || null)
    : null;
  const draftPaidLabel = paymentDraft
    ? compactUtilityPaidLabel(paymentDraft.bill.dueDate, paymentDraft.date || null)
    : null;
  const draftCanSave =
    paymentDraft !== null &&
    paymentDraft.date !== '' &&
    (!utilitySplitEnabled || paymentDraft.payer !== null) &&
    !draftPending;
  const draftCanClear =
    paymentDraft !== null &&
    (paymentDraft.bill.paidBy !== null || hasSettlementDate(paymentDraft.bill.paidDate));

  const savePayment = async () => {
    if (!paymentDraft || !draftCanSave) return;
    const payload: Record<string, unknown> = utilitySplitEnabled
      ? { paidBy: paymentDraft.payer, paidDate: paymentDraft.date }
      : { paidDate: paymentDraft.date };
    if (await updateBill(paymentDraft.bill, payload)) setPaymentDraft(null);
  };

  const clearPayment = async () => {
    if (!paymentDraft || draftPending) return;
    // Split mode clears who paid together with the date (the payer is
    // what settles the bill there); without split only the date clears,
    // exactly as the old toggle behaved.
    const payload: Record<string, unknown> = utilitySplitEnabled
      ? { paidBy: null, paidDate: null }
      : { paidDate: null };
    if (await updateBill(paymentDraft.bill, payload)) setPaymentDraft(null);
  };

  const statusLine = (bill: UtilityBill) => (
    <BillStatusLine
      bill={bill}
      utilitySplitEnabled={utilitySplitEnabled}
      utilityLabels={utilityLabels}
      isOverdue={billOverdue(bill)}
      isReader={isReader}
      pending={pendingId === bill.id}
      onOpenPayment={(b) => openPayment(b)}
    />
  );

  const statusCell = (bill: UtilityBill, touchTarget = false) => (
    <BillStatusCell
      bill={bill}
      utilitySplitEnabled={utilitySplitEnabled}
      isReader={isReader}
      isOverdue={billOverdue(bill)}
      pending={pendingId === bill.id}
      householdPayerLabel={householdPayerLabel}
      partnerPayerLabel={partnerPayerLabel}
      utilityLabels={utilityLabels}
      touchTarget={touchTarget}
      onOpenPayment={openPayment}
    />
  );

  const overdueCount = sortedBills.filter((bill) => billOverdue(bill)).length;
  const billsTotal = sortedBills.reduce((sum, bill) => sum + bill.total, 0);
  const allOpen =
    sortedBills.length > 0 && sortedBills.every((bill) => openIds.has(bill.id));
  const DraftIcon = paymentDraft ? utilityVisual(paymentDraft.bill.type).icon : Receipt;

  return (
    <section
      aria-label={`Számlák · ${selectedYear}. ${String(selectedMonth).padStart(2, '0')}.`}
      className="rounded-[10px] border border-[#D9E2EF] bg-white p-[22px] max-sm:p-3.5"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="min-w-0 flex-1 break-normal text-[17px] font-bold leading-tight text-[#13233B] [overflow-wrap:normal] hyphens-none">
          Számlák · {selectedYear}. {String(selectedMonth).padStart(2, '0')}.
        </h2>
        <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 sm:contents">
          {overdueCount > 0 ? (
            <StatusPill status="danger" dot>
              {overdueCount} lejárt
            </StatusPill>
          ) : sortedBills.length > 0 ? (
            <StatusPill status="primary" className="max-sm:hidden">{sortedBills.length} tétel</StatusPill>
          ) : null}
          <b className="ml-auto shrink-0 whitespace-nowrap text-[15px] tabular-nums text-[#13233B] max-sm:hidden sm:ml-0">
            {formatHUF(billsTotal)}
          </b>
        </span>
      {sortedBills.length > 0 ? (
        <button
          type="button"
          aria-label={allOpen ? 'Összes tétel becsukása' : 'Összes tétel kinyitása'}
          className="inline-flex min-h-11 items-center text-[13px] font-bold text-[#125E9F] hover:underline max-sm:min-h-9"
          onClick={() =>
            persistOpen(allOpen ? new Set<number>() : new Set(sortedBills.map((b) => b.id)))
          }
        >
          <span className="max-sm:hidden">{allOpen ? 'Összes becsukása' : 'Összes kinyitása'}</span>
          <span className="sm:hidden">{allOpen ? 'Becsukás' : 'Mind'}</span>
        </button>
      ) : null}
      </div>
      {sortedBills.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="Nincsenek rögzített tételek"
          description="Másold az előző hónapot, töltsd ki sablonból, vagy rögzíts kézzel."
        />
      ) : (
        <>
          <ul className="flex flex-col">
            {sortedBills.map((bill) => {
              const visual = utilityVisual(bill.type);
              const Icon = visual.icon;
              const open = openIds.has(bill.id);
              const unsettled = utilitiesCalculations.isBillUnsettled(
                bill,
                utilitySplitEnabled,
              );
              const overdue = billOverdue(bill);
              return (
                <li
                  key={bill.id}
                  className={classNames(
                    'border-b border-[#D9E2EF] last:border-0',
                    overdue ? 'max-sm:order-1' : unsettled ? 'max-sm:order-2' : 'max-sm:order-3',
                  )}
                >
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => toggleBill(bill.id)}
                    className="flex min-h-[64px] w-full min-w-0 items-center gap-2.5 py-2 text-left sm:min-h-11 sm:py-2.5"
                  >
                    <span className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#E3EEF9] text-[#125E9F]">
                      <Icon size={18} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-bold leading-tight text-[#13233B] sm:text-base">
                        {bill.type}
                      </span>
                      <span className="mt-0.5 block truncate text-xs leading-tight text-[#5A6B84]">
                        Határidő: {shortUtilityDate(bill.dueDate)}
                        {!unsettled
                          ? ` · ${compactUtilityPaidLabel(bill.dueDate, bill.paidDate) ?? 'Kifizetve'}`
                          : overdue
                            ? ' · lejárt'
                            : ' · fizetésre vár'}
                        {bill.paidBy && utilitySplitEnabled
                          ? ` · ${utilitiesCalculations.payerSideLabel(bill.paidBy, utilityLabels)} fizette`
                          : ''}
                      </span>
                    </span>
                    <span className={!unsettled ? 'shrink-0 max-sm:hidden' : 'shrink-0'}>
                      <StatusPill status={!unsettled ? 'success' : overdue ? 'danger' : 'warning'}>
                        {!unsettled ? 'Kifizetve' : overdue ? 'Lejárt' : 'Függőben'}
                      </StatusPill>
                    </span>
                    <b className="shrink-0 whitespace-nowrap tabular-nums text-[#13233B]">
                      {formatHUF(bill.total)}
                    </b>
                    <ChevronDown
                      size={16}
                      aria-hidden
                      className={classNames('shrink-0 text-[#5A6B84] transition-transform', open && 'rotate-180')}
                    />
                  </button>
                  {open ? (
                    <div className="pb-3 pl-[44px] max-sm:pl-0">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                          Határidő
                          <DueDateCell date={bill.dueDate} today={todayStr} overdue={overdue} />
                        </span>
                        {statusLine(bill)}
                      </div>
                      <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                        {statusCell(bill, true)}
                        {!isReader ? (
                          <div className="sm:ml-auto">
                            <BillRowActions
                              bill={bill}
                              onEdit={onEditBill}
                              onDeleted={onRefresh}
                              requestDelete={requestDelete}
                              variant="labelled"
                            />
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <details className="mt-2 text-[13px] text-[#5A6B84]">
            <summary className="flex min-h-11 cursor-pointer items-center font-bold text-[#125E9F]">
              Hogyan jelölöm a fizetést?
            </summary>
            <p>
              {utilitySplitEnabled
                ? 'Nyisd ki a tételt, és válaszd ki, ki fizette — utána megadhatod a fizetés napját (ma, tegnap vagy másik nap). Függőbenre állítva a felugró ablakban törölheted a kifizetést.'
                : 'Nyisd ki a tételt, és koppints a státuszra: megadhatod, mikor fizetted be (ma, tegnap vagy másik nap), módosíthatod a dátumot, vagy visszaállíthatod fizetetlenre.'}{' '}
              A tételek határidő szerinti sorrendben vannak.
            </p>
          </details>
        </>
      )}
      <ConfirmDeleteModal />
      <Modal
        isOpen={paymentDraft !== null}
        onClose={() => {
          if (!draftPending) setPaymentDraft(null);
        }}
        title="Mikor fizetted be?"
        description={
          paymentDraft
            ? `${paymentDraft.bill.type} · Határidő: ${shortUtilityDate(paymentDraft.bill.dueDate)}`
            : undefined
        }
        icon={<DraftIcon size={18} aria-hidden />}
        size="sm"
      >
        {paymentDraft && (
          <div className="flex min-w-0 flex-col gap-3.5">
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-[10px] border border-[#D9E2EF] bg-[#F7F9FC] p-4">
              <span className="text-[13px] text-[#5A6B84]">Kifizetett összeg</span>
              <b className="whitespace-nowrap tabular-nums">{formatHUF(paymentDraft.bill.total)}</b>
            </div>

            {utilitySplitEnabled ? (
              <fieldset className="min-w-0">
                <legend className="mb-1.5 text-[13px] font-semibold text-[#13233B]">Ki fizette?</legend>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { value: 'household' as Payer, label: householdPayerLabel, Icon: Users },
                      { value: 'partner' as Payer, label: partnerPayerLabel, Icon: User },
                    ]
                  ).map(({ value, label, Icon }) => {
                    const selected = paymentDraft.payer === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={selected}
                        disabled={draftPending}
                        onClick={() => setPaymentDraft({ ...paymentDraft, payer: value })}
                        className={classNames(
                          'inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-[13px] py-1.5 text-[13px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0 sm:flex-none',
                          selected
                            ? 'bg-[#1673C4] text-white'
                            : 'bg-[#E3EEF9] text-[#125E9F] hover:bg-[#C9DDF2]',
                        )}
                      >
                        <Icon size={13} strokeWidth={2.4} aria-hidden /> {label}
                      </button>
                    );
                  })}
                </div>
                {paymentDraft.payer === null ? (
                  <p className="mt-1.5 text-xs text-[#5A6B84]">
                    Válaszd ki, ki fizette — vagy állítsd vissza fizetetlenre lent.
                  </p>
                ) : null}
              </fieldset>
            ) : null}

            <div className="space-y-1.5">
              <p className="text-[13px] font-semibold text-[#13233B]">Mikor?</p>
              <div className="flex flex-wrap gap-2">
                {[
                  { label: 'Ma', date: todayStr, custom: false },
                  { label: 'Tegnap', date: yesterdayOf(todayStr), custom: false },
                ].map((q) => {
                  const selected = !paymentDraft.custom && paymentDraft.date === q.date;
                  return (
                    <button
                      key={q.label}
                      type="button"
                      aria-pressed={selected}
                      disabled={draftPending}
                      onClick={() =>
                        setPaymentDraft({ ...paymentDraft, date: q.date, custom: false })
                      }
                      className={classNames(
                        'min-h-11 flex-1 whitespace-nowrap rounded-full px-[13px] py-1.5 text-[13px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0 sm:flex-none',
                        selected
                          ? 'bg-[#1673C4] text-white'
                          : 'bg-[#E3EEF9] text-[#125E9F] hover:bg-[#C9DDF2]',
                      )}
                    >
                      {q.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-pressed={paymentDraft.custom}
                  aria-expanded={paymentDraft.custom}
                  disabled={draftPending}
                  onClick={() => setPaymentDraft({ ...paymentDraft, custom: true })}
                  className={classNames(
                    'inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-[13px] py-1.5 text-[13px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0 sm:flex-none',
                    paymentDraft.custom
                      ? 'bg-[#1673C4] text-white'
                      : 'bg-[#E3EEF9] text-[#125E9F] hover:bg-[#C9DDF2]',
                  )}
                >
                  <CalendarDays size={13} strokeWidth={2.4} aria-hidden /> Másik nap…
                </button>
              </div>
              {paymentDraft.custom ? (
                <DatePicker
                  value={paymentDraft.date}
                  onChange={(val) =>
                    setPaymentDraft({ ...paymentDraft, date: val, custom: true })
                  }
                  placeholder="Válassz dátumot"
                  disabled={draftPending}
                />
              ) : null}
              {draftPaidLabel ? (
                <p>
                  <StatusBadge kind={draftTiming?.kind ?? 'paid'} label={draftPaidLabel} />
                </p>
              ) : (
                <p className="text-xs text-[#5A6B84]">Válassz fizetési dátumot a mentéshez.</p>
              )}
            </div>

            <div className="grid w-full grid-cols-1 gap-2 border-t border-[#D9E2EF] pt-4 min-[420px]:grid-cols-2">
              <div className="contents">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 w-full"
                  disabled={draftPending}
                  onClick={() => setPaymentDraft(null)}
                >
                  Mégse
                </Button>
                {draftCanClear ? (
                  <Button
                    type="button"
                    variant="destructive"
                    className="min-h-11 w-full text-xs"
                    loading={draftPending}
                    onClick={() => void clearPayment()}
                  >
                    Fizetetlenre állítás
                  </Button>
                ) : null}
              </div>
              <Button
                type="button"
                className={draftCanClear ? 'min-h-11 w-full min-[420px]:col-span-2' : 'min-h-11 w-full'}
                disabled={!draftCanSave}
                loading={draftPending}
                onClick={() => void savePayment()}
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

interface BillStatusCellProps {
  bill: UtilityBill;
  utilitySplitEnabled: boolean;
  isReader: boolean;
  isOverdue: boolean;
  pending: boolean;
  householdPayerLabel: string;
  partnerPayerLabel: string;
  utilityLabels: UtilitySplitLabels;
  /** Mobil kártyán legalább 44px magas érintőfelület. */
  touchTarget?: boolean;
  onOpenPayment: (bill: UtilityBill, payerOverride?: Payer | null) => void;
}

function BillStatusCell({
  bill,
  utilitySplitEnabled,
  isReader,
  isOverdue,
  pending,
  householdPayerLabel,
  partnerPayerLabel,
  utilityLabels,
  touchTarget = false,
  onOpenPayment,
}: BillStatusCellProps) {
  if (utilitySplitEnabled) {
    // Who paid stays the main control; picking/changing a payer (or
    // "Fizetendő") opens the date modal instead of stamping today.
    return (
      <span className="inline-flex max-w-full flex-wrap items-center justify-center gap-1.5">
        <ClickableSelect
          value={bill.paidBy || 'Fizetendő'}
          tone={bill.paidBy ? 'success' : 'warning'}
          className={touchTarget ? 'min-h-11 px-3 [&>select]:min-h-11 [&>select]:text-sm' : undefined}
          title={
            bill.paidBy
              ? `${bill.type}: ${utilitiesCalculations.payerSideLabel(bill.paidBy, utilityLabels)} fizette – koppints a módosításhoz`
              : `${bill.type}: ki fizette? Válassz a legördülőből`
          }
          disabled={isReader || pending}
          onChange={(val) => {
            if (val === 'Fizetendő') onOpenPayment(bill, null);
            else onOpenPayment(bill, val as Payer);
          }}
          options={[
            { value: 'Fizetendő', label: 'Függőben' },
            { value: 'household', label: householdPayerLabel },
            { value: 'partner', label: partnerPayerLabel },
          ]}
        />
        <button
          type="button"
          disabled={isReader || pending}
          onClick={() => onOpenPayment(bill)}
          title={
            hasSettlementDate(bill.paidDate)
              ? `${bill.type}: fizetési dátum módosítása`
              : `${bill.type}: fizetési dátum megadása`
          }
          aria-label={
            hasSettlementDate(bill.paidDate)
              ? `${bill.type}: fizetési dátum módosítása`
              : `${bill.type}: fizetési dátum megadása`
          }
          className={classNames(
            'inline-flex items-center gap-1 rounded-[8px] border border-[#D9E2EF] bg-white px-2 text-xs font-bold text-[#125E9F] transition-colors hover:bg-[#EEF4FB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 disabled:cursor-not-allowed disabled:opacity-60',
            touchTarget ? 'min-h-11' : 'min-h-7',
          )}
        >
          <CalendarDays size={12} strokeWidth={2.4} aria-hidden />
          {hasSettlementDate(bill.paidDate) ? shortUtilityDate(bill.paidDate as string) : 'Dátum'}
        </button>
      </span>
    );
  }

  const paid = hasSettlementDate(bill.paidDate);
  const toggle = (
    <StatusToggleButton
      status={paid ? 'success' : isOverdue ? 'danger' : 'warning'}
      title={
        paid
          ? `${bill.type}: kifizetve – koppints a dátum módosításához vagy visszaállításhoz`
          : isOverdue
            ? `${bill.type}: lejárt – koppints, ha kifizetted`
            : `${bill.type}: várakozik – koppints, ha kifizetted`
      }
      disabled={isReader}
      pending={pending}
      onClick={() => onOpenPayment(bill)}
    >
      {paid ? (
        <>
          <CheckCircle size={9} /> Kifizetve
        </>
      ) : isOverdue ? (
        <>
          <XCircle size={9} /> Lejárt
        </>
      ) : (
        <>
          <Clock size={9} /> Függőben
        </>
      )}
    </StatusToggleButton>
  );

  return touchTarget ? (
    <span className="inline-flex [&>button]:min-h-11 [&>button]:px-2.5">{toggle}</span>
  ) : (
    toggle
  );
}
