'use client';

import React, { useCallback, useMemo, useState } from 'react';

import { useAuthStore } from '@/stores/useAuthStore';
import { useWalletStore } from '@/stores/useWalletStore';
import { usePeriodStore } from '@/stores/usePeriodStore';
import { syncAfterUtilitiesSettlementMutation } from '@/helpers/utilities-settlement-sync';
import { canUseFeature } from '@/helpers/check-access';
import {
  isHouseholdReader,
  canEditHousehold,
  isPartialHouseholdUser,
} from '@/utils/household-role';
import { utilitiesCalculations } from '@/calculations/utilities';
import { canonicalRecordedTransfers, participantName } from '@/calculations/utility-split';
import { resolveUtilitiesSettings } from '@/settings/utilities';
import type { UtilityBill } from '@/types';
import type { UtilitiesIndex } from '@/types/utilities';
import type { UtilityDocumentSignal } from '@/calculations/utility-document-link';
import { StatusPill } from '@/components/design';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { utilitiesClient } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import { formatHUF, today } from '@/utils';
import { UtilitiesBillsTable } from './bills-table/bills-table';
import { UtilitiesSettlementPanel } from './settlement/settlement-panel';
import { UtilitiesAiPanel } from './ai-panel/ai-panel';
import { UtilitiesActionButtons } from './action-buttons';
import { AlertTriangle, Scale } from 'lucide-react';

const MONTH_NAMES = [
  'január',
  'február',
  'március',
  'április',
  'május',
  'június',
  'július',
  'augusztus',
  'szeptember',
  'október',
  'november',
  'december',
];

interface UtilitiesPageContentProps {
  data: UtilitiesIndex;
  /** Inside the unified Rezsi és közművek page: no duplicate page title. */
  embedded?: boolean;
  /** When set, summary/table show only this property+contract; settlement stays whole-month. */
  scopeBillIds?: number[];
  scopeLabel?: string;
  billGroupLabels?: Record<number, string>;
  billAgentSignals?: Record<number, UtilityDocumentSignal>;
  attachableBillIds?: Record<number, boolean>;
  canAttachDocument?: boolean;
  /** Meter display label per meter id, for duplicate-merge badges. */
  meterLabels?: Record<number, string>;
  onAttachDocument?: (bill: UtilityBill) => void;
  onOpenAgent?: (bill: UtilityBill) => void;
  onOpenNewBill: () => void;
  onEditBill: (bill: UtilityBill) => void;
  onRefresh: () => void;
}

