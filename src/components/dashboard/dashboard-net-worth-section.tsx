'use client';

import { useMemo, type ReactNode } from 'react';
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
  computeDailyAllowance,
  computeFixedVariableSplit,
  computeLiquidityCalendar,
  computeMonthEndForecast,
  computePlannedPaidExpected,
  computeStillSpendable,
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
  DashboardFlowChart,
  DashboardForecastStrip,
  DashboardKpiRow,
  DashboardNetWorthEmpty,
  DashboardWealthCard,
  type DashboardDecisionData,
  type DashboardKpiData,
  type DashboardMonthFlow,
} from './dashboard-net-worth-panels';
import { DashboardUnpaidSection } from './dashboard-unpaid-section';
import { toHuf } from '@/utils/money';
import { hasSettlementDate } from '@/utils/dates';
import type { DashboardUnpaidItem } from '@/helpers/dashboard-types';
import {
  computeDashboardMoneyWaterfall,
  dashboardBalanceSource,
  type DashboardBankState,
} from '@/helpers/dashboard-calculations';
import { DashboardMoneyExplanationPanel } from './dashboard-money-explanation';
import { useDashboardBankStatus } from './dashboard-bank-balance';

/**
 * Normal dashboard layout: four KPI cards (balance, still spendable,
 * due in 7 days, savings), then a two-column grid — "Miért ennyi a
 * pénzünk?" + 6-month flow chart with the forecast inside it on the
 * left, the single upcoming list + settlement on the right — then
 * the combined "Vagyon és tartalék" card. On mobile the upcoming
 * list (the to-do) comes before "miért ennyi". Each figure appears
 * once; main panels are open, only secondary detail collapses.
 * Alerts render above this section (page level), only when there is
 * a problem.
 *
 * Data comes from the stores the dashboard already loads (see
 * `useDashboardPageData` / module-data-plan); the only fetch is the
 * live bank-sync status (shared with the page when it passes one in),
 * so the balance feeding these figures is the bank balance while the
 * bank is connected — exactly like the budget page — and the manual
 * balance otherwise. No figure is invented — a module that is off
 * contributes nothing
 * and is named as excluded, a missing input renders an empty state.
 * The month figures follow the selected period, like every other
 * dashboard widget; the net-worth balances are the current ones.
 */
