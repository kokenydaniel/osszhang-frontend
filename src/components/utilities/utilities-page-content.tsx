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
import type { UtilityBill } from '@/types';
import type { UtilitiesIndex } from '@/types/utilities';
import { PageHeader, MetricStrip, HeroCard, StatusPill } from '@/components/design';
import { Button } from '@/components/ui/button';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { utilitiesClient } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import { formatDate, formatHUF, today } from '@/utils';
import { UtilitiesBillsTable } from './bills-table/bills-table';
import { UtilitiesSettlementPanel } from './settlement/settlement-panel';
import { UtilitiesAiPanel } from './ai-panel/ai-panel';
import { UtilitiesActionButtons } from './action-buttons';
import { Coins, Receipt, Scale } from 'lucide-react';

interface UtilitiesPageContentProps {
  data: UtilitiesIndex;
  onOpenNewBill: () => void;
  onEditBill: (bill: UtilityBill) => void;
  onRefresh: () => void;
}

export function UtilitiesPageContent({
  data,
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
    (user?.household?.utility_split_enabled ?? user?.household?.utility_split_enabled ?? false) &&
    canUseFeature(user, 'utility_split');

  const utilityLabels = useMemo(() => utilitiesCalculations.resolveSplitLabels(user), [user]);

  const filteredBills = useMemo(
    () => utilitiesCalculations.filterBillsByMonth(data.bills, selectedMonth, selectedYear),
    [data.bills, selectedMonth, selectedYear],
  );

  const sortedBills = useMemo(
    () => utilitiesCalculations.sortBillsByDueDate(filteredBills),
    [filteredBills],
  );

  const monthSettlement = useMemo(
    () => utilitiesCalculations.findMonthSettlement(data.settlements, selectedYear, selectedMonth),
    [data.settlements, selectedYear, selectedMonth],
  );

  const balance = useMemo(
    () => utilitiesCalculations.computeNetBalance(filteredBills, user?.id, utilityLabels.partnerId, utilitySplitEnabled),
    [filteredBills, user?.id, utilityLabels.partnerId, utilitySplitEnabled],
  );

  const monthSummary = useMemo(
    () => utilitiesCalculations.summarizeMonth(filteredBills, utilitySplitEnabled, today()),
    [filteredBills, utilitySplitEnabled],
  );

  const handleSettle = useCallback(async () => {
    if (!isAdmin || balance.netBalance === 0 || monthSettlement) return;
    setSettling(true);
    try {
      const res = await utilitiesClient.settleMonth(selectedMonth, selectedYear);
      if (!res || res[0] !== StatusCodes.Http200) throw new Error('API Error');
      const settlement = (res[1] as { settlement: { direction: string; amount: number } }).settlement;
      const msg =
        settlement.direction === 'partner_pays_household'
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
    balance.netBalance,
    isAdmin,
    monthSettlement,
    activeWalletId,
    onRefresh,
    selectedMonth,
    selectedYear,
  ]);

  const metrics = useMemo(() => {
    const items = utilitiesCalculations.buildMetricStrip({
      utilitySplitEnabled,
      monthSettlement,
      counterpartyLabel: utilityLabels.counterpartyLabel,
      rawNetBalance: balance.netBalance,
      partnerOwesUsTotal: balance.partnerOwesUs,
      weOwePartnerTotal: balance.weOwePartner,
      wePaidGrandTotal: balance.wePaidGrandTotal,
      partnerPaidGrandTotal: balance.partnerPaidGrandTotal,
      filteredBills,
      paidCount: filteredBills.filter((b) => !!b.paidDate).length,
      totalCount: filteredBills.length,
    });

    // Csak megjelenítés: forintos tételeknél érme ikon, a Készültségnél
    // egyértelmű, hogy darabszám-arányról van szó (nem összegarányról).
    const decorated = items.map((item) => {
      if (item.label === 'Készültség') {
        return {
          ...item,
          info: 'A hónap rezsitételei közül hány darab van már kifizetve (pl. 3/5 = 60%). Nem az összegek aránya: egy kis összegű tétel ugyanannyit számít, mint egy nagy.',
          hint: `${filteredBills.filter((b) => !!b.paidDate).length}/${filteredBills.length} tétel kifizetve · darabszám alapján`,
        };
      }
      if (item.value !== 'Rendezve' && item.value !== 'Kvitt' && !String(item.value).endsWith('%')) {
        return { ...item, icon: Coins };
      }
      return item;
    });

    if (!utilitySplitEnabled || monthSettlement || !isAdmin || balance.netBalance === 0) {
      return decorated;
    }

    return decorated.map((item, index) =>
      index === 0
        ? {
            ...item,
            action: (
              <Button
                size="sm"
                loading={settling}
                onClick={() => void handleSettle()}
                className="shrink-0 max-lg:min-h-11 max-lg:w-full"
                aria-label="A havi rezsi tartozás elszámolásának rögzítése"
              >
                Elszámolás
              </Button>
            ),
          }
        : item,
    );
  }, [
    balance.netBalance,
    balance.partnerOwesUs,
    balance.partnerPaidGrandTotal,
    balance.weOwePartner,
    balance.wePaidGrandTotal,
    filteredBills,
    handleSettle,
    isAdmin,
    monthSettlement,
    settling,
    utilityLabels.counterpartyLabel,
    utilitySplitEnabled,
  ]);

  const monthLabel = `${selectedYear}. ${String(selectedMonth).padStart(2, '0')}.`;
  const paidShare = monthSummary.total > 0 ? (monthSummary.paidTotal / monthSummary.total) * 100 : 0;

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 max-lg:px-0.5">
      <PageHeader
        breadcrumbs={[{ label: 'Közüzem' }, { label: 'Rezsi' }]}
        title="Rezsi menedzsment"
        description="Automatikus elszámolás, megosztás és kiegyenlítés."
        actions={
          canEdit ? (
            <UtilitiesActionButtons
              bills={data.bills}
              selectedMonth={selectedMonth}
              selectedYear={selectedYear}
              onOpenNewBill={onOpenNewBill}
              onRefresh={onRefresh}
            />
          ) : undefined
        }
      />

      <HeroCard
        label={`Rezsi · ${monthLabel} havi összes`}
        value={formatHUF(monthSummary.total)}
        icon={Receipt}
        className={`max-sm:p-3.5 max-sm:[&>p:nth-of-type(2)]:text-[28px] max-sm:[&>p:nth-of-type(3)]:hidden max-sm:[&_dl]:mt-2.5 max-sm:[&_dl]:grid-cols-2 max-sm:[&_dl]:gap-x-3 max-sm:[&_dl]:pt-2.5 max-sm:[&_dl_dd]:text-base max-sm:[&_dl_dd:nth-of-type(2)]:text-[11px] max-sm:[&_dl_dd:nth-of-type(2)]:leading-tight [&_dd]:whitespace-nowrap ${monthSummary.overdueTotal > 0 ? 'max-sm:[&_dl>div:nth-child(1)]:hidden' : 'max-sm:[&_dl>div:nth-child(3)]:hidden'}`}
        hint="A hónapra rögzített számlák összege, határidő szerint — kifizetett és fizetendő együtt."
        stats={[
          {
            label: 'Kifizetve',
            value: formatHUF(monthSummary.paidTotal),
            hint: `${monthSummary.paidCount}/${monthSummary.totalCount} tétel`,
          },
          {
            label: 'Fizetendő',
            value: formatHUF(monthSummary.unpaidTotal),
            hint: monthSummary.nextUnpaid
              ? `Következő: ${monthSummary.nextUnpaid.type} · ${formatDate(monthSummary.nextUnpaid.dueDate)}`
              : 'Minden tétel rendezve',
          },
          {
            label: 'Lejárt',
            value: formatHUF(monthSummary.overdueTotal),
            hint:
              monthSummary.overdueCount > 0
                ? `${monthSummary.overdueCount} tétel határidőn túl`
                : 'Nincs lejárt tétel',
          },
        ]}
      >
        <div className="max-sm:hidden">
        <div className="mb-1.5 mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/30" aria-hidden>
          <i
            className="block h-full rounded-full bg-white"
            style={{ width: `${Math.min(100, paidShare)}%` }}
          />
        </div>
        <div className="flex flex-wrap justify-between gap-2.5 text-[13px]">
          <span>Kifizetve eddig: {formatHUF(monthSummary.paidTotal)}</span>
          <span>Havi összes: {formatHUF(monthSummary.total)}</span>
        </div>
        </div>
      </HeroCard>

      {/* Mobilon egymás alatt, 16px paddinggal; lg-től 4 oszlop. */}
      <div className={utilitySplitEnabled ? 'max-sm:[&_article:nth-child(4)]:hidden max-sm:[&_article:nth-child(1)]:col-span-2' : 'max-sm:hidden'}>
        <MetricStrip
          items={metrics}
          columns={4}
          variant="separated"
          gridClassName="grid-cols-2 lg:grid-cols-4"
        />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <UtilitiesBillsTable
            sortedBills={sortedBills}
            filteredBills={filteredBills}
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
            utilitySplitEnabled={utilitySplitEnabled}
            utilityLabels={utilityLabels}
            isReader={isReader}
            onEditBill={onEditBill}
            onRefresh={onRefresh}
          />
        </div>
        <aside className="flex min-w-0 flex-col gap-4 max-sm:gap-3">
          <UtilitiesSettlementPanel
            monthSettlement={monthSettlement}
            utilitySplitEnabled={utilitySplitEnabled}
            isAdmin={isAdmin}
            utilityLabels={utilityLabels}
            selectedMonth={selectedMonth}
            selectedYear={selectedYear}
          />
          <details className="rounded-[10px] border border-[#E6E3F2] bg-white p-[22px] max-sm:p-4">
            <summary className="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex min-w-0 flex-1 items-center gap-2 break-words text-[17px] font-bold leading-tight text-[#211D33]">
                <Scale size={18} aria-hidden className="shrink-0 text-[#5748D6]" />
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
              <b className="shrink-0 whitespace-nowrap tabular-nums text-[#211D33] max-sm:hidden">
                {formatHUF(monthSummary.total)}
              </b>
            </summary>
            <dl className="mt-3 flex flex-col divide-y divide-[#E6E3F2]">
              {[
                { label: 'Havi összes', value: formatHUF(monthSummary.total), emphasis: false },
                { label: 'Kifizetve', value: formatHUF(monthSummary.paidTotal), emphasis: false },
                { label: 'Fizetendő', value: formatHUF(monthSummary.unpaidTotal), emphasis: false },
                {
                  label: 'Lejárt (a fizetendő része)',
                  value: formatHUF(monthSummary.overdueTotal),
                  emphasis: monthSummary.overdueTotal > 0,
                },
              ].map((row) => (
                <div key={row.label} className="flex items-baseline justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
                  <dt className="min-w-0 text-[13px] leading-snug text-[#6E6A82]">{row.label}</dt>
                  <dd className={row.emphasis ? 'shrink-0 whitespace-nowrap text-sm font-bold tabular-nums text-[#211D33]' : 'shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-[#211D33]'}>
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-[13px] leading-relaxed text-[#6E6A82]">
              {utilitySplitEnabled ? (
                <>
                  Miért térnek el az összegek? A „Te fizettél” és a „{utilityLabels.counterpartyLabel}{' '}
                  fizetett” a ténylegesen kifizetett teljes összegeket mutatja. A tartozás viszont csak a
                  megosztás szerinti rész: közös költségnél a számla fele, magánköltségnél a teljes összeg
                  (ha a másik fizette ki). A legelső összeg a két irány nettója, ezért kisebb lehet a
                  részösszegeknél. A Készültség darabszám alapján számol, nem összegarányban.
                </>
              ) : (
                <>
                  A Készültség darabszám alapján számol (hány tétel van kifizetve az összesből), nem
                  összegarányban — ezért térhet el a „Kifizetve” összeg arányától.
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
