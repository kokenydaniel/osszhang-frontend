'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { HeroCard, PageHeader, MetricStrip, SegmentedControl, ModulePageSkeleton } from '@/components/design';
import { BarChart3, CalendarDays, Copy, Plus } from 'lucide-react';
import { useBudgetYearData } from '@/hooks/useBudgetYearData';
import { BudgetYearTab } from './budget-year-tab';
import { WalletSwitcherContainer as WalletSwitcher } from '@/components/layout/wallet-switcher-container';
import { useBudgetPageData } from '@/hooks/useBudgetPageData';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import { useAsyncAction, usePendingIds } from '@/hooks/useAsyncAction';
import { budgetClient, debtsClient, insuranceClient, rentalClient, walletClient } from '@/lib/api-client';
import { buildDebtInstallmentBudgetUpdate, parseDebtInstallmentId } from '@/helpers/debt-budget';
import { isExternallyManagedBudgetRow } from '@/helpers/budget-feed';
import {
  parseInsurancePremiumId,
  withInsurancePeriodPaid,
  withInsurancePeriodUnpaid,
} from '@/helpers/insurance-budget';
import { parseRentalIncomeId } from '@/helpers/rental-budget';
import { useDebtsStore } from '@/stores/debtsStore';
import { useInsuranceStore } from '@/stores/insuranceStore';
import { useRentalStore } from '@/stores/rentalStore';
import { budgetStore } from '@/stores/budgetStore';
import { StatusCodes } from '@/types/api';
import { canEditHousehold } from '@/utils/household-role';
import { isImpersonating } from '@/helpers/impersonation-session';
import { useAuthStore } from '@/stores/useAuthStore';
import { useExchangeRatesStore } from '@/stores/useExchangeRatesStore';
import { formatHUF, hasSettlementDate, isDueOverdue, today as todayDate } from '@/utils';
import { toHuf } from '@/utils/money';
import { budgetCalculations } from '@/calculations/budget';
import { savingsCalculations } from '@/calculations/savings';
import {
  computeDailyAllowance,
  computeFixedVariableSplit,
  computeLiquidityCalendar,
  computeMonthEndForecast,
  computePlannedPaidExpected,
  computeStillSpendable,
  computeSubscriptions,
  suggestCategoryFrames,
  type CategoryFrameHistoryMonth,
} from '@/calculations/budget-insights';
import type { CashTransaction } from '@/types';
import { BudgetBalancePanel } from './budget-balance-panel';
import { BudgetMissedIncomeBanner } from './budget-missed-income-banner';
import { BudgetMonthInsightsSection } from './budget-month-insights-section';
import { BudgetCategorySummary } from './budget-category-summary';
import { BudgetTransactionFeed } from './budget-transaction-feed';
import {
  BudgetTransactionModal,
  type BudgetTxModalTarget,
} from './budget-transaction-modal';
import { BudgetLedgerModal, type BudgetLedgerModalTarget } from './budget-ledger-modal';
import { BudgetPageGridSkeleton } from './budget-page-skeleton';
import {
  BudgetFixedVariablePanel,
  BudgetFrameSuggestionsPanel,
  BudgetLiquidityPanel,
  BudgetPlannedPaidStrip,
  BudgetSubscriptionsPanel,
  BudgetUpcomingDuesPanel,
  type UpcomingDueItem,
} from './budget-design-panels';