export function UtilitiesPageContent({
  data,
  embedded = false,
  scopeBillIds,
  scopeLabel,
  billGroupLabels,
  billAgentSignals,
  canAttachDocument,
  attachableBillIds,
  meterLabels,
  onAttachDocument,
  onOpenAgent,
  onOpenNewBill,
  onEditBill,
  onRefresh,
}: UtilitiesPageContentProps) {
  const { user } = useAuthStore();
  const activeWalletId = useWalletStore((s) => s.activeWalletId);
  const { selectedMonth, selectedYear } = usePeriodStore();
  const { addNotification } = useNotificationStore();
  const [settling, setSettling] = useState(false);

  // Reader and partial participant both only view the utilities page.
  const isReader = isHouseholdReader(user) || isPartialHouseholdUser(user);
  const canEdit = canEditHousehold(user);
  const isAdmin = user?.role === 'admin';
  const utilitySplitEnabled =
    (user?.household?.utility_split_enabled ?? false) && canUseFeature(user, 'utility_split');
  const utilitiesSettings = useMemo(
    () => resolveUtilitiesSettings(user?.household),
    [user?.household],
  );

  const utilityLabels = useMemo(() => utilitiesCalculations.resolveSplitLabels(user), [user]);

  const monthBills = useMemo(
    () => utilitiesCalculations.filterBillsByMonth(data.bills, selectedMonth, selectedYear),
    [data.bills, selectedMonth, selectedYear],
  );
  const filteredBills = useMemo(
    () => scopeBillIds ? monthBills.filter((bill) => scopeBillIds.includes(bill.id)) : monthBills,
    [monthBills, scopeBillIds],
  );

  const sortedBills = useMemo(
    () => utilitiesCalculations.sortBillsByDueDate(filteredBills),
    [filteredBills],
  );

  const monthSettlement = useMemo(
    () => utilitiesCalculations.findMonthSettlement(data.settlements, selectedYear, selectedMonth),
    [data.settlements, selectedYear, selectedMonth],
  );

  const splitCtx = useMemo(
    () => utilitiesCalculations.splitContextFor(user),
    [user],
  );
  const isPartial = isPartialHouseholdUser(user);

  const monthSummary = useMemo(
    () => utilitiesCalculations.summarizeMonth(filteredBills, utilitySplitEnabled, today()),
    [filteredBills, utilitySplitEnabled],
  );

  const handleSettle = useCallback(async () => {
    if (!isAdmin || monthSettlement) return;
    setSettling(true);
    try {
      const res = await utilitiesClient.settleMonth(selectedMonth, selectedYear);
      if (!res || res[0] !== StatusCodes.Http200) throw new Error('API Error');
      const settlement = (
        res[1] as {
          settlement: {
            direction: string;
            amount: number;
            transfers?: Array<{
              from_user_id: number | null;
              from_name: string;
              from_participant_id?: string | null;
              to_user_id: number | null;
              to_name: string;
              to_participant_id?: string | null;
              amount: number;
            }>;
          };
        }
      ).settlement;
      const msg =
        settlement.transfers && settlement.transfers.length > 0
          ? `Elszámolás rögzítve — ${canonicalRecordedTransfers(settlement.transfers, splitCtx)
              .map((t) => `${t.fromName} ad ${t.toName} részére ${formatHUF(t.amount)}`)
              .join(', ')}`
          : settlement.direction === 'partner_pays_household'
            ? `Elszámolás rögzítve — bevétel és egyenleg +${formatHUF(settlement.amount)}`
            : `Elszámolás rögzítve — kiadás és egyenleg −${formatHUF(settlement.amount)}`;
      addNotification(msg, 'success');
      syncAfterUtilitiesSettlementMutation(res[1], { selectedYear, selectedMonth });
      if (!res[1].bills || !res[1].settlements) {
        onRefresh();
      }
    } catch {
      addNotification('Az elszámolás nem sikerült.', 'error');
    } finally {
      setSettling(false);
    }
  }, [
    addNotification,
    isAdmin,
    monthSettlement,
    activeWalletId,
    splitCtx,
    onRefresh,
    selectedMonth,
    selectedYear,
  ]);

  const monthLabel = `${selectedYear}. ${MONTH_NAMES[selectedMonth - 1] ?? ''}`;
  const paidShare =
    monthSummary.total > 0 ? Math.round((monthSummary.paidTotal / monthSummary.total) * 100) : 0;

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 max-lg:px-0.5">
      <header className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          {embedded ? (
            <h2 className="text-[20px] font-bold leading-tight text-[#0B3D6E]">Rezsi tételek</h2>
          ) : (
            <h1 className="text-[26px] font-bold leading-tight text-[#0B3D6E]">Rezsi és közművek</h1>
          )}
          <p className="text-sm text-[#5A7188]">{monthLabel}{scopeLabel ? ` · ${scopeLabel}` : ' · összes ingatlan és szerződés'}</p>
        </div>
        {canEdit ? (
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            <UtilitiesActionButtons
              bills={data.bills}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              onOpenNewBill={onOpenNewBill}
              onRefresh={onRefresh}
            />
          </div>
        ) : null}
      </header>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <section
          aria-label={`Rezsi összesítő · ${monthLabel}${scopeLabel ? ` · ${scopeLabel}` : ' · összes ingatlan és szerződés'}`}
          className="min-w-0 rounded-[10px] border border-[#D9E2EF] bg-white p-[22px] max-sm:p-3.5 lg:col-span-2"
        >
          <div className="grid grid-cols-3 gap-2 sm:gap-4">
            {[
              { label: 'Összesen', value: monthSummary.total },
              { label: 'Kifizetve', value: monthSummary.paidTotal },
              { label: 'Még fizetendő', value: monthSummary.unpaidTotal },
            ].map((kpi) => (
              <div key={kpi.label} className="min-w-0">
                <p className="truncate text-xs text-[#5A7188]">{kpi.label}</p>
                <p className="whitespace-nowrap text-[15px] font-bold tabular-nums text-[#0B3D6E] min-[420px]:text-[17px] sm:text-xl">
                  {formatHUF(kpi.value)}
                </p>
              </div>
            ))}
          </div>
          <div
            className="mb-2 mt-3.5 h-2 overflow-hidden rounded-full bg-[#E2EBF4]"
            role="progressbar"
            aria-valuenow={paidShare}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${paidShare}% kifizetve`}
          >
            <i
              className="block h-full rounded-full bg-[#1D9D63]"
              style={{ width: `${Math.min(100, paidShare)}%` }}
            />
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-[#40596F]">
            <span>
              <b className="text-[#137A4C]">{paidShare}% kifizetve</b> · {monthSummary.paidCount}{' '}
              számla kész, {monthSummary.unpaidCount} még hátravan
            </span>
            {monthSummary.overdueCount > 0 ? (
              <StatusPill status="danger">
                <AlertTriangle size={11} aria-hidden /> {monthSummary.overdueCount} lejárt ·{' '}
                {formatHUF(monthSummary.overdueTotal)}
              </StatusPill>
            ) : null}
          </div>
        </section>

        {utilitySplitEnabled ? (
        <div className="min-w-0 lg:col-start-2 lg:row-start-2">
          <p className="mb-2 text-xs leading-relaxed text-[#5A6B84]">
            Az elszámolás a hónap összes kifizetett tételéből számol, ingatlanonként és
            szerződésenként részösszeggel, pontos tételbontással. A végső átutalás csak
            azonos résztvevők között nettósít; magánköltség külön marad.
          </p>
          <UtilitiesSettlementPanel
            monthSettlement={monthSettlement}
            utilitySplitEnabled={utilitySplitEnabled}
            isAdmin={isAdmin}
            utilityLabels={utilityLabels}
            splitCtx={splitCtx}
            bills={utilitiesCalculations.sortBillsByDueDate(monthBills)}
            billGroupLabels={billGroupLabels}
            viewerId={user?.id != null ? Number(user.id) : null}
            isPartial={isPartial}
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
            onSettle={() => void handleSettle()}
            settling={settling}
          />
        </div>
        ) : null}

        <div className="min-w-0 lg:col-start-1 lg:row-span-2 lg:row-start-2">
          <UtilitiesBillsTable
            sortedBills={sortedBills}
            filteredBills={filteredBills}
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
            utilitySplitEnabled={utilitySplitEnabled}
            utilityLabels={utilityLabels}
            splitCtx={splitCtx}
            members={user?.household?.users ?? []}
            currentUserId={user?.id != null ? Number(user.id) : null}
            defaultPayerUserId={utilitiesSettings.default_payer_user_id}
            isReader={isReader}
            billGroupLabels={billGroupLabels}
            billAgentSignals={billAgentSignals}
            canAttachDocument={canAttachDocument}
            attachableBillIds={attachableBillIds}
            canMergeDuplicates={canEdit}
            meterLabels={meterLabels}
            onAttachDocument={onAttachDocument}
            onOpenAgent={onOpenAgent}
            onEditBill={onEditBill}
            onRefresh={onRefresh}
          />
        </div>

        <aside className={`flex min-w-0 flex-col gap-4 max-sm:gap-3 lg:col-start-2 ${
            utilitySplitEnabled ? 'lg:row-start-3' : 'lg:row-start-2'
          }`}>
          <details className="rounded-[10px] border border-[#D9E2EF] bg-white p-[22px] max-sm:p-4">
            <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex min-w-0 flex-1 items-center gap-2 text-[17px] font-bold leading-tight text-[#13233B]">
                <Scale size={18} aria-hidden className="shrink-0 text-[#125E9F]" />
                Hogyan számol a rezsi?
              </span>
              {monthSummary.overdueCount > 0 ? (
                <StatusPill status="danger" dot>
                  {monthSummary.overdueCount} lejárt
                </StatusPill>
              ) : monthSummary.totalCount > 0 && monthSummary.unpaidCount === 0 ? (
                <StatusPill status="success" dot>
                  Minden rendezve
                </StatusPill>
              ) : null}
            </summary>
            <dl className="mt-3 flex flex-col divide-y divide-[#D9E2EF]">
              {[
                { label: 'Havi összes', value: formatHUF(monthSummary.total), emphasis: false },
                { label: 'Kifizetve', value: formatHUF(monthSummary.paidTotal), emphasis: false },
                {
                  label: 'Még fizetendő',
                  value: formatHUF(monthSummary.unpaidTotal),
                  emphasis: false,
                },
                {
                  label: 'Lejárt (a fizetendő része)',
                  value: formatHUF(monthSummary.overdueTotal),
                  emphasis: monthSummary.overdueTotal > 0,
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0"
                >
                  <dt className="min-w-0 text-[13px] leading-snug text-[#5A6B84]">{row.label}</dt>
                  <dd
                    className={
                      row.emphasis
                        ? 'shrink-0 whitespace-nowrap text-sm font-bold tabular-nums text-[#13233B]'
                        : 'shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-[#13233B]'
                    }
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-[13px] leading-relaxed text-[#5A6B84]">
              {utilitySplitEnabled && (splitCtx.defaultParticipants?.length ?? 0) > 0 ? (
                <>
                  A közös számlákat a résztvevők a saját százalékuk arányában viselik
                  {splitCtx.defaultParticipants
                    ? ` (alapmegosztás: ${splitCtx.defaultParticipants
                        .map(
                          (p) =>
                            `${participantName(p, splitCtx.members)} ${p.percent}%`,
                        )
                        .join(' · ')})`
                    : ''}
                  , számlánként eltérő arány is megadható. Aki kifizette a számlát, annak a
                  többiek része tartozás: az elszámolás kártyán minden résztvevőnél lenyitható,
                  számlánként miből jön ki a rá eső rész és a kifizetett összeg, a rendezendő
                  átutalások pedig összevonva látszanak. Magánköltségnél a teljes összeg azt
                  terheli, akié a költség. A még fizetendő számlák része csak kifizetés után
                  kerül az elszámolásba.
                </>
              ) : (
                <>
                  A százalék a kifizetett összeg aránya a havi összeshez képest. A lejárt összeg a
                  még fizetendő része, nem külön pénz.
                </>
              )}
            </p>
          </details>
          <UtilitiesAiPanel selectedMonth={selectedMonth} selectedYear={selectedYear} />
        </aside>
      </div>
    </div>
  );
}
