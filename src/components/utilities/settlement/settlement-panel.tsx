'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';

import { formatHUF, formatDate } from '@/utils';
import { HELP } from '@/config/help';
import { StatusPill } from '@/components/design';
import { Button } from '@/components/ui/button';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { utilitiesClient } from '@/lib/api-client';
import { syncAfterUtilitiesSettlementMutation } from '@/helpers/utilities-settlement-sync';
import { StatusCodes } from '@/types/api';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import type { UtilityBill, UtilitySettlement } from '@/types';
import type { UtilitySplitLabels } from '@/calculations/utilities';
import {
  canonicalRecordedTransfers,
  computeMultiSettlement,
  participantName,
  type SplitContext,
} from '@/calculations/utility-split';
import { hungarianDative } from '@/calculations/sharing';
import { AlertTriangle, ArrowLeftRight, ArrowRight, ChevronDown, UserCheck } from 'lucide-react';

interface SettlementPanelProps {
  monthSettlement: UtilitySettlement | undefined;
  utilitySplitEnabled: boolean;
  isAdmin: boolean;
  utilityLabels: UtilitySplitLabels;
  /** Default participants, legacy partner and member names. */
  splitCtx: SplitContext;
  /** The selected month's bills. */
  bills: UtilityBill[];
  /** Property · contract label per bill id for subtotals. */
  billGroupLabels?: Record<number, string>;
  viewerId: number | null;
  /** Partial participants see only their own balance and transfers. */
  isPartial: boolean;
  selectedMonth: number;
  selectedYear: number;
  onSettle: () => void;
  settling: boolean;
}

const signedHUF = (amount: number) =>
  amount > 0 ? `+${formatHUF(amount)}` : amount < 0 ? `−${formatHUF(-amount)}` : formatHUF(0);

/**
 * Settlement card for the month, multi-participant: every
 * participant's share, what they paid, and their balance with the
 * formula; the fewest transfers that settle it; and an expandable
 * bill-by-bill breakdown behind every subtotal, so each component
 * can be traced to exact bill names. Unpaid bills' shares are shown
 * separately — they are not a debt yet. A partial participant sees
 * only their own row and transfers.
 */
