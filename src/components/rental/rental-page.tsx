'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Plus, Building2, ChartPie, Hammer, Wallet, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  PageHeader,
  HeroCard,
  MetricStrip,
  ModulePageSkeleton,
  ProgressBar,
  SectionPanel,
} from '@/components/design';
import { HELP } from '@/config/help';
import { useRentalStore } from '@/stores/rentalStore';
import { useExchangeRatesStore } from '@/stores/useExchangeRatesStore';
import { useEnsureExchangeRates } from '@/hooks/useEnsureExchangeRates';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePeriodStore } from '@/stores/usePeriodStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import { rentalClient } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import { rentalCalculations } from '@/calculations/rental';
import { exportRentalYear } from '@/helpers/rental-export';
import { resolveRentalSettings } from '@/settings/rental';
import { isHouseholdReader, canEditHousehold } from '@/utils/household-role';
import { LoadableStatus } from '@/utils/loadable-status';
import type { RentalExpense, RentalIncomeEntry, RentalProperty } from '@/types/rental';
import { RentalContractBanner } from './rental-contract-banner';
import { RentalOverdueBanner } from './rental-overdue-banner';
import { RentalPropertiesTable } from './rental-properties-table';
import { RentalIncomeTable } from './rental-income-table';
import { RentalExpensesTable } from './rental-expenses-table';
import { RentalPropertyModal } from './rental-property-modal';
import { RentalIncomeModal } from './rental-income-modal';
import { RentalExpenseModal } from './rental-expense-modal';
import { DisclosureRows, DisclosureSection } from './rental-disclosure';

