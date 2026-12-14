'use client';

import { useMemo } from 'react';
import { useAuthStore } from '@/stores/useAuthStore';
import { useBudgetStore } from '@/stores/budgetStore';
import { useUtilitiesStore } from '@/stores/utilitiesStore';
import { useSavingsStore } from '@/stores/savingsStore';
import { useDebtsStore } from '@/stores/debtsStore';
import { useReceivablesStore } from '@/stores/receivablesStore';
import { useInsuranceStore } from '@/stores/insuranceStore';
import { useRentalStore } from '@/stores/rentalStore';
import { usePeriodStore } from '@/stores/usePeriodStore';
import { useExchangeRatesStore } from '@/stores/useExchangeRatesStore';
import { useDebtBudgetInstallments } from '@/hooks/useDebtBudgetInstallments';
import { useInsuranceBudgetPremiums } from '@/hooks/useInsuranceBudgetPremiums';
import { useRentalBudgetIncomes } from '@/hooks/useRentalBudgetIncomes';
import { budgetCalculations, dedupeDebtInstallmentExpenses } from '@/calculations/budget';
import {
  computeFixedVariableSplit,
  computeLiquidityCalendar,
} from '@/calculations/budget-insights';
import { computeDashboardNetWorth } from '@/calculations/net-worth';
import { utilitiesCalculations } from '@/calculations/utilities';
import { canUseFeature } from '@/helpers/check-access';
import type { DashboardModuleAccess } from '@/helpers/dashboard-types';
import { resolveDebtsSettings } from '@/settings/debts';
import { resolveInsuranceSettings } from '@/settings/insurance';
import { resolveRentalSettings } from '@/settings/rental';
import { activeWalletManualBalance } from '@/utils/wallet-balance';
import { formatMonthYear, today as todayDate } from '@/utils';
import { isSavingsGoalTransaction, type UtilityBill } from '@/types';
import {
  DashboardGoalOrderPanel,
  DashboardLiquiditySummaryPanel,
  DashboardNetWorthKpis,
  DashboardNetWorthEmpty,
  DashboardNetWorthHero,
  DashboardReceivablesNote,
  DashboardSavingsSummaryPanel,
  DashboardStressTestPanel,
} from './dashboard-net-worth-panels';

/**
 * Phase-4 dashboard section: net worth, emergency cover, savings rate,
 * goal order, stress test and the liquidity low point.
 *
 * Data comes from the stores the dashboard already loads (see
 * `useDashboardPageData` / module-data-plan); nothing is fetched here
 * and no figure is invented — a module that is off contributes nothing
 * and is named as excluded, a missing input renders an empty state.
 * The month figures follow the selected period, like every other
 * dashboard widget; the net-worth balances are the current ones.
 */