export function DashboardNetWorthSection({
  canUse,
  unpaidItems,
  todayStr,
  bankState: bankStateProp,
  settlement,
  handlePayItem,
  isReader = true,
}: {
  canUse: DashboardModuleAccess;
  /** Every unpaid item of the month, nearest first (single list). */
  unpaidItems: DashboardUnpaidItem[];
  todayStr: string;
  /** Live bank-sync status from the page; fetched here when not given. */
  bankState?: DashboardBankState;
  /** Settlement panel, under the upcoming list in the right column. */
  settlement?: ReactNode;
  handlePayItem?: (item: DashboardUnpaidItem) => void | Promise<void>;
  isReader?: boolean;
}) {
  const ownBankState = useDashboardBankStatus(bankStateProp === undefined);
  const bankState = bankStateProp ?? ownBankState;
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
  const utilityViewerContext = useMemo(
    () => utilitiesCalculations.viewerContextFor(user, utilitySplitEnabled),
    [user, utilitySplitEnabled],
  );

  const monthLabel = formatMonthYear(selectedMonth, selectedYear);
  const manualBalance = activeWalletManualBalance(user);
  const balanceSource = dashboardBalanceSource(bankState, manualBalance);
  const balance = balanceSource.effectiveBalance;

  const { data, decision, excludedModules, moneyWaterfall, kpi, flowMonths } = useMemo(() => {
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
      utilitiesCalculations.viewerUtilityPortion(bill, utilityViewerContext);
    const getBillPaidPortion = (bill: UtilityBill) =>
      utilitiesCalculations.viewerBudgetBillPortion(bill, utilityViewerContext);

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
          balance,
          year: selectedYear,
          month: selectedMonth,
          incomes,
          reserves,
          today: todayDate(),
        })
      : null;

    // Decision figures from the same month composition as the budget
    // page: még elkölthető = effective balance − still expected − all
    // month reserves (the existing "Marad" formula), forecast and
    // liquidity from budget-insights over the identical rows.
    const plannedPaidExpected = canUse('budget')
      ? computePlannedPaidExpected({
          expenses,
          bills: monthBills,
          getBillObligationPortion,
          getBillPaidPortion,
          exchangeRates,
          incomes,
        })
      : null;
    const stillSpendable = plannedPaidExpected
      ? computeStillSpendable({
          balance,
          stillExpected: plannedPaidExpected.stillExpected,
          reservesTotal: budgetCalculations.calculateReservesTotal(reserves, exchangeRates),
        })
      : null;
    const expectedIncomeRemaining = plannedPaidExpected?.income?.stillExpected ?? 0;
    const forecast = canUse('budget')
      ? computeMonthEndForecast({
          expenses,
          bills: monthBills,
          getBillObligationPortion,
          getBillPaidPortion,
          exchangeRates,
          year: selectedYear,
          month: selectedMonth,
          today: todayDate(),
          balance,
          expectedIncomeRemaining,
          unpaidReserves: budgetCalculations.calculateUnpaidReserves(reserves, exchangeRates),
        })
      : null;
    const decisionData: DashboardDecisionData | null = stillSpendable
      ? {
          monthLabel,
          stillSpendable,
          dailyAllowance: computeDailyAllowance({
            stillSpendable,
            year: selectedYear,
            month: selectedMonth,
            today: todayDate(),
          }),
          forecast,
          expectedIncomeRemaining,
          liquidity: liquidityCalendar,
        }
      : null;

    // "Miért ennyi a pénzünk?" waterfall over the exact same month
    // composition as the decision figures. Only for the current month:
    // today's balance cannot be tied to a past/future month.
    const today = todayDate();
    const isCurrentMonth =
      selectedYear === Number(today.slice(0, 4)) &&
      selectedMonth === Number(today.slice(5, 7));
    const moneyWaterfall =
      canUse('budget') && isCurrentMonth && plannedPaidExpected
        ? computeDashboardMoneyWaterfall({
            currentBalance: balance,
            incomes,
            expenses,
            reserves,
            bills: monthBills,
            getBillPaidPortion,
            debtInstallments,
            stillPayable: plannedPaidExpected.stillExpected,
            reservesTotal: budgetCalculations.calculateReservesTotal(
              reserves,
              exchangeRates,
            ),
            exchangeRates,
          })
        : null;

    // KPI row figures: due within 7 days (overdue included) from the
    // same unpaid list the right column itemises; month income/expense
    // from the waterfall when current, else the planned/paid totals.
    const dueLimit = new Date(`${todayStr.slice(0, 10)}T00:00:00Z`);
    dueLimit.setUTCDate(dueLimit.getUTCDate() + 7);
    const dueLimitStr = dueLimit.toISOString().slice(0, 10);
    const dueWithin7 = unpaidItems.filter((item) => item.dueDate.slice(0, 10) <= dueLimitStr);
    const savingsTotal =
      canUse('savings') && netWorth.breakdown.hasAnyData
        ? netWorth.breakdown.liquidAccountsTotal +
          netWorth.breakdown.goalsTotal +
          netWorth.breakdown.investmentsTotal
        : null;
    const kpi: DashboardKpiData | null =
      stillSpendable && plannedPaidExpected
        ? {
            monthLabel,
            balance,
            stillSpendable,
            dailyAmount: decisionData?.dailyAllowance.dailyAmount ?? null,
            dueWithin7Total: Math.round(
              dueWithin7.reduce(
                (sum, item) => sum + toHuf(item.amount, item.currency, exchangeRates),
                0,
              ),
            ),
            dueWithin7Count: dueWithin7.length,
            overdueCount: unpaidItems.filter((item) => item.dueDate.slice(0, 10) < todayStr.slice(0, 10)).length,
            savingsTotal,
            emergencyMonths: netWorth.emergency.monthsCovered,
          }
        : null;

    // Income vs expense, last 6 months ending at the selected month:
    // received income and paid expenses (envelope költésnapló entries
    // by their own date, paid rezsi at the household share). Reserves
    // and savings-goal set-asides are not spending, so they stay out.
    const shortMonths = ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'];
    const flowMonths: DashboardMonthFlow[] = [];
    for (let offset = 5; offset >= 0; offset--) {
      const date = new Date(Date.UTC(selectedYear, selectedMonth - 1 - offset, 1));
      const y = date.getUTCFullYear();
      const m = date.getUTCMonth() + 1;
      const pfx = `${y}-${String(m).padStart(2, '0')}`;
      let income = 0;
      let expense = 0;
      if (canUse('budget')) {
        for (const tx of transactions) {
          if (tx.isReserve || isSavingsGoalTransaction(tx)) continue;
          if (tx.type === 'income') {
            if (tx.dueDate.startsWith(pfx) && hasSettlementDate(tx.paidDate)) {
              income += toHuf(tx.amount, tx.currency, exchangeRates);
            }
          } else if (tx.isBudget) {
            const spent = -(tx.subItems ?? [])
              .filter((entry) => entry.date.startsWith(pfx))
              .reduce((sum, entry) => sum + entry.amount, 0);
            expense += toHuf(spent, tx.currency, exchangeRates);
          } else if (tx.dueDate.startsWith(pfx) && hasSettlementDate(tx.paidDate)) {
            expense += toHuf(tx.amount, tx.currency, exchangeRates);
          }
        }
      }
      if (canUse('utilities')) {
        expense += bills
          .filter(
            (b) =>
              b.dueDate.startsWith(pfx) &&
              hasSettlementDate(b.paidDate) &&
              !utilitiesCalculations.isLegacySettlementBill(b),
          )
          .reduce((sum, b) => sum + getBillPaidPortion(b), 0);
      }
      flowMonths.push({
        label: shortMonths[m - 1],
        income: Math.round(income),
        expense: Math.round(expense),
        partial:
          y === Number(today.slice(0, 4)) && m === Number(today.slice(5, 7)),
      });
    }

    const excluded: string[] = [];
    if (!canUse('savings')) excluded.push('Megtakarítás');
    if (!canUse('debts')) excluded.push('Tartozások');
    if (!canUse('receivables')) excluded.push('Kintlévőség');

    return {
      data: netWorth,
      decision: decisionData,
      excludedModules: excluded,
      moneyWaterfall,
      kpi,
      flowMonths,
    };
  }, [
    bills,
    canUse,
    debtInstallments,
    debts,
    exchangeRates,
    goalRows,
    insurancePremiums,
    investments,
    balance,
    monthLabel,
    utilityViewerContext,
    receivableContacts,
    rentalIncomes,
    savings,
    selectedMonth,
    selectedYear,
    transactions,
    utilitySplitEnabled,
    unpaidItems,
    todayStr,
  ]);

  return (
    <section aria-label="Fő számok és döntési panelek" className="flex flex-col gap-4 max-sm:gap-3">
      {kpi ? <DashboardKpiRow data={kpi} balanceSource={balanceSource} /> : null}

      {/*
        Desktop: two balanced columns (miért ennyi + chart/forecast |
        esedékesek + elszámolás). Mobile: the columns dissolve
        (contents) and order classes put the to-do list first:
        esedékesek, miért ennyi, elszámolás, grafikon.
      */}
      <div className="flex flex-col gap-4 max-sm:gap-3 lg:grid lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)] lg:items-start">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          {decision ? (
            <div className="order-2 min-w-0 lg:order-none">
              <DashboardMoneyExplanationPanel
                data={moneyWaterfall}
                monthLabel={monthLabel}
                balanceSource={balanceSource}
              />
            </div>
          ) : null}
          {canUse('budget') ? (
            <div className="order-4 min-w-0 lg:order-none">
              <DashboardFlowChart months={flowMonths}>
                {decision ? (
                  <DashboardForecastStrip data={decision} balanceSource={balanceSource} embedded />
                ) : null}
              </DashboardFlowChart>
            </div>
          ) : decision ? (
            <div className="order-4 min-w-0 lg:order-none">
              <DashboardForecastStrip data={decision} balanceSource={balanceSource} />
            </div>
          ) : null}
        </div>
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          {canUse('budget') ? (
            <div className="order-1 min-w-0 lg:order-none">
              <DashboardUnpaidSection
                unpaidItemsList={unpaidItems}
                todayStr={todayStr}
                exchangeRates={exchangeRates}
                handlePayItem={handlePayItem ?? (() => undefined)}
                isReader={isReader}
                monthLabel={monthLabel}
              />
            </div>
          ) : null}
          {settlement ? (
            <div className="order-3 min-w-0 lg:order-none">{settlement}</div>
          ) : null}
        </div>
      </div>

      {data.breakdown.hasAnyData ? (
        <DashboardWealthCard
          data={data}
          monthLabel={monthLabel}
          excludedModules={excludedModules}
          balanceSource={balanceSource}
        />
      ) : (
        <DashboardNetWorthEmpty />
      )}
    </section>
  );
}