export function RentalPage() {
  const user = useAuthStore((s) => s.user);
  const { selectedYear, selectedMonth } = usePeriodStore();
  const { addNotification } = useNotificationStore();
  const { requestDelete, ConfirmDeleteModal } = useConfirmDelete();

  useEnsureExchangeRates();
  const exchangeRates = useExchangeRatesStore((s) => s.rates);
  const properties = useRentalStore((s) => s.properties);
  const incomeEntries = useRentalStore((s) => s.incomeEntries);
  const expenses = useRentalStore((s) => s.expenses);
  const upcomingContractEnds = useRentalStore((s) => s.upcomingContractEnds);
  const overdueRents = useRentalStore((s) => s.overdueRents);
  const status = useRentalStore((s) => s.status);

  const [propertyModal, setPropertyModal] = useState<RentalProperty | 'create' | null>(null);
  const [incomeModal, setIncomeModal] = useState<RentalIncomeEntry | 'create' | null>(null);
  const [expenseModal, setExpenseModal] = useState<RentalExpense | 'create' | null>(null);

  const settings = useMemo(() => resolveRentalSettings(user?.household), [user?.household]);
  const isReader = isHouseholdReader(user);
  const canEdit = canEditHousehold(user);
  const periodLabel = rentalCalculations.periodLabel(selectedMonth, selectedYear);

  const monthEntries = useMemo(
    () => rentalCalculations.entriesForMonth(incomeEntries, selectedYear, selectedMonth),
    [incomeEntries, selectedMonth, selectedYear],
  );

  const yearExpenses = useMemo(
    () => rentalCalculations.expensesForYear(expenses, selectedYear),
    [expenses, selectedYear],
  );

  const summary = useMemo(
    () =>
      rentalCalculations.buildSummary({
        properties,
        incomeEntries,
        expenses,
        year: selectedYear,
        month: selectedMonth,
        exchangeRates,
      }),
    [properties, incomeEntries, expenses, selectedYear, selectedMonth, exchangeRates],
  );

  const metrics = useMemo(
    () => rentalCalculations.buildMetricStrip(summary, settings.default_currency),
    [summary, settings.default_currency],
  );

  const yieldInsights = useMemo(
    () =>
      rentalCalculations.buildYieldInsights({
        summary,
        properties,
        incomeEntries,
        expenses,
        year: selectedYear,
        exchangeRates,
      }),
    [summary, properties, incomeEntries, expenses, selectedYear, exchangeRates],
  );

  const refresh = useCallback(() => {
    void useRentalStore.getState().fetch(selectedYear, selectedMonth, true);
  }, [selectedMonth, selectedYear]);

  useEffect(() => {
    void useRentalStore.getState().fetch(selectedYear, selectedMonth);
  }, [selectedYear, selectedMonth]);

  const handleDeleteProperty = useCallback(
    async (p: RentalProperty) => {
      const res = await rentalClient.deleteProperty(p.id);
      if (!res || res[0] !== StatusCodes.Http200) {
        addNotification('A törlés nem sikerült.', 'error');
        return;
      }
      useRentalStore.getState().removeProperty(p.id);
      refresh();
      addNotification('Ingatlan törölve.', 'success');
    },
    [addNotification, refresh],
  );

  const handleDeleteIncome = useCallback(
    async (e: RentalIncomeEntry) => {
      const ok = await rentalClient.deleteIncome(e.id);
      if (!ok) {
        addNotification('A törlés nem sikerült.', 'error');
        return;
      }
      useRentalStore.getState().removeIncome(e.id);
      refresh();
      addNotification('Bevétel törölve.', 'success');
    },
    [addNotification, refresh],
  );

  const handleDeleteExpense = useCallback(
    async (e: RentalExpense) => {
      const ok = await rentalClient.deleteExpense(e.id);
      if (!ok) {
        addNotification('A törlés nem sikerült.', 'error');
        return;
      }
      useRentalStore.getState().removeExpense(e.id);
      refresh();
      addNotification('Költség törölve.', 'success');
    },
    [addNotification, refresh],
  );

  const handleExport = () => {
    exportRentalYear(properties, incomeEntries, selectedYear);
    addNotification(`${selectedYear}. évi export letöltve (CSV).`, 'success');
  };

  const isInitialLoad = status === LoadableStatus.Loading && properties.length === 0;
  if (isInitialLoad) {
    return <ModulePageSkeleton />;
  }

  const modalProperty = propertyModal && propertyModal !== 'create' ? propertyModal : null;
  const modalIncome = incomeModal && incomeModal !== 'create' ? incomeModal : null;
  const modalExpense = expenseModal && expenseModal !== 'create' ? expenseModal : null;
  const fmt = (amount: number) => rentalCalculations.formatMoney(amount, 'HUF');

  return (
    <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-4 max-sm:gap-3">
      <PageHeader
        breadcrumbs={[{ label: 'Család' }, { label: 'Bérbeadás' }]}
        title="Bérbeadás"
        description="Bérbe adott ingatlanok: bérleti díj, esedékesség, befizetés, szerződés és tulajdonosi költségek."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleExport}>
              <Download size={14} />
              Export ({selectedYear})
            </Button>
            {canEdit ? (
              <>
                <Button type="button" variant="outline" size="sm" onClick={() => setPropertyModal('create')}>
                  <Building2 size={14} />
                  Új ingatlan
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setExpenseModal('create')}>
                  <Wrench size={14} />
                  Költség
                </Button>
                <Button type="button" size="sm" onClick={() => setIncomeModal('create')}>
                  <Plus size={14} />
                  Bevétel ({periodLabel})
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      <RentalOverdueBanner items={overdueRents} graceDays={settings.overdue_grace_days} />

      <RentalContractBanner
        items={upcomingContractEnds}
        reminderDays={settings.contract_reminder_days_before}
      />

      <div className="grid gap-4 max-sm:gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <HeroCard
          className="max-sm:p-3.5 max-sm:[&>p:nth-of-type(2)]:text-[28px] max-sm:[&>p:nth-of-type(3)]:hidden max-sm:[&_dl]:mt-2.5 max-sm:[&_dl]:grid-cols-2 max-sm:[&_dl]:gap-x-3 max-sm:[&_dl]:pt-2.5 max-sm:[&_dl_dd]:text-base max-sm:[&_dl_dd:nth-of-type(2)]:text-[11px] max-sm:[&_dl_dd:nth-of-type(2)]:leading-tight max-sm:[&_dl>div:nth-child(n+3)]:hidden [&_dl_dd:first-of-type]:whitespace-nowrap"
          label={`Várható havi bevétel · ${periodLabel}`}
          icon={Building2}
          value={fmt(summary.expectedGross)}
          hint={`Bérleti díj ${fmt(summary.expectedRent)} + áthárított közös költség ${fmt(summary.expectedCommonCost)} · ${yieldInsights.activeCount} aktív ingatlan, forintra váltva${
            summary.missingFxCurrencies.length > 0
              ? ` · árfolyam nélkül kihagyva: ${summary.missingFxCurrencies.join(', ')}`
              : ''
          }`}
          stats={[
            {
              label: 'Hátralék',
              value: fmt(summary.outstanding),
              hint: summary.outstanding > 0 ? `${summary.unpaidCount} ingatlan várakozik` : 'nincs hiány',
            },
            { label: 'Befolyt', value: fmt(summary.received), hint: `${summary.paidCount} befizetés` },
            {
              label: 'Nettó költség után',
              value: fmt(summary.expectedNet),
              hint: `tulajdonosi költség: ${fmt(summary.ownerExpenses)}`,
            },
          ]}
        >
          <div className="mb-1.5 mt-3 h-2.5 overflow-hidden rounded-full bg-white/30 max-sm:mt-2 max-sm:h-1.5">
            <i className="block h-full rounded-full bg-white" style={{ width: `${yieldInsights.collectionRate}%` }} />
          </div>
          <div className="flex flex-wrap justify-between gap-2.5 text-[13px] max-sm:hidden">
            <span>Begyűjtve: {fmt(summary.received)}</span>
            <span>
              {Math.round(yieldInsights.collectionRate)}% · várható {fmt(summary.expectedGross)}
            </span>
          </div>
        </HeroCard>

        <DisclosureSection
          id="yield-collection"
          title="Hozam és begyűjtés"
          description="Ingatlanérték nincs rögzítve, ezért értékre vetített hozam nem számolható — a nettó arány és az évesített nettó mutatja a képet."
          icon={ChartPie}
          statusLabel={`${yieldInsights.activeCount} aktív`}
          statusTone={summary.outstanding > 0 ? 'warning' : 'success'}
          summary={`${Math.round(yieldInsights.collectionRate)}%`}
        >
          <div className="flex min-w-0 flex-col gap-4">
            <ProgressBar value={yieldInsights.collectionRate} max={100} size="md" tone="primary" />
            <DisclosureRows
              rows={[
                {
                  label: 'Begyűjtési arány (tárgyhó)',
                  value: `${Math.round(yieldInsights.collectionRate)}%`,
                  hint: `${fmt(summary.received)} / ${fmt(summary.expectedGross)}`,
                  emphasis: true,
                },
                {
                  label: 'Nettó arány költség után',
                  value: `${Math.round(yieldInsights.netMargin)}%`,
                  hint: `${fmt(summary.expectedNet)} / ${fmt(summary.expectedGross)}`,
                },
                {
                  label: 'Évesített nettó (havi × 12)',
                  value: fmt(yieldInsights.annualisedNet),
                  hint: 'becslés a tárgyhavi nettóból',
                },
                {
                  label: `${selectedYear}. évi nettó eddig`,
                  value: fmt(yieldInsights.yearNet),
                  hint: `befolyt ${fmt(yieldInsights.yearReceived)} − költség ${fmt(yieldInsights.yearExpenses)}`,
                },
                {
                  label: 'Aktív ingatlanok',
                  value: `${yieldInsights.activeCount} / ${yieldInsights.propertyCount}`,
                },
              ]}
            />
          </div>
        </DisclosureSection>
      </div>

      <div className="max-sm:hidden"><MetricStrip items={metrics} columns={4} variant="separated" gridClassName="grid-cols-2 md:grid-cols-4" /></div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <SectionPanel title="Ingatlanok" icon={Building2} tone="primary" className="max-sm:p-3">
            <RentalPropertiesTable
              properties={properties}
              monthEntries={monthEntries}
              isReader={isReader}
              onEdit={(p) => setPropertyModal(p)}
              requestDelete={requestDelete}
              onDelete={handleDeleteProperty}
            />
          </SectionPanel>

          <SectionPanel
            title={`Havi bevételek · ${periodLabel}`}
            description={HELP.settings.rentalIncome}
            icon={Wallet}
            tone="success"
            className="max-sm:p-3 max-sm:[&_header_p]:hidden"
          >
            <RentalIncomeTable
              entries={monthEntries}
              properties={properties}
              isReader={isReader}
              onEdit={(e) => setIncomeModal(e)}
              requestDelete={requestDelete}
              onDelete={handleDeleteIncome}
            />
          </SectionPanel>
        </div>

        <SectionPanel
          title={`Tulajdonosi költségek · ${selectedYear}`}
          description={HELP.settings.rentalExpense}
          icon={Hammer}
          tone="warning"
          className="max-sm:p-3 max-sm:[&_header_p]:hidden"
        >
          <RentalExpensesTable
            expenses={yearExpenses}
            properties={properties}
            isReader={isReader}
            onEdit={(e) => setExpenseModal(e)}
            requestDelete={requestDelete}
            onDelete={handleDeleteExpense}
          />
        </SectionPanel>
      </div>

      <RentalPropertyModal
        open={propertyModal !== null}
        property={modalProperty}
        onClose={() => setPropertyModal(null)}
        onSaved={() => {
          refresh();
          addNotification(
            propertyModal === 'create' ? 'Ingatlan létrehozva.' : 'Ingatlan frissítve.',
            'success',
          );
        }}
      />

      <RentalIncomeModal
        open={incomeModal !== null}
        entry={modalIncome}
        properties={properties}
        selectedYear={selectedYear}
        selectedMonth={selectedMonth}
        onClose={() => setIncomeModal(null)}
        onSaved={() => {
          refresh();
          addNotification(
            incomeModal === 'create' ? 'Bevétel rögzítve.' : 'Bevétel frissítve.',
            'success',
          );
        }}
      />

      <RentalExpenseModal
        open={expenseModal !== null}
        expense={modalExpense}
        properties={properties}
        onClose={() => setExpenseModal(null)}
        onSaved={() => {
          refresh();
          addNotification(
            expenseModal === 'create' ? 'Költség rögzítve.' : 'Költség frissítve.',
            'success',
          );
        }}
      />

      <ConfirmDeleteModal />
    </div>
  );
}
