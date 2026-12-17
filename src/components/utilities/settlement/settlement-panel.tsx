'use client';

import React, { useState } from 'react';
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
import type { UtilitySettlement } from '@/types';
import {
  splitRatioLabel,
  type UtilityBalanceResult,
  type UtilitySplitLabels,
} from '@/calculations/utilities';
import { AlertTriangle, ArrowLeftRight, UserCheck } from 'lucide-react';

interface SettlementPanelProps {
  monthSettlement: UtilitySettlement | undefined;
  utilitySplitEnabled: boolean;
  isAdmin: boolean;
  utilityLabels: UtilitySplitLabels;
  selectedMonth: number;
  selectedYear: number;
  /** Month balance with the formula parts, in household-vs-partner terms. */
  balance: UtilityBalanceResult;
  /** The month's shared-bill ratio, or mixed per-bill ratios. */
  ratio: { partnerSharePercent: number; mixed: boolean };
  onSettle: () => void;
  settling: boolean;
}

/**
 * Settlement card for the month: who owes whom, derived line by line
 * from the real numbers. Only shown with the split on and a partner
 * chosen; without a partner it is a one-line warning instead.
 */
export function UtilitiesSettlementPanel({
  monthSettlement,
  utilitySplitEnabled,
  isAdmin,
  utilityLabels,
  selectedMonth,
  selectedYear,
  balance,
  ratio,
  onSettle,
  settling,
}: SettlementPanelProps) {
  const [unsettling, setUnsettling] = useState(false);
  const { addNotification } = useNotificationStore();
  const { requestDelete, ConfirmDeleteModal } = useConfirmDelete();

  if (!utilitySplitEnabled) return null;

  if (!utilityLabels.splitPartnerUser) {
    return (
      <div
        role="alert"
        className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-[10px] border border-[#F0D9AE] bg-[#FDF0DC] px-4 py-3 text-[13px] text-[#9A5F04]"
      >
        <AlertTriangle size={15} aria-hidden className="shrink-0" />
        <span className="min-w-0 flex-1">
          A rezsi megosztás be van kapcsolva, de nincs elszámolási partner kiválasztva.
        </span>
        <Link
          href="/settings?tab=modules"
          className="inline-flex min-h-11 shrink-0 items-center font-bold text-[#125E9F] hover:underline"
        >
          Partner választása
        </Link>
      </div>
    );
  }

  const partnerName = utilityLabels.partnerSideLabel;
  const householdName = utilityLabels.householdSideLabel;
  const absoluteNet =
    balance.sharedPartnerShare - balance.sharedHouseholdShare + balance.privateNet;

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
      aria-label={`Elszámolás ${partnerName}`}
      className="rounded-[10px] border border-[#D9E2EF] bg-white p-[22px] max-sm:p-3.5"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
        <ArrowLeftRight size={17} aria-hidden className="shrink-0 text-[#125E9F]" />
        <h2 className="min-w-0 flex-1 text-[17px] font-bold leading-tight text-[#13233B]">
          Elszámolás {partnerName} ·{' '}
          {ratio.mixed
            ? 'számlánként eltérő arány'
            : splitRatioLabel(ratio.partnerSharePercent)}
        </h2>
        {monthSettlement ? (
          <StatusPill status="success" dot>
            Rendezve
          </StatusPill>
        ) : null}
      </div>

      <div className="mt-3 text-sm leading-relaxed text-[#40596F]">
        <p className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3">
          <span className="min-w-0">
            {partnerName} része a közös számlákból, amiket {householdName} fizetett
          </span>
          <b className="shrink-0 whitespace-nowrap tabular-nums text-[#13233B]">
            {formatHUF(balance.sharedPartnerShare)}
          </b>
        </p>
        <p className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3">
          <span className="min-w-0">
            − {householdName} része a közös számlákból, amiket {partnerName} fizetett
          </span>
          <b className="shrink-0 whitespace-nowrap tabular-nums text-[#13233B]">
            {formatHUF(balance.sharedHouseholdShare)}
          </b>
        </p>
        {balance.privateNet !== 0 ? (
          <p className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3">
            <span className="min-w-0">
              {balance.privateNet > 0 ? '+' : '−'} Magánköltségek egyenlege
            </span>
            <b className="shrink-0 whitespace-nowrap tabular-nums text-[#13233B]">
              {formatHUF(Math.abs(balance.privateNet))}
            </b>
          </p>
        ) : null}
        <p className="mt-2 flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 border-t border-[#D9E2EF] pt-2.5 font-bold text-[#0B3D6E]">
          <span className="min-w-0">
            {monthSettlement
              ? 'Ez a hónap rendezve van'
              : absoluteNet > 0
                ? `Most rendezendő: ${partnerName} fizet ${householdName} részére`
                : absoluteNet < 0
                  ? `Most rendezendő: ${householdName} fizet ${partnerName} részére`
                  : 'Nincs rendezendő különbség'}
          </span>
          <span className="shrink-0 whitespace-nowrap tabular-nums">
            {monthSettlement
              ? formatHUF(monthSettlement.amount)
              : absoluteNet === 0
                ? 'Kvitt'
                : formatHUF(Math.abs(absoluteNet))}
          </span>
        </p>
        {!monthSettlement && balance.futurePartnerShare > 0 ? (
          <p className="mt-1.5 text-[13px] text-[#5A6B84]">
            + {formatHUF(balance.futurePartnerShare)} {partnerName} része a még fizetendő közös
            számlákból — ez akkor kerül az elszámolásba, amikor ki vannak fizetve.
          </p>
        ) : null}
      </div>

      {monthSettlement ? (
        <div className="mt-3 border-t border-[#D9E2EF] pt-3 text-[13px] leading-relaxed text-[#5A6B84]">
          <p className="flex min-w-0 items-center gap-1.5">
            <UserCheck size={14} aria-hidden className="shrink-0 text-[#137A4C]" />
            <span className="min-w-0">{monthSettlement.summary}</span>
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
      ) : isAdmin && absoluteNet !== 0 ? (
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