export function BudgetPage() {
  const { addNotification } = useNotificationStore();
  const { requestDelete, ConfirmDeleteModal } = useConfirmDelete();
  const { pending: cloning, run: runClone } = useAsyncAction();
  const { wrap: wrapTxPending, isPending: isTxPending } = usePendingIds();

  const [manualBalanceInput, setManualBalanceInput] = useState('0');
  const [balanceSaved, setBalanceSaved] = useState(false);
  const [balanceSaving, setBalanceSaving] = useState(false);
  const [txModal, setTxModal] = useState<BudgetTxModalTarget | null>(null);
  const [ledgerModal, setLedgerModal] = useState<BudgetLedgerModalTarget | null>(null);
  const [activeView, setActiveView] = useState<'month' | 'year'>('month');
  const [previousMonths, setPreviousMonths] = useState<{ key: string; months: CashTransaction[][] }>({ key: '', months: [] });

  const manualBalanceNum = Number(manualBalanceInput) || 0;
  const exchangeRates = useExchangeRatesStore((s) => s.rates);
  const data = useBudgetPageData(manualBalanceNum);
  const yearData = useBudgetYearData({
    activeWalletId: data.activeWalletId,
    selectedYear: data.selectedYear,
    enabled: activeView === 'year',
  });

  useEffect(() => {
    setManualBalanceInput(String(data.walletManualBalance));
    setBalanceSaved(false);
  }, [data.walletManualBalance, data.activeWalletId]);

  const ledgerItems = useMemo(
    () => (ledgerModal ? data.getLedgerItems(ledgerModal.txId) : undefined),
    [data, ledgerModal],
  );

  // Previous two months (same wallet) only for the frame-learning
  // suggestion; the store itself holds just the selected month.
  useEffect(() => {
    if (activeView !== 'month' || data.activeWalletId === null) return;
    let cancelled = false;
    const periods = [2, 1].map((back) => {
      const d = new Date(Date.UTC(data.selectedYear, data.selectedMonth - 1 - back, 1));
      return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
    });
    const key = `${data.activeWalletId}-${data.selectedYear}-${data.selectedMonth}`;
    void Promise.all(
      periods.map((period) =>
        budgetClient.getForPeriod(data.activeWalletId!, period.month, period.year),
      ),
    ).then((results) => {
      if (cancelled) return;
      setPreviousMonths({
        key,
        months: results.map((res) =>
          res && res[0] === StatusCodes.Http200 ? res[1].transactions : [],
        ),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [activeView, data.activeWalletId, data.selectedMonth, data.selectedYear]);

  const insights = useMemo(() => {
    const input = {
      expenses: data.expenses,
      bills: data.monthlyBills,
      getBillObligationPortion: data.getBillPortion,
      getBillPaidPortion: data.getBillPaidPortion,
      exchangeRates,
    };
    const totals = computePlannedPaidExpected({ ...input, incomes: data.incomes });
    const reservesTotal = budgetCalculations.calculateReservesTotal(data.reserves, exchangeRates);
    // balance - stillExpected - reservesTotal: identical to "Marad"
    // (budgetCashflow.disposableRemaining), just labelled for spending.
    const stillSpendable = computeStillSpendable({
      balance: manualBalanceNum,
      stillExpected: totals.stillExpected,
      reservesTotal,
    });
    const daily = computeDailyAllowance({
      stillSpendable,
      year: data.selectedYear,
      month: data.selectedMonth,
    });
    const forecast = computeMonthEndForecast({
      ...input,
      year: data.selectedYear,
      month: data.selectedMonth,
      balance: manualBalanceNum,
      expectedIncomeRemaining: totals.income?.stillExpected ?? 0,
    });
    const split = computeFixedVariableSplit({ ...input, income: data.totalProjectedIncome });
    const liquidity = computeLiquidityCalendar({
      ...input,
      balance: manualBalanceNum,
      year: data.selectedYear,
      month: data.selectedMonth,
      incomes: data.incomes,
      reserves: data.reserves,
    });
    const subscriptions = computeSubscriptions(input);

    const today = todayDate();
    const upcoming: UpcomingDueItem[] = [];
    for (const tx of data.expenses) {
      if (tx.isSavingsGoal) {
        const remaining = tx.amount - savingsCalculations.goalActual(tx.subItems);
        if (remaining > 0) {
          upcoming.push({
            id: `goal-${tx.id}`,
            label: tx.description,
            category: tx.category,
            dueDate: tx.dueDate,
            amount: Math.round(toHuf(remaining, tx.currency, exchangeRates)),
            overdue: tx.dueDate < today,
            kindLabel: 'megtakarítási cél',
          });
        }
        continue;
      }
      // Envelope remainders have no single due payment; they are in the
      // strip/liquidity projection, not this due list.
      if (tx.isBudget || hasSettlementDate(tx.paidDate)) continue;
      upcoming.push({
        id: `tx-${tx.id}`,
        label: tx.description,
        category: tx.category,
        dueDate: tx.dueDate,
        amount: Math.round(toHuf(tx.amount, tx.currency, exchangeRates)),
        overdue: isDueOverdue(tx, today),
      });
    }
    for (const bill of data.monthlyBills) {
      if (hasSettlementDate(bill.paidDate)) continue;
      const portion = data.getBillPortion(bill);
      if (portion <= 0) continue;
      upcoming.push({
        id: `bill-${bill.id}`,
        label: bill.type,
        category: 'Rezsi',
        dueDate: bill.dueDate,
        amount: Math.round(portion),
        overdue: isDueOverdue(bill, today),
        kindLabel: 'rezsi',
      });
    }
    for (const reserve of data.reserves) {
      if (hasSettlementDate(reserve.paidDate)) continue;
      upcoming.push({
        id: `reserve-${reserve.id}`,
        label: reserve.description,
        category: reserve.category,
        dueDate: reserve.dueDate,
        amount: Math.round(Math.abs(toHuf(reserve.amount, reserve.currency, exchangeRates))),
        overdue: isDueOverdue(reserve, today),
        kindLabel: 'tartalék',
      });
    }
    upcoming.sort(
      (a, b) => a.dueDate.localeCompare(b.dueDate) || a.label.localeCompare(b.label, 'hu'),
    );

    const envelopeHistory = (txs: CashTransaction[], category: string): CategoryFrameHistoryMonth => {
      const rows = txs.filter(
        (t) => t.type === 'expense' && t.isBudget && !t.isReserve && t.category === category,
      );
      return {
        frame: rows.reduce((sum, t) => sum + toHuf(t.amount, t.currency, exchangeRates), 0),
        spent: rows.reduce(
          (sum, t) => sum + budgetCalculations.ledgerSpentAmount(t, exchangeRates, t.currency),
          0,
        ),
      };
    };
    const envelopeCategories = [
      ...new Set(
        data.expenses
          .filter((t) => t.type === 'expense' && t.isBudget && !t.isReserve)
          .map((t) => t.category),
      ),
    ];
    const frameSuggestions = suggestCategoryFrames(
      envelopeCategories.map((category) => {
        const current = envelopeHistory(data.expenses, category);
        return {
          category,
          currentFrame: current.frame,
          history: [
            ...(previousMonths.key ===
            `${data.activeWalletId}-${data.selectedYear}-${data.selectedMonth}`
              ? previousMonths.months.map((txs) => envelopeHistory(txs, category))
              : []),
            current,
          ],
        };
      }),
    );

    return {
      totals,
      reservesTotal,
      stillSpendable,
      daily,
      forecast,
      split,
      liquidity,
      subscriptions,
      upcoming,
      frameSuggestions,
    };
  }, [data, exchangeRates, manualBalanceNum, previousMonths]);

  const feedCommon = {
    categories: data.categories,
    monthlyBills: data.monthlyBills,
    getBillPortion: data.getBillPortion,
    today: todayDate(),
    isReader: data.isReader,
    categoryColor: data.categoryColor,
    exchangeRates,
    onEdit: (tx: CashTransaction) => {
      if (!canEditHousehold(data.user)) return;
      setTxModal({ mode: 'edit', transaction: tx });
    },
    onOpenLedger: (txId: number | string) => {
      if (!canEditHousehold(data.user)) return;
      setLedgerModal({
        txId,
        isGoal: false,
        goalTitle: '',
        defaultAmount: '',
        defaultReason: '',
      });
    },
    onOpenGoalPayment: (goalRow: CashTransaction) => {
      if (!canEditHousehold(data.user)) return;
      const title = goalRow.description.replace(/^Cél:\s*/, '');
      const planned = goalRow.amount > 0 ? String(Math.round(goalRow.amount)) : '';
      setLedgerModal({
        txId: goalRow.id,
        isGoal: true,
        goalTitle: title,
        defaultAmount: planned,
        defaultReason: `Költségvetés – ${title}`,
      });
    },
    onUpdateTransaction: updateTransaction,
    onDeleteTransaction: deleteTransaction,
    requestDelete,
    wrapTxPending,
    isTxPending,
  };

  const handleManualBalanceSave = useCallback(async () => {
    if (isImpersonating()) return;
    if (!canEditHousehold(data.user)) return;
    if (data.activeWalletId === null) return;

    setBalanceSaving(true);
    try {
      const res = await walletClient.updateManualBalance(
        data.activeWalletId,
        Number(manualBalanceInput) || 0,
      );
      if (!res || res[0] !== StatusCodes.Http200) throw new Error();
      await useAuthStore.getState().fetchMe();
      setBalanceSaved(true);
      window.setTimeout(() => setBalanceSaved(false), 2000);
    } catch {
      addNotification('Az egyenleg mentése nem sikerült.', 'error');
    } finally {
      setBalanceSaving(false);
    }
  }, [addNotification, data.activeWalletId, data.user, manualBalanceInput]);

  const handleTxSaved = useCallback(
    (saved: CashTransaction, mode: 'create' | 'update') => {
      if (mode === 'create') {
        data.setTransactions([...data.transactions, saved]);
        addNotification('Tétel létrehozva.', 'success');
      } else {
        data.setTransactions(
          data.transactions.map((t) => (t.id === saved.id ? saved : t)),
        );
        addNotification('Tétel frissítve.', 'success');
      }
    },
    [addNotification, data],
  );

  const handleLedgerSaved = useCallback(
    (updated: CashTransaction, isGoal: boolean) => {
      if (isGoal) {
        data.setGoalRows(
          data.goalBudgetRows.map((row) => (row.id === updated.id ? updated : row)),
        );
        addNotification('Befizetés rögzítve.', 'success');
      } else {
        data.setTransactions(
          data.transactions.map((t) => (t.id === updated.id ? updated : t)),
        );
        addNotification('Költés rögzítve.', 'success');
      }
    },
    [addNotification, data],
  );

  async function updateTransaction(
    id: number | string,
    patch: Partial<Omit<CashTransaction, 'id'>>,
  ) {
    const installment = parseDebtInstallmentId(id);
    if (installment) {
      const debt = data.debts.find((d) => d.id === installment.debtId);
      if (!debt) return;
      try {
        const paid = !!patch.paidDate;
        const res = await debtsClient.update(
          debt.id,
          buildDebtInstallmentBudgetUpdate(
            debt,
            installment.year,
            installment.month,
            paid,
            patch.paidDate ?? todayDate(),
          ),
        );
        if (!res || res[0] !== StatusCodes.Http200) throw new Error();
        useDebtsStore.getState().patchDebt(debt.id, res[1]);
        if (paid && patch.paidDate) {
          addNotification('Tartozás részlet kifizetve.', 'success');
        }
      } catch {
        addNotification('A tartozás részlet állapota nem menthető.', 'error');
      }
      return;
    }

    const insuranceLine = parseInsurancePremiumId(id);
    if (insuranceLine) {
      const policy = data.insurancePolicies.find((p) => p.id === insuranceLine.policyId);
      if (!policy) return;
      try {
        const paid = !!patch.paidDate;
        const nextPolicy = paid
          ? withInsurancePeriodPaid(policy, insuranceLine.year, insuranceLine.month)
          : withInsurancePeriodUnpaid(policy, insuranceLine.year, insuranceLine.month);
        const res = await insuranceClient.update(policy.id, {
          paidBudgetPeriods: nextPolicy.paidBudgetPeriods,
        });
        if (!res || res[0] !== StatusCodes.Http200) throw new Error();
        useInsuranceStore.getState().upsertPolicy(res[1]);
        void useInsuranceStore.getState().fetch(true);
        if (paid) {
          addNotification('Biztosítási díj kifizetve.', 'success');
        }
      } catch {
        addNotification('A biztosítás díj állapota nem menthető.', 'error');
      }
      return;
    }

    const rentalLine = parseRentalIncomeId(id);
    if (rentalLine) {
      const entry = data.rentalIncomeEntries.find(
        (e: (typeof data.rentalIncomeEntries)[number]) =>
          e.rentalPropertyId === rentalLine.propertyId &&
          e.periodYear === rentalLine.year &&
          e.periodMonth === rentalLine.month,
      );
      const property = data.rentalProperties.find(
        (p: (typeof data.rentalProperties)[number]) => p.id === rentalLine.propertyId,
      );
      if (!property?.budgetSyncEnabled) return;
      try {
        const paid = !!patch.paidDate;
        const paidDate = patch.paidDate ?? todayDate();
        if (entry) {
          const res = await rentalClient.updateIncome(entry.id, {
            paidDate: paid ? paidDate : null,
          });
          if (!res || res[0] !== StatusCodes.Http200) throw new Error();
          useRentalStore.getState().upsertIncome(res[1]);
        } else if (paid) {
          const res = await rentalClient.createIncome({
            rentalPropertyId: rentalLine.propertyId,
            periodYear: rentalLine.year,
            periodMonth: rentalLine.month,
            amount: property.monthlyRent + property.monthlyCommonCost,
            rentAmount: property.monthlyRent,
            commonCostAmount: property.monthlyCommonCost,
            currency: property.currency,
            paidDate,
          });
          if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
            throw new Error();
          }
          useRentalStore.getState().upsertIncome(res[1]);
        }
        void useRentalStore.getState().fetch(data.selectedYear, data.selectedMonth, true);
        if (paid) {
          addNotification('Bérleti díj befizetve.', 'success');
        }
      } catch {
        addNotification('A bérleti díj állapota nem menthető.', 'error');
      }
      return;
    }

    if (typeof id !== 'number') return;

    const previous = budgetStore.getState().transactions.find((t) => t.id === id);
    if (!previous) return;

    const optimistic: CashTransaction = { ...previous, ...patch };
    budgetStore.getState().patchTransaction(id, optimistic);

    try {
      const res = await budgetClient.update(id, patch);
      if (!res || res[0] !== StatusCodes.Http200) throw new Error();
      budgetStore.getState().patchTransaction(id, res[1]);
      if (res[1].type === 'income' || patch.paidDate !== undefined) {
        void data.refreshMissedIncome();
      }
    } catch {
      budgetStore.getState().patchTransaction(id, previous);
      addNotification('A tétel frissítése nem sikerült.', 'error');
    }
  }

  async function deleteTransaction(id: number | string) {
    if (isExternallyManagedBudgetRow(id)) {
      addNotification(
        'A szinkronizált díjat a Biztosítások vagy Tartozások modulban kezeld — a költségvetésből nem törölhető.',
        'error',
      );
      return;
    }
    if (typeof id !== 'number') return;

    try {
      const tx = data.transactions.find((t) => t.id === id);
      const res = await budgetClient.delete(id);
      if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http204)) {
        throw new Error();
      }
      const wasIncome = tx?.type === 'income' && !tx?.isReserve;
      data.setTransactions(data.transactions.filter((t) => t.id !== id));
      if (wasIncome) void data.refreshMissedIncome();
      addNotification('Tétel törölve.', 'success');
      if (tx?.category === 'Rezsi elszámolás') {
        void useAuthStore.getState().fetchMe();
      }
    } catch {
      addNotification('A tétel törlése nem sikerült.', 'error');
    }
  }

  const clonePreviousMonth = () => {
    if (data.activeWalletId === null) return;
    void runClone(async () => {
      await budgetClient.cloneMonth(data.selectedMonth, data.selectedYear, data.activeWalletId!);
      await data.refresh();
      addNotification('Előző hónap másolva.', 'success');
    });
  };

  return (
    <div className="flex flex-col gap-5 sm:gap-7 w-full max-w-[1320px] mx-auto">
      <PageHeader
        breadcrumbs={[{ label: 'Pénzügyek' }, { label: 'Költségvetés' }]}
        title="Cashflow"
        description="Bevételek, kiadások és tárgyhavi rezsi — egy nézetben."
        meta={<WalletSwitcher />}
        actions={
          <div className="flex w-full min-w-0 flex-col items-stretch gap-3 sm:w-auto">
            <SegmentedControl
              layoutId="budget-view-tabs"
              equalWidth
              nowrap
              className="w-full sm:w-auto"
              value={activeView}
              onChange={(value) => setActiveView(value as 'month' | 'year')}
              options={[
                { value: 'month', label: 'Aktuális hónap', icon: CalendarDays },
                { value: 'year', label: 'Éves nézet', icon: BarChart3 },
              ]}
            />
            {activeView === 'month' && !data.isReader ? (
              <div className="flex w-full flex-row items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="min-h-11 flex-1 min-w-0 justify-center sm:flex-none"
                  loading={cloning}
                  disabled={data.isLoading}
                  onClick={clonePreviousMonth}
                  aria-label="Előző hónap tételeinek másolása az aktuális hónapba"
                  title="Az előző hónap tételeit másolja át az aktuális hónapba"
                >
                  {!cloning && <Copy size={13} />} {cloning ? 'Másolás…' : 'Előző hónap másolása'}
                </Button>
                <Button
                  size="sm"
                  className="min-h-11 flex-1 min-w-0 justify-center sm:flex-none"
                  disabled={data.isLoading}
                  onClick={() => setTxModal({ mode: 'create', defaultType: 'expense' })}
                >
                  <Plus size={13} /> Új tétel
                </Button>
              </div>
            ) : null}
          </div>
        }
      />

      {activeView === 'month' ? (
        <>
          {!data.isLoading ? (
            <>
              <HeroCard
                label="Még elkölthető"
                value={formatHUF(insights.stillSpendable.amount)}
                negative={insights.stillSpendable.isNegative}
                hint="Egyenleg − még várható kiadás − tartalékok (= Marad)"
                note={
                  insights.stillSpendable.isNegative ? (
                    <span className="font-medium text-rose-600">
                      Az egyenleg {formatHUF(insights.stillSpendable.shortfall)} összeggel nem
                      fedezi a még várható kiadásokat és tartalékokat.
                    </span>
                  ) : insights.forecast ? (
                    <>
                      Hónap végi előrejelzés a jelenlegi költési ütemmel: vetített egyenleg{' '}
                      {insights.forecast.projectedMonthEndBalance !== null
                        ? formatHUF(insights.forecast.projectedMonthEndBalance)
                        : '—'}
                      {insights.forecast.projectedOverPlanned > 0
                        ? `, a kiadás ${formatHUF(insights.forecast.projectedOverPlanned)} összeggel a tervezett felett alakulhat.`
                        : ', a kiadás a tervezeten belül alakulhat.'}
                    </>
                  ) : (
                    'Költési ütem előrejelzés csak az aktuális hónapra készül.'
                  )
                }
                stats={[
                  {
                    label: 'Napi keret',
                    value:
                      insights.daily.dailyAmount !== null
                        ? formatHUF(insights.daily.dailyAmount)
                        : '—',
                    hint:
                      insights.daily.daysRemaining > 0
                        ? `${insights.daily.daysRemaining} napra elosztva`
                        : 'a hónap lezárult',
                  },
                  {
                    label: 'Még várható kiadás',
                    value: formatHUF(insights.totals.stillExpected),
                    tone: insights.totals.stillExpected > 0 ? 'warning' : 'success',
                  },
                  ...(insights.reservesTotal > 0
                    ? [{ label: 'Tartalékok', value: formatHUF(Math.round(insights.reservesTotal)) }]
                    : []),
                ]}
              />
              <BudgetPlannedPaidStrip totals={insights.totals} />
            </>
          ) : null}
          <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-4">
            {!isImpersonating() ? (
              <div className="lg:sticky lg:top-20 lg:self-start">
              <BudgetBalancePanel
                manualBalance={manualBalanceInput}
                onManualBalanceChange={(v) => {
                  setManualBalanceInput(v);
                  setBalanceSaved(false);
                }}
                balanceSaving={balanceSaving}
                balanceSaved={balanceSaved}
                onSave={() => void handleManualBalanceSave()}
                isReader={data.isReader}
              />
              </div>
            ) : null}
            <MetricStrip
              items={data.cashflowMetrics}
              columns={3}
              variant="separated"
              className={isImpersonating() ? 'lg:col-span-2' : undefined}
            />
          </div>

          <p className="text-xs text-muted-foreground -mt-2">
            Külföldi pénznemű tételeknél az összeg eredeti valutában marad; a fenti mutatók és a lista forintra
            számolnak az élő árfolyamon.
          </p>

          <BudgetMissedIncomeBanner summary={data.missedIncomeSummary} />

          <MetricStrip items={data.summaryMetrics} columns={5} variant="separated" />

          <BudgetMonthInsightsSection
            year={data.selectedYear}
            month={data.selectedMonth}
            walletId={data.activeWalletId}
            aiOverspend={data.aiOverspend}
          />

          {!data.isLoading ? (
            <>
              <div
                className={
                  insights.subscriptions.items.length > 0
                    ? 'grid grid-cols-1 lg:grid-cols-2 gap-4 items-start'
                    : undefined
                }
              >
                <BudgetFixedVariablePanel split={insights.split} />
                <BudgetSubscriptionsPanel summary={insights.subscriptions} />
              </div>
              <BudgetFrameSuggestionsPanel suggestions={insights.frameSuggestions} />
              <BudgetLiquidityPanel calendar={insights.liquidity} />
            </>
          ) : null}

          {!data.isLoading ? (
            <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6">
              <div className="flex flex-col gap-6">
                <BudgetCategorySummary
                  categoryData={data.categoryData}
                  totalProjectedExpense={data.totalProjectedExpense}
                  categoryColor={data.categoryColor}
                />
                <BudgetUpcomingDuesPanel items={insights.upcoming} today={todayDate()} />
              </div>

              <div className="flex flex-col gap-5 sm:gap-7">
                <BudgetTransactionFeed
                  {...feedCommon}
                  items={data.incomes}
                  title="Bevételek"
                  type="income"
                />
                {data.reserves.length > 0 ? (
                  <BudgetTransactionFeed
                    {...feedCommon}
                    items={data.reserves}
                    title="Tartalékok"
                    type="expense"
                  />
                ) : null}
                <BudgetTransactionFeed
                  {...feedCommon}
                  items={data.expenses}
                  title="Kiadások"
                  type="expense"
                  includeBills
                />
              </div>
            </div>
          ) : (
            <BudgetPageGridSkeleton />
          )}
        </>
      ) : yearData.loading ? (
        <ModulePageSkeleton />
      ) : (
        <>
          <MetricStrip items={yearData.yearMetrics} columns={4} variant="separated" />
          <BudgetYearTab
            selectedYear={yearData.selectedYear}
            previousYear={yearData.previousYear}
            snapshot={yearData.snapshot}
            insights={yearData.yearInsights}
            showDebts={yearData.canUseDebts}
            showSavings={yearData.canUseSavings}
            categoryColor={data.categoryColor}
          />
        </>
      )}

      <BudgetTransactionModal
        open={txModal !== null}
        target={txModal}
        categories={data.categories}
        onClose={() => setTxModal(null)}
        onSaved={handleTxSaved}
      />

      <BudgetLedgerModal
        open={ledgerModal !== null}
        target={ledgerModal}
        ledgerItems={ledgerItems}
        selectedYear={data.selectedYear}
        selectedMonth={data.selectedMonth}
        activeWalletId={data.activeWalletId}
        onClose={() => setLedgerModal(null)}
        onSaved={handleLedgerSaved}
        requestDelete={requestDelete}
      />

      <ConfirmDeleteModal />
    </div>
  );
}