export function UtilitiesSettlementPanel({
  monthSettlement,
  utilitySplitEnabled,
  isAdmin,
  utilityLabels,
  splitCtx,
  bills,
  billGroupLabels,
  viewerId,
  isPartial,
  selectedMonth,
  selectedYear,
  onSettle,
  settling,
}: SettlementPanelProps) {
  const [unsettling, setUnsettling] = useState(false);
  const { addNotification } = useNotificationStore();
  const { requestDelete, ConfirmDeleteModal } = useConfirmDelete();

  const settlement = useMemo(
    () => computeMultiSettlement(bills, splitCtx),
    [bills, splitCtx],
  );

  if (!utilitySplitEnabled) return null;

  const hasParticipants =
    (splitCtx.defaultParticipants?.length ?? 0) > 0 || utilityLabels.splitPartnerUser != null;
  if (!hasParticipants) {
    return (
      <div
        role="alert"
        className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-[10px] border border-[#F0D9AE] bg-[#FDF0DC] px-4 py-3 text-[13px] text-[#9A5F04]"
      >
        <AlertTriangle size={15} aria-hidden className="shrink-0" />
        <span className="min-w-0 flex-1">
          A rezsi megosztás be van kapcsolva, de nincsenek résztvevők kiválasztva.
        </span>
        <Link
          href="/settings?tab=modules"
          className="inline-flex min-h-11 shrink-0 items-center font-bold text-[#125E9F] hover:underline"
        >
          Résztvevők választása
        </Link>
      </div>
    );
  }

  const ownOnly = isPartial && viewerId != null;
  // A partial participant is always standalone, so their own row is
  // the person balance naming them; group rows stay hidden.
  const balances = ownOnly
    ? settlement.participantBalances.filter((b) => b.userId === viewerId)
    : settlement.participantBalances;
  const computedTransfers = ownOnly
    ? settlement.transfers.filter(
        (t) => t.fromUserId === viewerId || t.toUserId === viewerId,
      )
    : settlement.transfers;
  // A settled month shows the transfers recorded at settlement time
  // when the backend stored them; otherwise the computed ones. The
  // recorded names are renamed to today's configured participants,
  // so a legacy household-side transfer names the group.
  const recordedTransfers = canonicalRecordedTransfers(
    monthSettlement?.transfers,
    splitCtx,
  );
  const transfers = monthSettlement && recordedTransfers.length > 0
    ? ownOnly
      ? recordedTransfers.filter(
          (t) =>
            t.fromUserId === viewerId ||
            t.toUserId === viewerId ||
            t.fromMemberUserIds.includes(viewerId) ||
            t.toMemberUserIds.includes(viewerId),
        )
      : recordedTransfers
    : computedTransfers;
  const unpaidShares = ownOnly
    ? settlement.unpaidShares.filter((share) => share.userId === viewerId)
    : settlement.unpaidShares;
  const unpaidTotal = settlement.unpaidBreakdown.reduce((s, b) => s + b.total, 0);

  const defaultLabel = (splitCtx.defaultParticipants ?? [])
    .map((p) => `${participantName(p, splitCtx.members)} ${p.percent}%`)
    .join(' · ');
  const memberName = (userId: number) =>
    splitCtx.members.find((m) => Number(m.id) === userId)?.name || 'Családtag';

  const handleUnsettle = () => {
    if (!isAdmin || !monthSettlement) return;
    requestDelete({
      title: 'Elszámolás visszavonása',
      message: 'A havi rezsi elszámolás törlődik. Biztosan folytatod?',
      onConfirm: async () => {
        setUnsettling(true);
        try {
          const res = await utilitiesClient.unsettleMonth(selectedMonth, selectedYear);
          if (!res || res[0] !== StatusCodes.Http200) throw new Error('API Error');
          syncAfterUtilitiesSettlementMutation(res[1], {
            selectedYear,
            selectedMonth,
          });
          addNotification('Elszámolás visszavonva.', 'success');
        } catch {
          addNotification('A visszavonás nem sikerült.', 'error');
        } finally {
          setUnsettling(false);
        }
      },
    });
  };

  return (
    <section
      aria-label="Rezsi elszámolás"
      className="rounded-[10px] border border-[#D9E2EF] bg-white p-[22px] max-sm:p-3.5"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
        <ArrowLeftRight size={17} aria-hidden className="shrink-0 text-[#125E9F]" />
        <h2 className="min-w-0 flex-1 text-[17px] font-bold leading-tight text-[#13233B]">
          Elszámolás a kifizetett számlákból
        </h2>
        {monthSettlement ? (
          <StatusPill status="success" dot>
            Rendezve
          </StatusPill>
        ) : null}
      </div>
      {defaultLabel ? (
        <p className="mt-1 text-[13px] text-[#5A6B84]">Alapmegosztás: {defaultLabel}</p>
      ) : null}

      {balances.length === 0 ? (
        <p className="mt-3 text-sm leading-relaxed text-[#40596F]">
          Ebben a hónapban még nincs kifizetett közös számla, így nincs mit elszámolni.
        </p>
      ) : (
        <>
          <div className="mt-3 overflow-hidden rounded-[10px] border border-[#D9E2EF]">
            <div
              aria-hidden
              className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 bg-[#F7F9FC] px-3 py-2 text-xs font-bold text-[#5A6B84] sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]"
            >
              <span>Résztvevő</span>
              <span className="hidden text-right sm:block">Rá eső rész</span>
              <span className="hidden text-right sm:block">Kifizetett</span>
              <span className="text-right">Egyenleg</span>
            </div>
            <ul className="divide-y divide-[#D9E2EF]">
              {balances.map((balance) => {
                const shareLines = settlement.breakdown.flatMap((entry) =>
                  entry.shares
                    .filter((share) => share.key === balance.key)
                    .map((share) => ({ entry, share })),
                );
                // Credited to this participant — the actual payer can
                // be a group member or a household member outside the
                // participant list, whose payment counts for the
                // participant / household side.
                const paidLines = settlement.breakdown.filter((entry) =>
                  entry.creditedToKeys.includes(balance.key),
                );
                return (
                  <li key={balance.key}>
                    <details className="group">
                      <summary className="grid min-h-11 cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-3 py-2.5 hover:bg-[#EEF4FB] sm:grid-cols-[minmax(0,1fr)_auto_auto_auto]">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <ChevronDown
                            size={14}
                            aria-hidden
                            className="shrink-0 text-[#5A6B84] transition-transform group-open:rotate-180"
                          />
                          <span className="min-w-0">
                            <span className="block break-words text-sm font-bold leading-snug text-[#13233B]">
                              {balance.name}
                              {balance.isGroup ? (
                                <span className="ml-1.5 text-xs font-semibold text-[#5A6B84]">
                                  csoport ·{' '}
                                  {balance.memberUserIds.map(memberName).join(' + ')}
                                </span>
                              ) : null}
                            </span>
                            <span className="block text-xs tabular-nums text-[#5A6B84] sm:hidden">
                              Kifizetett {formatHUF(balance.paidTotal)} − rá eső{' '}
                              {formatHUF(balance.shareTotal)}
                            </span>
                          </span>
                        </span>
                        <span className="hidden whitespace-nowrap text-right text-sm tabular-nums text-[#40596F] sm:block">
                          {formatHUF(balance.shareTotal)}
                        </span>
                        <span className="hidden whitespace-nowrap text-right text-sm tabular-nums text-[#40596F] sm:block">
                          {formatHUF(balance.paidTotal)}
                        </span>
                        <span
                          className={
                            balance.balance < 0
                              ? 'whitespace-nowrap text-right text-sm font-bold tabular-nums text-[#B42318]'
                              : balance.balance > 0
                                ? 'whitespace-nowrap text-right text-sm font-bold tabular-nums text-[#137A4C]'
                                : 'whitespace-nowrap text-right text-sm font-bold tabular-nums text-[#13233B]'
                          }
                        >
                          {signedHUF(balance.balance)}
                        </span>
                      </summary>
                      <div className="border-t border-[#D9E2EF] bg-[#F7FBFF] px-3 py-2.5 text-[13px] leading-relaxed text-[#40596F]">
                        <p>
                          Egyenleg = kifizetett {formatHUF(balance.paidTotal)} − rá eső rész{' '}
                          {formatHUF(balance.shareTotal)} ={' '}
                          <b className="text-[#13233B]">{signedHUF(balance.balance)}</b>.{' '}
                          {balance.balance < 0
                            ? 'A mínusz azt jelenti: még tartozik.'
                            : balance.balance > 0
                              ? 'A plusz azt jelenti: neki tartoznak.'
                              : 'Kvitt, nincs tartozása.'}
                        </p>
                        {shareLines.length > 0 ? (
                          <>
                            <p className="mt-2 font-bold text-[#13233B]">
                              Rá eső rész, számlánként:
                            </p>
                            <ul className="mt-1 flex flex-col gap-1">
                              {shareLines.map(({ entry, share }) => (
                                <li
                                  key={entry.billId}
                                  className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3"
                                >
                                  <span className="min-w-0">
                                    {entry.name} · {formatHUF(entry.total)} ·{' '}
                                    {entry.paidByName
                                      ? `${entry.paidByName} fizette`
                                      : 'fizető nélkül'}{' '}
                                    · része {share.percent}%
                                  </span>
                                  <b className="shrink-0 whitespace-nowrap tabular-nums text-[#13233B]">
                                    {formatHUF(share.amount)}
                                  </b>
                                </li>
                              ))}
                            </ul>
                          </>
                        ) : null}
                        {paidLines.length > 0 ? (
                          <>
                            <p className="mt-2 font-bold text-[#13233B]">
                              Amit ő fizetett ki:
                            </p>
                            <ul className="mt-1 flex flex-col gap-1">
                              {paidLines.map((entry) => (
                                <li
                                  key={entry.billId}
                                  className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3"
                                >
                                  <span className="min-w-0">
                                    {entry.name}
                                    {entry.paidByName &&
                                    entry.paidByName !== balance.name
                                      ? ` · ${entry.paidByName} fizette → ${balance.name}`
                                      : ''}
                                  </span>
                                  <b className="shrink-0 whitespace-nowrap tabular-nums text-[#13233B]">
                                    {formatHUF(entry.total)}
                                  </b>
                                </li>
                              ))}
                            </ul>
                          </>
                        ) : null}
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          </div>
          <p className="mt-2 text-[13px] leading-relaxed text-[#5A6B84]">
            Egyenleg = kifizetett − rá eső rész. Egy sorra koppintva számlánként látszik,
            miből jön ki mindkét összeg. Csak a kifizetett számlák számítanak bele.
          </p>
        </>
      )}

      {transfers.length > 0 ? (
        <div className="mt-3">
          <p className="text-sm font-bold text-[#13233B]">
            {monthSettlement ? 'Így rendeztétek' : 'Így a legegyszerűbb rendezni'}
          </p>
          <ul className="mt-1.5 flex flex-col gap-1.5">
            {transfers.map((transfer, index) => (
              <li
                key={`${transfer.fromName}-${transfer.toName}-${index}`}
                className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-[10px] border border-[#D9E2EF] bg-[#F7F9FC] px-3 py-2.5 text-sm text-[#13233B]"
              >
                <span className="min-w-0 font-bold">{transfer.fromName}</span>
                <span className="text-[#5A6B84]">ad</span>
                <span className="min-w-0 font-bold">{hungarianDative(transfer.toName)}</span>
                <ArrowRight size={14} aria-hidden className="shrink-0 text-[#125E9F]" />
                <b className="ml-auto shrink-0 whitespace-nowrap tabular-nums">
                  {formatHUF(transfer.amount)}
                </b>
              </li>
            ))}
          </ul>
          {!monthSettlement ? (
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#5A6B84]">
              Nem kell minden számlát külön visszafizetni: azonos résztvevők között a
              rendszer nettósítja a kifizetett tételeket, ingatlanonként és szerződésenként
              részösszeggel. Magánköltség nem keveredik a közös részbe.
            </p>
          ) : null}
        </div>
      ) : balances.length > 0 && !monthSettlement ? (
        <p className="mt-3 text-sm font-bold text-[#137A4C]">
          Nincs rendezendő különbség, mindenki kvitt.
        </p>
      ) : null}

      {settlement.breakdown.length > 0 ? (
        <details className="group mt-3 rounded-[10px] border border-[#D9E2EF] bg-[#F7F9FC]">
          <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2.5 text-sm font-bold text-[#13233B]">
            <ChevronDown
              size={14}
              aria-hidden
              className="shrink-0 text-[#5A6B84] transition-transform group-open:rotate-180"
            />
            <span className="min-w-0 flex-1">Pontos bontás számlánként</span>
          </summary>
          <div className="border-t border-[#D9E2EF] px-3 py-2.5 text-[13px] leading-relaxed text-[#40596F]">
            {(() => {
              const byGroup = new Map<string, typeof settlement.breakdown>();
              for (const entry of settlement.breakdown) {
                const label = billGroupLabels?.[entry.billId] ?? 'Egyéb tételek';
                byGroup.set(label, [...(byGroup.get(label) ?? []), entry]);
              }
              return [...byGroup.entries()].map(([label, entries]) => (
                <div key={label} className="mb-3 last:mb-0">
                  <p className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 border-b border-[#D9E2EF] pb-1">
                    <b className="min-w-0 break-words text-[#0B3D6E]">{label}</b>
                    <b className="shrink-0 whitespace-nowrap tabular-nums text-[#13233B]">
                      részösszeg {formatHUF(entries.reduce((sum, e) => sum + e.total, 0))}
                    </b>
                  </p>
            <ul className="mt-2 flex flex-col gap-2">
              {entries.map((entry) => (
                <li key={entry.billId} className="min-w-0">
                  <span className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3">
                    <span className="min-w-0">
                      <b className="text-[#13233B]">{entry.name}</b>
                      {entry.paidByName ? (
                        <>
                          {' · '}
                          {entry.paidByName} fizette
                          {entry.creditedToNames.length > 0 &&
                          !entry.creditedToNames.includes(entry.paidByName)
                            ? ` → ${entry.creditedToNames.join(' + ')}`
                            : ''}
                        </>
                      ) : null}
                      {entry.splitRule !== 'shared' ? ' · magánköltség' : ''}
                    </span>
                    <b className="shrink-0 whitespace-nowrap tabular-nums text-[#13233B]">
                      {formatHUF(entry.total)}
                    </b>
                  </span>
                  <span className="mt-1 flex min-w-0 flex-wrap gap-1.5">
                    {entry.shares
                      .filter((share) => !ownOnly || share.userId === viewerId)
                      .map((share) => (
                        <span
                          key={share.key}
                          className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-[#D9E2EF] bg-white px-2.5 py-1 text-xs text-[#40596F]"
                        >
                          <span className="min-w-0 break-words font-bold leading-snug text-[#13233B]">
                            {share.name}
                            {share.isGroup
                              ? ` (${share.memberUserIds.map(memberName).join(' + ')})`
                              : ''}
                          </span>
                          <span className="shrink-0 tabular-nums">{share.percent}%</span>
                          <span className="shrink-0 font-bold tabular-nums text-[#13233B]">
                            {formatHUF(share.amount)}
                          </span>
                        </span>
                      ))}
                  </span>
                </li>
              ))}
            </ul>
                </div>
              ));
            })()}
          </div>
        </details>
      ) : null}

      {!monthSettlement && unpaidShares.length > 0 ? (
        <details className="group mt-3 rounded-[10px] border border-[#D9E2EF] bg-[#F7F9FC]">
          <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2.5 text-sm font-bold text-[#13233B]">
            <ChevronDown
              size={14}
              aria-hidden
              className="shrink-0 text-[#5A6B84] transition-transform group-open:rotate-180"
            />
            <span className="min-w-0 flex-1">
              Még fizetendő számlák: {formatHUF(unpaidTotal)}
            </span>
            <span className="shrink-0 text-[13px] font-medium text-[#5A6B84]">
              még nem tartozás
            </span>
          </summary>
          <div className="border-t border-[#D9E2EF] px-3 py-2.5 text-[13px] leading-relaxed text-[#40596F]">
            <ul className="flex flex-col gap-1">
              {unpaidShares.map((share) => (
                <li
                  key={share.key}
                  className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3"
                >
                  <span className="min-w-0">{share.name} része lesz</span>
                  <b className="shrink-0 whitespace-nowrap tabular-nums text-[#13233B]">
                    {formatHUF(share.amount)}
                  </b>
                </li>
              ))}
            </ul>
            <ul className="mt-2 flex flex-col gap-1 border-t border-[#D9E2EF] pt-2">
              {settlement.unpaidBreakdown.map((entry) => (
                <li
                  key={entry.billId}
                  className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3"
                >
                  <span className="min-w-0">
                    {entry.name} ·{' '}
                    {entry.shares
                      .filter((share) => !ownOnly || share.userId === viewerId)
                      .map((share) => `${share.name} ${share.percent}% (${formatHUF(share.amount)})`)
                      .join(' · ')}
                  </span>
                  <b className="shrink-0 whitespace-nowrap tabular-nums text-[#13233B]">
                    {formatHUF(entry.total)}
                  </b>
                </li>
              ))}
            </ul>
            <p className="mt-2">
              Ezek akkor kerülnek az elszámolásba, amikor valaki kifizeti őket.
            </p>
          </div>
        </details>
      ) : null}

      {monthSettlement ? (
        <div className="mt-3 border-t border-[#D9E2EF] pt-3 text-[13px] leading-relaxed text-[#5A6B84]">
          <p className="flex min-w-0 items-center gap-1.5">
            <UserCheck size={14} aria-hidden className="shrink-0 text-[#137A4C]" />
            <span className="min-w-0">
              {recordedTransfers.length > 0
                ? `Rezsi elszámolás rendezve: ${recordedTransfers
                    .map(
                      (t) =>
                        `${t.fromName} → ${t.toName}: ${formatHUF(t.amount)}`,
                    )
                    .join('; ')}.`
                : monthSettlement.summary}
            </span>
          </p>
          <p className="mt-1">
            Dátum: {formatDate(monthSettlement.settledAt)} · Költségvetésben:{' '}
            {monthSettlement.direction === 'partner_pays_household' ? 'bevétel' : 'kiadás'} ·{' '}
            {formatHUF(monthSettlement.amount)}
          </p>
          <p className="mt-1">{HELP.utilities.settlementRecord}</p>
          {isAdmin ? (
            <Button
              variant="ghost"
              size="sm"
              loading={unsettling}
              onClick={handleUnsettle}
              className="mt-2 min-h-11 w-full px-3 text-destructive hover:bg-destructive/10 hover:text-destructive sm:w-auto"
              aria-label="A havi rezsi elszámolás visszavonása"
            >
              Visszavonás
            </Button>
          ) : null}
        </div>
      ) : isAdmin && transfers.length > 0 ? (
        <Button
          size="sm"
          loading={settling}
          onClick={onSettle}
          className="mt-3 min-h-11 w-full sm:w-auto"
          aria-label="A havi rezsi tartozás elszámolásának rögzítése"
        >
          Elszámolás rögzítése
        </Button>
      ) : null}

      <ConfirmDeleteModal />
    </section>
  );
}
