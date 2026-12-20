'use client';

import React from 'react';
import classNames from 'classnames';

import { formatHUF, today, hasSettlementDate } from '@/utils';
import { formatDisplayName } from '@/utils/person-name';
import {
  billPartnerSharePercent,
  utilitiesCalculations,
  type UtilitySplitLabels,
} from '@/calculations/utilities';
import { paymentTimingBadge } from '@/calculations/budget-insights';
import {
  billShares,
  canonicalParticipants,
  isGroupParticipant,
  participantForUser,
  participantName,
  participantsEqual,
  splitPercentsLabel,
  type SplitContext,
} from '@/calculations/utility-split';
import { utilitiesClient } from '@/lib/api-client';
import { useUtilitiesStore } from '@/stores/utilitiesStore';
import { StatusCodes } from '@/types/api';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/DatePicker';
import { Modal } from '@/components/ui/Modal';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import { BillRowActions } from './bill-row-actions';
import { StatusBadge, StatusPill, EmptyState } from '@/components/design';
import { ArrowRight, Bot, CalendarDays, Check, ChevronDown, Paperclip, Receipt, TriangleAlert } from 'lucide-react';
import { likelyDuplicatePartners } from '@/calculations/utility-duplicates';
import { DuplicateMergeModal } from './duplicate-merge-modal';
import type { UtilityDocumentSignal } from '@/calculations/utility-document-link';
import type { UserProfile, UtilityBill } from '@/types';
import { utilityVisual } from '../utility-visual';
import { compactUtilityPaidLabel, shortUtilityDate } from '../bill-payment-label';

interface BillsTableProps {
  sortedBills: UtilityBill[];
  filteredBills: UtilityBill[];
  selectedMonth: number;
  selectedYear: number;
  utilitySplitEnabled: boolean;
  utilityLabels: UtilitySplitLabels;
  /** Default participants and member names for the share chips. */
  splitCtx: SplitContext;
  /** All household members, for the "Ki fizette?" person picker. */
  members: UserProfile[];
  currentUserId: number | null;
  /** Configured default payer (utilities_settings), if any. */
  defaultPayerUserId: number | null;
  isReader: boolean;
  /** Property · contract label per bill id, shown on the row. */
  billGroupLabels?: Record<number, string>;
  /** Document/AI state per bill (attached document + chosen meter). */
  billAgentSignals?: Record<number, UtilityDocumentSignal>;
  canAttachDocument?: boolean;
  /** When set, attachment is offered only for these bill ids. */
  attachableBillIds?: Record<number, boolean>;
  /** Editors only (not reader/partial): offer duplicate merging. */
  canMergeDuplicates?: boolean;
  /** Meter display label per meter id, for the merge modal badges. */
  meterLabels?: Record<number, string>;
  onAttachDocument?: (bill: UtilityBill) => void;
  onOpenAgent?: (bill: UtilityBill) => void;
  onEditBill: (bill: UtilityBill) => void;
  onRefresh: () => void;
}

interface PaymentDraft {
  bill: UtilityBill;
  payerUserId: number | null;
  date: string;
  /** True when the "Másik nap" date picker is the active choice. */
  custom: boolean;
}

function yesterdayOf(todayStr: string): string {
  const [y, m, d] = todayStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - 1)).toISOString().slice(0, 10);
}

/** Row badge: Kész / Fizetendő / Lejárt / késéssel / korábban. */
function billBadge(bill: UtilityBill, unsettled: boolean, overdue: boolean) {
  if (unsettled) {
    return overdue ? (
      <StatusPill status="danger">Lejárt</StatusPill>
    ) : (
      <StatusPill status="info">Fizetendő</StatusPill>
    );
  }
  const timing = paymentTimingBadge(bill.dueDate, bill.paidDate);
  if (timing?.kind === 'late') return <StatusPill status="warning">{timing.label}</StatusPill>;
  if (timing?.kind === 'early') return <StatusPill status="success">{timing.label}</StatusPill>;
  return <StatusPill status="success">Kész</StatusPill>;
}