export function DashboardNetWorthSection({ canUse }: { canUse: DashboardModuleAccess }) {
  const user = useAuthStore((s) => s.user);
  const { selectedMonth, selectedYear } = usePeriodStore();
  const exchangeRates = useExchangeRatesStore((s) => s.rates);

  const transactions = useBudgetStore((s) => s.transactions);
  const goalRows = useBudgetStore((s) => s.goalRows);
  const bills = useUtilitiesStore((s) => s.bills);
  const savings = useSavingsStore((s) => s.savings);
  const investments = useSavingsStore((s) => s.investments);
  const debts = useDebtsStore((s) => s.debts);
  const receivableContacts = useReceivablesStore((s) => s.contacts);
  const insurancePolicies = useInsuranceStore((s) => s.budgetPolicies);
  const rentalProperties = useRentalStore((s) => s.properties);
  const rentalIncomeEntries = useRentalStore((s) => s.incomeEntries);

  const categories = useMemo(
    () =>
      user?.household?.categories?.length
        ? user.household.categories
        : ['Fizetés', 'Élelmiszer', 'Rezsi'],
    [user],
  );
  const debtsSettings = useMemo(() => resolveDebtsSettings(user?.household), [user?.household]);
  const insuranceSettings = useMemo(
    () => resolveInsuranceSettings(user?.household),
    [user?.household],
  );
  const rentalSettings = useMemo(
    () => resolveRentalSettings(user?.household),
    [user?.household],
  );

  // Same synced rows the dashboard/budget cashflow uses, so the fixed
  // costs and liquidity here match those pages instead of a second,
  // slightly different month composition.
  const debtInstallments = useDebtBudgetInstallments({
    debts,
    user,
    selectedYear,
    selectedMonth,
    categories,
    paymentCategoryPattern: debtsSettings.payment_category_pattern,
    enabled: canUse('budget') && canUse('debts'),
  });
  const insurancePremiums = useInsuranceBudgetPremiums({
    policies: insurancePolicies,
    user,
    selectedYear,
    selectedMonth,
    categories,
    paymentCategoryPattern: insuranceSettings.payment_category_pattern,
    enabled: canUse('budget') && canUse('insurance'),
  });
  const rentalIncomes = useRentalBudgetIncomes({
    properties: rentalProperties,
    incomeEntries: rentalIncomeEntries,
    user,
    selectedYear,
    selectedMonth,
    categories,
    incomeCategoryPattern: rentalSettings.income_category_pattern,
    enabled: canUse('budget') && canUse('rental'),
  });

  const utilitySplitEnabled =
    canUse('utilities') &&
    (user?.household?.utility_split_enabled ?? false) &&
    canUseFeature(user, 'utility_split');
  const { onHouseholdSide } = useMemo(
    () => utilitiesCalculations.resolveSplitLabels(user),
    [user],
  );

  const monthLabel = formatMonthYear(selectedMonth, selectedYear);
  const manualBalance = activeWalletManualBalance(user);

  const { data, liquidity, excludedModules } = useMemo(() => {
    const prefix = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
    const monthTransactions = transactions.filter((t) => t.dueDate.startsWith(prefix));
    const expenses = canUse('budget')
      ? dedupeDebtInstallmentExpenses([
          ...monthTransactions.filter((t) => t.type === 'expense' && !t.isReserve),
          ...goalRows,
          ...debtInstallments,
          ...insurancePremiums,
        ])
      : [];
    const incomes = canUse('budget')
      ? [
          ...monthTransactions.filter((t) => t.type === 'income' && !t.isReserve),
          ...rentalIncomes,
        ]
      : [];
    const reserves = canUse('budget')
      ? monthTransactions.filter((t) => t.isReserve)
      : [];
    const monthBills = canUse('utilities')
      ? bills.filter(
          (b) => b.dueDate.startsWith(prefix) && !utilitiesCalculations.isLegacySettlementBill(b),
        )
      : [];
    const getBillObligationPortion = (bill: UtilityBill) =>
      utilitiesCalculations.ourUtilityPortion(bill, onHouseholdSide, utilitySplitEnabled);
    const getBillPaidPortion = (bill: UtilityBill) =>
      utilitiesCalculations.budgetBillPortion(bill, onHouseholdSide, utilitySplitEnabled);

    // Essential fixed costs for the reserve/stress figures: savings-goal
    // set-asides are saving, not a cost that keeps running without
    // income, so they stay out here (they remain in liquidity below).
    const fixedSplit = computeFixedVariableSplit({
      expenses: expenses.filter((tx) => !isSavingsGoalTransaction(tx)),
      bills: monthBills,
      getBillObligationPortion,
      getBillPaidPortion,
      exchangeRates,
    });

    const netWorth = computeDashboardNetWorth({
      accounts: canUse('savings') ? savings : [],
      investments: canUse('savings') ? investments : [],
      receivableContacts: canUse('receivables') ? receivableContacts : [],
      debts: canUse('debts') ? debts : [],
      exchangeRates,
      year: selectedYear,
      month: selectedMonth,
      monthlyFixedCosts: fixedSplit.fixed.planned,
      incomeReceived: canUse('budget')
        ? budgetCalculations.calculateTotalIncomeReceived(incomes, exchangeRates)
        : 0,
    });

    const liquidityCalendar = canUse('budget')
      ? computeLiquidityCalendar({
          expenses,
          bills: monthBills,
          getBillObligationPortion,
          getBillPaidPortion,
          exchangeRates,
          balance: manualBalance,
          year: selectedYear,
          month: selectedMonth,
          incomes,
          reserves,
          today: todayDate(),
        })
      : null;

    const excluded: string[] = [];
    if (!canUse('savings')) excluded.push('Megtakarítás');
    if (!canUse('debts')) excluded.push('Tartozások');
    if (!canUse('receivables')) excluded.push('Kintlévőség');

    return { data: netWorth, liquidity: liquidityCalendar, excludedModules: excluded };
  }, [
    bills,
    canUse,
    debtInstallments,
    debts,
    exchangeRates,
    goalRows,
    insurancePremiums,
    investments,
    manualBalance,
    onHouseholdSide,
    receivableContacts,
    rentalIncomes,
    savings,
    selectedMonth,
    selectedYear,
    transactions,
    utilitySplitEnabled,
  ]);

  return (
    <section aria-label="Nettó vagyon és tartalék" className="flex flex-col gap-4">
      {data.breakdown.hasAnyData ? (
        <>
          <DashboardNetWorthKpis data={data} liquidity={liquidity} monthLabel={monthLabel} />
          {/* Design: hero grid 1.4fr/1fr, net worth + savings short */}
          <div className="grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
            <DashboardNetWorthHero
              data={data}
              monthLabel={monthLabel}
              excludedModules={excludedModules}
            />
            <DashboardSavingsSummaryPanel data={data} monthLabel={monthLabel} />
          </div>
        </>
      ) : (
        <DashboardNetWorthEmpty />
      )}
      {/* Design: grid 1.65fr/1fr, main left, analysis sidebar right */}
      <div className="grid items-start gap-4 lg:grid-cols-[1.65fr_1fr]">
        <div className="flex min-w-0 flex-col gap-4">
          <DashboardGoalOrderPanel steps={data.goalOrder} />
          <DashboardLiquiditySummaryPanel calendar={liquidity} monthLabel={monthLabel} />
        </div>
        <aside className="flex min-w-0 flex-col gap-4">
          <DashboardStressTestPanel data={data} monthLabel={monthLabel} />
          <DashboardReceivablesNote total={data.breakdown.receivablesTotal} />
        </aside>
      </div>
    </section>
  );
}