export function UtilitiesBillsTable({
  sortedBills,
  selectedMonth,
  selectedYear,
  utilitySplitEnabled,
  utilityLabels,
  splitCtx,
  members,
  currentUserId,
  defaultPayerUserId,
  isReader,
  billGroupLabels,
  billAgentSignals,
  canAttachDocument = false,
  attachableBillIds,
  canMergeDuplicates = false,
  meterLabels,
  onAttachDocument,
  onOpenAgent,
  onEditBill,
  onRefresh,
}: BillsTableProps) {
  const { requestDelete, ConfirmDeleteModal } = useConfirmDelete();
  const patchBill = useUtilitiesStore((s) => s.patchBill);
  const todayStr = today();
  const [pendingId, setPendingId] = React.useState<number | null>(null);
  const [paymentDraft, setPaymentDraft] = React.useState<PaymentDraft | null>(null);
  const [mergePair, setMergePair] = React.useState<[UtilityBill, UtilityBill] | null>(null);
  // Likely duplicates inside this month list; flagged only, merging is
  // the editor's explicit choice in the modal.
  const duplicatePartners = React.useMemo(
    () => (canMergeDuplicates ? likelyDuplicatePartners(sortedBills) : new Map<number, UtilityBill[]>()),
    [canMergeDuplicates, sortedBills],
  );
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

  const payerName = (bill: UtilityBill) =>
    utilitiesCalculations.resolvePayerName(bill, members, utilityLabels);

  // The participant a payer's payment counts for: their configured
  // participant (their group when they are in one), never a stale
  // person snapshot recorded on the bill.
  const creditedParticipantName = (bill: UtilityBill): string | null => {
    if (!utilitySplitEnabled || bill.paidByUserId == null) return null;
    const participant = participantForUser(
      splitCtx.defaultParticipants,
      bill.paidByUserId,
    );
    return participant ? participantName(participant, splitCtx.members) : null;
  };
  const payerMappingName = (userId: number): string | null => {
    if (!utilitySplitEnabled) return null;
    const participant = participantForUser(splitCtx.defaultParticipants, userId);
    if (!participant || !isGroupParticipant(participant)) return null;
    return participant.name;
  };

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
   * Opens the "Mikor fizetted be?" modal: date plus who paid, picked
   * from all household members by name. The payer defaults to the
   * recorded payer, else the configured default, else the current user.
   */
  const openPayment = (bill: UtilityBill) => {
    if (isReader) return;
    const date = hasSettlementDate(bill.paidDate) ? (bill.paidDate as string).slice(0, 10) : todayStr;
    setPaymentDraft({
      bill,
      payerUserId: utilitiesCalculations.defaultPayerUserId({
        bill,
        memberIds: members.map((m) => Number(m.id)),
        partnerId: utilityLabels.partnerId,
        configuredDefaultUserId: defaultPayerUserId,
        currentUserId,
      }),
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
    (members.length === 0 || paymentDraft.payerUserId !== null) &&
    !draftPending;
  const draftCanClear =
    paymentDraft !== null &&
    (paymentDraft.bill.paidBy !== null ||
      paymentDraft.bill.paidByUserId !== null ||
      hasSettlementDate(paymentDraft.bill.paidDate));

  const savePayment = async () => {
    if (!paymentDraft || !draftCanSave) return;
    const payload = utilitiesCalculations.buildPaymentPayload(
      paymentDraft.payerUserId,
      paymentDraft.date,
      utilityLabels.partnerId,
    );
    if (await updateBill(paymentDraft.bill, { ...payload })) setPaymentDraft(null);
  };

  const clearPayment = async () => {
    if (!paymentDraft || draftPending) return;
    if (await updateBill(paymentDraft.bill, { ...utilitiesCalculations.buildUnpayPayload() })) {
      setPaymentDraft(null);
    }
  };

  const overdueCount = sortedBills.filter((bill) => billOverdue(bill)).length;
  const billsTotal = sortedBills.reduce((sum, bill) => sum + bill.total, 0);
  const allOpen = sortedBills.length > 0 && sortedBills.every((bill) => openIds.has(bill.id));
  const DraftIcon = paymentDraft ? utilityVisual(paymentDraft.bill.type).icon : Receipt;

  return (
    <section
      aria-label={`Számlák · ${selectedYear}. ${String(selectedMonth).padStart(2, '0')}.`}
      className="rounded-[10px] border border-[#D9E2EF] bg-white p-[22px] max-sm:p-3.5"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="min-w-0 flex-1 text-[17px] font-bold leading-tight text-[#13233B]">
          Számlák
        </h2>
        {overdueCount > 0 ? (
          <StatusPill status="danger" dot>
            {overdueCount} lejárt
          </StatusPill>
        ) : sortedBills.length > 0 ? (
          <StatusPill status="primary" className="max-sm:hidden">
            {sortedBills.length} tétel
          </StatusPill>
        ) : null}
        <b className="shrink-0 whitespace-nowrap text-[15px] tabular-nums text-[#13233B] max-sm:hidden">
          {formatHUF(billsTotal)}
        </b>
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
              const unsettled = utilitiesCalculations.isBillUnsettled(bill, utilitySplitEnabled);
              const overdue = billOverdue(bill);
              const paidByName = payerName(bill);
              const partnerPct = billPartnerSharePercent(bill);
              const shares = utilitySplitEnabled ? billShares(bill, splitCtx) : [];
              const isOverrideSplit =
                bill.splitRule === 'shared' &&
                !!bill.splitParticipants?.length &&
                !participantsEqual(
                  canonicalParticipants(
                    bill.splitParticipants,
                    splitCtx.defaultParticipants,
                  ),
                  splitCtx.defaultParticipants,
                );
              const privateOwnerName =
                bill.splitRule !== 'shared'
                  ? (shares[0]?.name ??
                    (bill.privateOwnerUserId != null
                      ? splitCtx.members.find(
                          (m) => Number(m.id) === bill.privateOwnerUserId,
                        )?.name
                      : undefined))
                  : undefined;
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
                    <span className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[12px] bg-[#E3EEF9] text-[#125E9F]">
                      <Icon size={19} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[15px] font-bold leading-tight text-[#13233B] sm:text-base">
                        {bill.type}
                      </span>
                      {billGroupLabels?.[bill.id] ? (
                        <span className="mt-0.5 block break-words text-xs font-semibold leading-tight text-[#125E9F]">
                          {billGroupLabels[bill.id]}
                        </span>
                      ) : null}
                      <span className="mt-0.5 block break-words text-xs leading-tight text-[#5A6B84]">
                        {!unsettled && hasSettlementDate(bill.paidDate)
                          ? `Kifizetve: ${shortUtilityDate(bill.paidDate as string)}`
                          : !unsettled
                            ? 'Kifizetve'
                            : `Határidő: ${shortUtilityDate(bill.dueDate)}`}
                        {paidByName && !unsettled ? ` · ${paidByName} fizette` : ''}
                        {unsettled && hasSettlementDate(bill.paidDate)
                          ? ` · ${shortUtilityDate(bill.paidDate as string)} · fizető hiányzik`
                          : ''}
                      </span>
                      {billAgentSignals?.[bill.id] ? (
                        <span className={`mt-1 inline-flex max-w-full items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold leading-tight ${
                          billAgentSignals[bill.id].tone === 'warning'
                            ? 'bg-[#FCF0DC] text-[#9A5B06]'
                            : billAgentSignals[bill.id].tone === 'success'
                              ? 'bg-[#E4F4EA] text-[#137A4C]'
                              : 'bg-[#E3EEF9] text-[#125E9F]'
                        }`}>
                          {billAgentSignals[bill.id].kind === 'ai'
                            ? <Bot size={12} aria-hidden className="shrink-0" />
                            : <Paperclip size={12} aria-hidden className="shrink-0" />}
                          <span className="min-w-0 break-words">{billAgentSignals[bill.id].label}</span>
                        </span>
                      ) : null}
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <b className="whitespace-nowrap tabular-nums text-[#13233B]">
                        {formatHUF(bill.total)}
                      </b>
                      {billBadge(bill, unsettled, overdue)}
                    </span>
                    <ChevronDown
                      size={16}
                      aria-hidden
                      className={classNames('shrink-0 text-[#5A6B84] transition-transform', open && 'rotate-180')}
                    />
                  </button>
                  {open ? (
                    <div className="mb-3 rounded-[14px] border border-[#D9E2EF] bg-[#F7FBFF] p-3 text-[13.5px] leading-relaxed text-[#40596F]">
                      <p>
                        Határidő: <b className="text-[#13233B]">{shortUtilityDate(bill.dueDate)}</b>
                        {' · '}
                        {hasSettlementDate(bill.paidDate) ? (
                          <>
                            Kifizetve:{' '}
                            <b className="text-[#13233B]">
                              {shortUtilityDate(bill.paidDate as string)}
                            </b>
                          </>
                        ) : (
                          'Még nincs kifizetve'
                        )}
                      </p>
                      <p>
                        Ki fizette:{' '}
                        <b className="text-[#13233B]">{paidByName ?? 'még nincs rögzítve'}</b>
                        {paidByName &&
                        creditedParticipantName(bill) &&
                        creditedParticipantName(bill) !== paidByName ? (
                          <>
                            {' '}
                            <ArrowRight
                              size={13}
                              aria-hidden
                              className="inline shrink-0 text-[#125E9F]"
                            />{' '}
                            <b className="text-[#13233B]">{creditedParticipantName(bill)}</b>{' '}
                            résztvevőhöz számít
                          </>
                        ) : null}
                        {utilitySplitEnabled && bill.splitRule !== 'shared' ? (
                          <>
                            {' · Magánköltség'}
                            {privateOwnerName ? (
                              <>
                                {': '}
                                <b className="text-[#13233B]">{privateOwnerName}</b>
                                {' viseli egyedül'}
                              </>
                            ) : (
                              <>
                                {' · '}
                                {utilitiesCalculations.splitRuleLabel(
                                  bill.splitRule,
                                  utilityLabels.onHouseholdSide,
                                  partnerPct,
                                )}
                              </>
                            )}
                          </>
                        ) : null}
                      </p>
                      {utilitySplitEnabled && bill.splitRule === 'shared' && shares.length > 0 ? (
                        <div className="mt-2">
                          <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-[13px] font-bold text-[#13233B]">
                              Kinek mekkora rész jut ·{' '}
                              {splitPercentsLabel(shares)}
                            </span>
                            {isOverrideSplit ? (
                              <StatusPill status="warning">Eltérő arány</StatusPill>
                            ) : (
                              <StatusPill status="info">Alapmegosztás</StatusPill>
                            )}
                          </p>
                          <ul className="mt-1.5 flex min-w-0 flex-wrap gap-1.5">
                            {shares.map((share) => (
                              <li
                                key={share.key}
                                className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-[#D9E2EF] bg-white px-2.5 py-1 text-xs text-[#40596F]"
                              >
                                <span className="min-w-0 break-words font-bold leading-snug text-[#13233B]">
                                  {share.name}
                                  {share.isGroup
                                    ? ` (${share.memberUserIds
                                        .map(
                                          (id) =>
                                            splitCtx.members.find(
                                              (m) => Number(m.id) === id,
                                            )?.name ?? 'Családtag',
                                        )
                                        .join(' + ')})`
                                    : ''}
                                </span>
                                <span className="shrink-0 tabular-nums">{share.percent}%</span>
                                <span className="shrink-0 font-bold tabular-nums text-[#13233B]">
                                  {formatHUF(share.amount)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                      {billAgentSignals?.[bill.id] ? (
                        <div className="mt-2.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] border border-[#D9E2EF] bg-white p-3">
                          <p className="flex min-w-0 flex-1 items-start gap-2 text-[13px] leading-snug text-[#40596F]">
                            {billAgentSignals[bill.id].kind === 'ai'
                              ? <Bot size={16} aria-hidden className="mt-0.5 shrink-0 text-[#125E9F]" />
                              : <Paperclip size={16} aria-hidden className="mt-0.5 shrink-0 text-[#125E9F]" />}
                            <span className="min-w-0">
                              <b className="text-[#13233B]">{billAgentSignals[bill.id].label}</b>
                              {billAgentSignals[bill.id].detail ? ` · ${billAgentSignals[bill.id].detail}` : ''}
                            </span>
                          </p>
                          {onOpenAgent ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="min-h-11 shrink-0 font-bold"
                              onClick={() => onOpenAgent(bill)}
                            >
                              {billAgentSignals[bill.id].kind === 'ai' ? 'AI részletek' : 'Részletek'}
                            </Button>
                          ) : null}
                        </div>
                      ) : null}
                      {canMergeDuplicates && duplicatePartners.get(bill.id)?.[0] ? (
                        <div className="mt-2.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] border border-[#F0D9AE] bg-[#FCF6E9] p-3">
                          <p className="min-w-0 flex-1 text-[13px] leading-snug text-[#40596F]">
                            <span className="mb-1 inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#FCF0DC] px-2 py-0.5 text-[11px] font-bold leading-tight text-[#9A5B06]">
                              <TriangleAlert size={12} aria-hidden className="shrink-0" />
                              <span className="min-w-0 break-words">Lehetséges duplikáció</span>
                            </span>
                            <span className="block break-words">
                              Ebben a hónapban van még egy {duplicatePartners.get(bill.id)?.[0].type}{' '}
                              tétel ugyanekkora összeggel ({formatHUF(bill.total)}), határidő:{' '}
                              {shortUtilityDate(duplicatePartners.get(bill.id)?.[0].dueDate ?? bill.dueDate)}.
                              Ha ugyanaz a számla szerepel kétszer, egyesítheted a kettőt.
                            </span>
                          </p>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="min-h-11 shrink-0 font-bold"
                            onClick={() => {
                              const partner = duplicatePartners.get(bill.id)?.[0];
                              if (partner) setMergePair([bill, partner]);
                            }}
                            aria-label={`${bill.type}: lehetséges duplikáció egyesítése`}
                          >
                            Egyesítés…
                          </Button>
                        </div>
                      ) : null}
                      {!isReader || (canAttachDocument && (!attachableBillIds || attachableBillIds[bill.id])) ? (
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                          {!isReader ? (
                          <Button
                            type="button"
                            variant={unsettled ? 'default' : 'outline'}
                            className="min-h-11 min-w-[150px] flex-1"
                            disabled={pendingId === bill.id}
                            onClick={() => openPayment(bill)}
                            aria-label={
                              unsettled
                                ? `${bill.type}: kifizetés rögzítése`
                                : `${bill.type}: kifizetés módosítása`
                            }
                          >
                            {unsettled ? 'Kifizetve' : 'Kifizetés módosítása'}
                          </Button>
                          ) : null}
                          {canAttachDocument && onAttachDocument && (!attachableBillIds || attachableBillIds[bill.id]) ? (
                            <Button
                              type="button"
                              variant="outline"
                              className="min-h-11 min-w-0 flex-1 font-bold"
                              onClick={() => onAttachDocument(bill)}
                              aria-label={`${bill.type}: számla csatolása meglévő tételhez`}
                            >
                              <Paperclip size={15} aria-hidden className="shrink-0" />
                              <span className="min-w-0 break-words">{bill.documentExtractionId ? 'Másik számla csatolása' : 'Számla csatolása'}</span>
                            </Button>
                          ) : null}
                          {!isReader ? (
                          <BillRowActions
                            bill={bill}
                            onEdit={onEditBill}
                            onDeleted={onRefresh}
                            requestDelete={requestDelete}
                            variant="icon"
                          />
                          ) : null}
                        </div>
                      ) : null}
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
              Nyisd ki a tételt, és koppints a „Kifizetve” gombra: megadhatod, mikor fizetted be
              (ma, tegnap vagy másik nap), és ki fizette. Kifizetett tételnél a „Kifizetés
              módosítása” gombbal módosíthatod, vagy visszaállíthatod fizetetlenre. A tételek
              határidő szerinti sorrendben vannak.
            </p>
          </details>
        </>
      )}
      <ConfirmDeleteModal />
      {mergePair ? (
        <DuplicateMergeModal
          key={`${mergePair[0].id}-${mergePair[1].id}`}
          pair={mergePair}
          utilitySplitEnabled={utilitySplitEnabled}
          utilityLabels={utilityLabels}
          splitCtx={splitCtx}
          members={members}
          meterLabels={meterLabels}
          onClose={() => setMergePair(null)}
          onRefresh={onRefresh}
        />
      ) : null}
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
                      onClick={() => setPaymentDraft({ ...paymentDraft, date: q.date, custom: false })}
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
                  onChange={(val) => setPaymentDraft({ ...paymentDraft, date: val, custom: true })}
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

            {members.length > 0 ? (
              <fieldset className="min-w-0">
                <legend className="mb-1.5 text-[13px] font-semibold text-[#13233B]">
                  Ki fizette?
                </legend>
                <div className="flex flex-col gap-1.5" role="radiogroup" aria-label="Ki fizette?">
                  {members.map((member) => {
                    const memberId = Number(member.id);
                    const selected = paymentDraft.payerUserId === memberId;
                    const name =
                      formatDisplayName(member.first_name, member.last_name) || 'Családtag';
                    return (
                      <button
                        key={memberId}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={draftPending}
                        onClick={() => setPaymentDraft({ ...paymentDraft, payerUserId: memberId })}
                        className={classNames(
                          'flex min-h-11 w-full min-w-0 items-center gap-2 rounded-[10px] border px-3 py-2 text-left text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                          selected
                            ? 'border-[#1673C4] bg-[#E3EEF9] text-[#0B3D6E]'
                            : 'border-[#D9E2EF] bg-white text-[#40596F] hover:bg-[#F2F7FC]',
                        )}
                      >
                        <span
                          aria-hidden
                          className={classNames(
                            'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
                            selected
                              ? 'border-[#1673C4] bg-[#1673C4] text-white'
                              : 'border-[#B9CCDF] bg-white text-transparent',
                          )}
                        >
                          <Check size={12} strokeWidth={3} />
                        </span>
                        <span className="min-w-0 break-words">{name}</span>
                        {memberId === currentUserId ? (
                          <span className="shrink-0 text-xs font-normal text-[#5A6B84]">(te)</span>
                        ) : null}
                        {payerMappingName(memberId) ? (
                          <span className="ml-auto inline-flex min-w-0 shrink items-center gap-1 text-xs font-normal text-[#5A6B84]">
                            <ArrowRight size={12} aria-hidden className="shrink-0 text-[#125E9F]" />
                            <span className="min-w-0 break-words">
                              {payerMappingName(memberId)} fizetett
                            </span>
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
                {utilitySplitEnabled &&
                (splitCtx.defaultParticipants ?? []).some(isGroupParticipant) ? (
                  <p className="mt-1.5 text-[13px] leading-relaxed text-[#5A6B84]">
                    A fizető mindig egy konkrét ember. Ha csoport tagja fizet, a befizetés a
                    csoportjához számít az elszámolásban.
                  </p>
                ) : null}
              </fieldset>
            ) : null}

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
