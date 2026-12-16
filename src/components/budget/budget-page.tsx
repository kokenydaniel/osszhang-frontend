'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { HeroCard, PageHeader, MetricStrip, SegmentedControl, ModulePageSkeleton } from '@/components/design';
import { BarChart3, CalendarDays, Camera, Copy, Plus, Sparkles } from 'lucide-react';
import { useBudgetYearData } from '@/hooks/useBudgetYearData';
import { BudgetYearTab } from './budget-year-tab';
import { WalletSwitcherContainer as WalletSwitcher } from '@/components/layout/wallet-switcher-container';
import { useBudgetPageData } from '@/hooks/useBudgetPageData';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useConfirmDelete } from '@/hooks/useConfirmDelete';
import { useAsyncAction, usePendingIds } from '@/hooks/useAsyncAction';
import { budgetClient, debtsClient, insuranceClient, rentalClient, utilitiesClient, walletClient } from '@/lib/api-client';
import { parseDebtInstallmentId, parseDebtPaymentId } from '@/helpers/debt-budget';
import {
  buildCreateDebtPaymentPayload,
  buildUpdatePaymentPaidAtPayload,
  findInstallmentPaymentsForPeriod,
} from '@/helpers/debt-installment-payments';
import {
  debtFromPaymentResult,
  paymentResultErrorMessage,
  type DebtPaymentResult,
} from '@/lib/api-client/clients/debts-client';
import { compareRecordedIdDesc, isExternallyManagedBudgetRow } from '@/helpers/budget-feed';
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
  buildCategoryFrameHistoryMonth,
  computeSubscriptions,
  suggestCategoryFrames,
} from '@/calculations/budget-insights';
import type { CashTransaction, UtilityBill } from '@/types';
import { useUtilitiesStore } from '@/stores/utilitiesStore';
import { UtilitiesBillModal } from '@/components/utilities/bill-modal/bill-modal';
import { utilitiesCalculations } from '@/calculations/utilities';
import { canUseFeature } from '@/helpers/check-access';
import { BudgetBalancePanel } from './budget-balance-panel';
import { resolveEffectiveBalance } from '@/calculations/bank-sync';
import type { BankSyncStatus } from '@/types/bank';
import { BudgetMissedIncomeBanner } from './budget-missed-income-banner';
import { BudgetCategorySummary } from './budget-category-summary';
import { buildMoneyExplanation } from './budget-money-explanation';
import { BudgetTransactionFeed } from './budget-transaction-feed';
import {
  BudgetTransactionModal,
  type BudgetTxModalTarget,
} from './budget-transaction-modal';
import { BudgetLedgerModal, type BudgetLedgerModalTarget } from './budget-ledger-modal';
import { BudgetAiReceiptModal } from './budget-ai-receipt-modal';
import { TierGatedButton } from '@/components/subscription/TierGatedButton';
import { BudgetPageGridSkeleton } from './budget-page-skeleton';
import {
  BudgetFixedVariablePanel,
  BudgetFrameSuggestionsPanel,
  BudgetLiquidityPanel,
  BudgetMovementsPanel,
  BudgetPlannedPaidStrip,
  BudgetSubscriptionsPanel,
  BudgetUpcomingDuesPanel,
  type UpcomingDueItem,
} from './budget-design-panels';

/**
 * "Még elkölthető" (hero) and "Marad" (KPI) are the same figure:
 * balance - still-payable expenses - all reserves of the month
 * (computeStillSpendable === budgetCashflow.disposableRemaining).
 * Both labels use this exact wording so they cannot drift apart.
 */
const REMAINING_FORMULA = 'Egyenleg − még fizetendő kiadás − tartalékok';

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
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [editingBill, setEditingBill] = useState<UtilityBill | null>(null);
  const [activeView, setActiveView] = useState<'month' | 'year'>('month');
  const [previousMonths, setPreviousMonths] = useState<{ key: string; months: Array<{ yearMonth: string; transactions: CashTransaction[] }> }>({ key: '', months: [] });

  const manualBalanceNum = Number(manualBalanceInput) || 0;
  // Bank sync: status is lifted from the balance panel. Until it loads
  // (or when disconnected/expired/overridden) the manual balance feeds every
  // calculation exactly as before; connected + no override = bank balance.
  const [bankStatus, setBankStatus] = useState<BankSyncStatus | null>(null);
  const effectiveBalanceNum = resolveEffectiveBalance({
    status: bankStatus?.status ?? null,
    bankBalance: bankStatus?.connection?.bankBalance ?? null,
    manualBalance: manualBalanceNum,
    manualOverride: bankStatus?.connection?.manualOverride ?? false,
  }).amount;
  const exchangeRates = useExchangeRatesStore((s) => s.rates);
  const data = useBudgetPageData(effectiveBalanceNum);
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
    () =>
      ledgerModal
        ? (data.transactions.find((t) => String(t.id) === String(ledgerModal.txId))?.subItems ??
          data.goalBudgetRows.find((t) => String(t.id) === String(ledgerModal.txId))?.subItems ??
          data.getLedgerItems(ledgerModal.txId))
        : undefined,
    [data, ledgerModal],
  );

  // Previous three complete months (same wallet) only for the frame-learning
  // suggestion; the store itself holds just the selected month.
  useEffect(() => {
    if (activeView !== 'month' || data.activeWalletId === null) return;
    let cancelled = false;
    const periods = [3, 2, 1].map((back) => {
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
        months: results.map((res, i) => ({
          yearMonth: `${periods[i].year}-${String(periods[i].month).padStart(2, '0')}`,
          transactions: res && res[0] === StatusCodes.Http200 ? res[1].transactions : [],
        })),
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
      balance: effectiveBalanceNum,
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
      balance: effectiveBalanceNum,
      expectedIncomeRemaining: totals.income?.stillExpected ?? 0,
    });
    const split = computeFixedVariableSplit({ ...input, income: data.totalProjectedIncome });
    const liquidity = computeLiquidityCalendar({
      ...input,
      balance: effectiveBalanceNum,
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

    const envelopeCategories = [
      ...new Set(
        data.expenses
          .filter((t) => t.type === 'expense' && t.isBudget && !t.isReserve)
          .map((t) => t.category),
      ),
    ];
    const historyReady =
      previousMonths.key === `${data.activeWalletId}-${data.selectedYear}-${data.selectedMonth}`;
    const frameSuggestions = historyReady
      ? suggestCategoryFrames(
          envelopeCategories.map((category) => ({
            category,
            currentFrame: data.expenses
              .filter((t) => t.type === 'expense' && t.isBudget && !t.isReserve && t.category === category)
              .reduce((sum, t) => sum + toHuf(t.amount, t.currency, exchangeRates), 0),
            // Last 3 COMPLETE months only; current partial month excluded.
            history: previousMonths.months.map((m) =>
              buildCategoryFrameHistoryMonth({
                transactions: m.transactions,
                category,
                yearMonth: m.yearMonth,
                exchangeRates,
              }),
            ),
          })),
        )
      : [];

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
  }, [data, exchangeRates, effectiveBalanceNum, previousMonths]);

  // Rezsi rows in the feed edit through the same utilities modal/client as
  // the Rezsi page; split mode also asks who paid (dynamic labels only).
  const utilitySplitEnabled =
    (data.user?.household?.utility_split_enabled ?? false) &&
    canUseFeature(data.user, 'utility_split');
  const utilityLabels = utilitiesCalculations.resolveSplitLabels(data.user);

  async function updateBillPayment(
    bill: UtilityBill,
    patch: { paidDate: string | null; paidBy: UtilityBill['paidBy'] },
  ) {
    if (!canEditHousehold(data.user)) return;
    const previous = bill;
    useUtilitiesStore.getState().patchBill(bill.id, {
      ...bill,
      paidDate: patch.paidDate,
      ...(utilitySplitEnabled ? { paidBy: patch.paidBy } : {}),
    });
    try {
      const res = await utilitiesClient.update(
        bill.id,
        utilitySplitEnabled
          ? { paidDate: patch.paidDate, paidBy: patch.paidBy }
          : { paidDate: patch.paidDate },
      );
      if (!res || res[0] !== StatusCodes.Http200) throw new Error();
      useUtilitiesStore.getState().patchBill(bill.id, res[1]);
      if (patch.paidDate) addNotification('Rezsi tétel kifizetve.', 'success');
    } catch {
      useUtilitiesStore.getState().patchBill(bill.id, previous);
      addNotification('A rezsi tétel állapota nem menthető.', 'error');
    }
  }

  async function deleteBill(bill: UtilityBill) {
    if (!canEditHousehold(data.user)) return;
    try {
      const res = await utilitiesClient.delete(bill.id);
      if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http204)) {
        throw new Error();
      }
      useUtilitiesStore.getState().removeBill(bill.id);
      addNotification('Rezsi tétel törölve.', 'success');
    } catch {
      addNotification('A rezsi tétel törlése nem sikerült.', 'error');
    }
  }

  const feedCommon = {
    categories: data.categories,
    monthlyBills: data.monthlyBills,
    getBillPortion: data.getBillPortion,
    today: todayDate(),
    isReader: data.isReader || !canEditHousehold(data.user),
    categoryColor: data.categoryColor,
    exchangeRates,
    onEdit: (tx: CashTransaction) => {
      if (!canEditHousehold(data.user)) return;
      setTxModal({ mode: 'edit', transaction: tx });
    },
    onOpenLedger: (txId: number | string, entryId?: number) => {
      if (!canEditHousehold(data.user)) return;
      setLedgerModal({
        txId,
        isGoal: false,
        goalTitle: '',
        defaultAmount: '',
        defaultReason: '',
        editEntryId: entryId,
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
    onDeleteLedgerEntry: async (txId: number | string, entryId: number) => {
      if (!canEditHousehold(data.user)) return;
      const res = await budgetClient.deleteItem(txId, entryId);
      if (!res || res[0] !== StatusCodes.Http200) {
        addNotification('A költés törlése nem sikerült.', 'error');
        return;
      }
      data.setTransactions(
        data.transactions.map((t) => (String(t.id) === String(res[1].id) ? res[1] : t)),
      );
      addNotification('Költés törölve.', 'success');
    },
    onUpdateTransaction: updateTransaction,
    onDeleteTransaction: deleteTransaction,
    onEditBill: (bill: UtilityBill) => {
      if (!canEditHousehold(data.user)) return;
      setEditingBill(bill);
    },
    onUpdateBill: updateBillPayment,
    onDeleteBill: deleteBill,
    billPayerOptions: utilitySplitEnabled
      ? [
          { value: 'household' as const, label: utilityLabels.householdPayerLabel },
          { value: 'partner' as const, label: utilityLabels.partnerPayerLabel },
        ]
      : null,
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
          data.transactions.map((t) => (String(t.id) === String(saved.id) ? saved : t)),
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
          data.goalBudgetRows.map((row) => (String(row.id) === String(updated.id) ? updated : row)),
        );
        addNotification('Befizetés rögzítve.', 'success');
      } else {
        data.setTransactions(
          data.transactions.map((t) => (String(t.id) === String(updated.id) ? updated : t)),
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
    if (!canEditHousehold(data.user)) return;
    // Debt rows are one recorded payment, not a separate budget item:
    // marking paid creates/patches that payment, unmarking deletes only
    // the installment, and an extra row's date edits the same record.
    const extraPayment = parseDebtPaymentId(id);
    if (extraPayment) {
      const debt = data.debts.find((d) => d.id === extraPayment.debtId);
      const payment = debt?.installmentPayments?.find(
        (row) => row.id === extraPayment.paymentId,
      );
      if (!debt || !payment) return;
      const result: DebtPaymentResult = patch.paidDate
        ? await debtsClient.updatePayment(
            debt.id,
            extraPayment.paymentId,
            buildUpdatePaymentPaidAtPayload(debt, payment, patch.paidDate),
          )
        : await debtsClient.deletePayment(debt.id, extraPayment.paymentId);
      const updated = debtFromPaymentResult(result);
      if (!updated) {
        addNotification(paymentResultErrorMessage(result), 'error');
        return;
      }
      useDebtsStore.getState().patchDebt(debt.id, updated);
      addNotification(
        patch.paidDate ? 'Előtörlesztés dátuma frissítve.' : 'Előtörlesztés törölve.',
        'success',
      );
      return;
    }

    const installment = parseDebtInstallmentId(id);
    if (installment) {
      const debt = data.debts.find((d) => d.id === installment.debtId);
      if (!debt) return;
      const existing =
        findInstallmentPaymentsForPeriod(debt, installment.year, installment.month).find(
          (row) =>
            installment.paymentId === null || row.id === installment.paymentId,
        ) ?? null;
      let result: DebtPaymentResult;
      if (patch.paidDate) {
        if (existing?.id != null) {
          result = await debtsClient.updatePayment(
            debt.id,
            existing.id,
            buildUpdatePaymentPaidAtPayload(debt, existing, patch.paidDate),
          );
        } else if (existing) {
          addNotification(
            'Ez a régi befizetés még nem szerkeszthető itt, mert nincs azonosítója.',
            'error',
          );
          return;
        } else {
          const row = data.expenses.find((tx) => String(tx.id) === String(id));
          const amount = Math.abs(Number(row?.amount ?? debt.minimumPayment) || 0);
          if (amount <= 0) {
            addNotification('A részlet összege hiányzik a tartozásnál.', 'error');
            return;
          }
          result = await debtsClient.createPayment(
            debt.id,
            buildCreateDebtPaymentPayload({
              debt,
              year: installment.year,
              month: installment.month,
              paidAt: patch.paidDate,
              amount,
              kind: 'installment',
            }),
          );
        }
      } else {
        if (!existing) return;
        if (existing.id == null) {
          addNotification(
            'Ez a régi befizetés még nem törölhető itt, mert nincs azonosítója.',
            'error',
          );
          return;
        }
        result = await debtsClient.deletePayment(debt.id, existing.id);
      }
      const updated = debtFromPaymentResult(result);
      if (!updated) {
        addNotification(paymentResultErrorMessage(result), 'error');
        return;
      }
      useDebtsStore.getState().patchDebt(debt.id, updated);
      if (patch.paidDate) {
        addNotification('Tartozás részlet kifizetve.', 'success');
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

    const numericId =
      typeof id === 'number' ? id : /^\d+$/.test(id) ? Number(id) : null;
    if (numericId === null) return;

    const previous = budgetStore
      .getState()
      .transactions.find((t) => String(t.id) === String(id));
    if (!previous) return;

    const optimistic: CashTransaction = { ...previous, ...patch };
    const replaceTx = (next: CashTransaction) =>
      data.setTransactions(
        budgetStore
          .getState()
          .transactions.map((t) => (String(t.id) === String(id) ? next : t)),
      );
    replaceTx(optimistic);

    try {
      const res = await budgetClient.update(numericId, patch);
      if (!res || res[0] !== StatusCodes.Http200) throw new Error();
      replaceTx(res[1]);
      if (res[1].type === 'income' || patch.paidDate !== undefined) {
        void data.refreshMissedIncome();
      }
    } catch {
      replaceTx(previous);
      addNotification('A tétel frissítése nem sikerült.', 'error');
    }
  }

  async function deleteTransaction(id: number | string) {
    if (!canEditHousehold(data.user)) return;
    // An extra prepayment row deletes the one payment record itself.
    const extraPayment = parseDebtPaymentId(id);
    if (extraPayment) {
      const result = await debtsClient.deletePayment(
        extraPayment.debtId,
        extraPayment.paymentId,
      );
      const updated = debtFromPaymentResult(result);
      if (!updated) {
        addNotification(paymentResultErrorMessage(result), 'error');
        return;
      }
      useDebtsStore.getState().patchDebt(extraPayment.debtId, updated);
      addNotification('Előtörlesztés törölve.', 'success');
      return;
    }
    const installment = parseDebtInstallmentId(id);
    if (installment) {
      const debt = data.debts.find((d) => d.id === installment.debtId);
      const existing = debt
        ? findInstallmentPaymentsForPeriod(debt, installment.year, installment.month).find(
            (row) =>
              installment.paymentId === null || row.id === installment.paymentId,
          )
        : undefined;
      if (!debt || !existing || existing.id == null) {
        addNotification(
          'A tervezett részlet nem törölhető innen — a szinkront a Tartozások oldalon kapcsolhatod ki.',
          'error',
        );
        return;
      }
      const result = await debtsClient.deletePayment(debt.id, existing.id);
      const updated = debtFromPaymentResult(result);
      if (!updated) {
        addNotification(paymentResultErrorMessage(result), 'error');
        return;
      }
      useDebtsStore.getState().patchDebt(debt.id, updated);
      addNotification('Tartozás részlet befizetése törölve.', 'success');
      return;
    }
    if (isExternallyManagedBudgetRow(id)) {
      addNotification(
        'A szinkronizált díjat a Biztosítások vagy Tartozások modulban kezeld — a költségvetésből nem törölhető.',
        'error',
      );
      return;
    }
    const numericId =
      typeof id === 'number' ? id : /^\d+$/.test(id) ? Number(id) : null;
    if (numericId === null) return;

    try {
      const tx = data.transactions.find((t) => String(t.id) === String(id));
      const res = await budgetClient.delete(numericId);
      if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http204)) {
        throw new Error();
      }
      const wasIncome = tx?.type === 'income' && !tx?.isReserve;
      data.setTransactions(data.transactions.filter((t) => String(t.id) !== String(id)));
      if (wasIncome) void data.refreshMissedIncome();
      addNotification('Tétel törölve.', 'success');
      if (tx?.category === 'Rezsi elszámolás') {
        void useAuthStore.getState().fetchMe();
      }
    } catch {
      addNotification('A tétel törlése nem sikerült.', 'error');
    }
  }

  const savingsRate = data.totalProjectedIncome > 0
    ? Math.round((insights.reservesTotal / data.totalProjectedIncome) * 100) : null;
  const nowrapAmount = (amount: number) => (
    <span className="whitespace-nowrap tabular-nums">{formatHUF(amount)}</span>
  );
  const overdueKpi = {
    label: 'Lejárt',
    value: nowrapAmount(data.budgetCashflow.overdueTotal),
    hint: `${insights.upcoming.filter((i) => i.overdue).length} tétel`,
    tone: data.budgetCashflow.overdueTotal > 0 ? ('danger' as const) : ('default' as const),
    // A 0 Ft overdue stat is noise on mobile; a real one leads.
    className: data.budgetCashflow.overdueTotal > 0 ? undefined : 'max-sm:hidden',
  };
  const kpiMetrics = [
    ...(data.budgetCashflow.overdueTotal > 0 ? [overdueKpi] : []),
    { label: 'Fizetendő', value: nowrapAmount(insights.totals.stillExpected), hint: `${insights.upcoming.length} tétel hátra` },
    // "Marad" is the hero figure verbatim: demoted on mobile.
    { label: 'Marad', value: nowrapAmount(insights.stillSpendable.amount), hint: 'egyenleg − fizetendők − tartalékok', className: 'max-sm:hidden' },
    ...(data.budgetCashflow.overdueTotal > 0 ? [] : [overdueKpi]),
    { label: 'Befolyt bevétel', value: nowrapAmount(data.totalIncomeReceived), hint: `várható még ${formatHUF(insights.totals.income?.stillExpected ?? 0)}` },
    { label: 'Megtakarítási arány', value: <span className="whitespace-nowrap tabular-nums">{savingsRate === null ? '—' : `${savingsRate}%`}</span>, hint: `${formatHUF(Math.round(insights.reservesTotal))} a ${formatHUF(data.totalProjectedIncome)} bevételből` },
    // Formerly hidden under "További mutatók" (removed): its one unique
    // figure lives in the KPI row now, derivation in the hint.
    ...data.summaryMetrics,
  ];
  const movements = [
    ...data.incomes.filter((t) => t.paidDate).map((t) => ({ id: `inc-${t.id}`, date: t.paidDate!.slice(0, 10), label: t.description, detail: 'bevétel · mozgás', amount: Math.round(toHuf(Math.abs(t.amount), t.currency, exchangeRates)) })),
    ...data.reserves.filter((t) => t.paidDate).map((t) => ({ id: `res-${t.id}`, date: t.paidDate!.slice(0, 10), label: t.description, detail: 'átvezetés · mozgás', amount: -Math.round(toHuf(Math.abs(t.amount), t.currency, exchangeRates)) })),
    ...data.expenses.flatMap((t) => [
      ...(t.paidDate && !t.isBudget ? [{ id: `exp-${t.id}`, date: t.paidDate.slice(0, 10), label: t.description, detail: `${t.category} · kifizetve`, amount: -Math.round(toHuf(Math.abs(t.amount), t.currency, exchangeRates)) }] : []),
      ...(t.subItems ?? []).map((e) => ({ id: `led-${t.id}-${e.id}`, date: e.date.slice(0, 10), label: e.reason, detail: `${t.category} · költésnapló`, amount: Math.round(budgetCalculations.ledgerMovementAmount(t, e.amount, exchangeRates)) })),
    ]),
    ...data.monthlyBills.filter((b) => b.paidDate).map((b) => ({ id: `bill-${b.id}`, date: b.paidDate!.slice(0, 10), label: b.type, detail: 'Rezsi · kifizetve', amount: -Math.round(data.getBillPaidPortion(b)) })),
  ].sort((a, b) => b.date.localeCompare(a.date) || compareRecordedIdDesc(a.id, b.id));
  const monthName = ['január','február','március','április','május','június','július','augusztus','szeptember','október','november','december'][data.selectedMonth - 1];
  const isCurrentMonth =
    todayDate().slice(0, 7) ===
    `${data.selectedYear}-${String(data.selectedMonth).padStart(2, '0')}`;
  const moneyExplanation = buildMoneyExplanation({
    currentBalance: effectiveBalanceNum,
    incomes: data.incomes,
    expenses: data.expenses,
    reserves: data.reserves,
    bills: data.monthlyBills,
    getBillPaidPortion: data.getBillPaidPortion,
    stillPayable: insights.totals.stillExpected,
    reservesTotal: insights.reservesTotal,
    exchangeRates,
  });

  const clonePreviousMonth = () => {
    if (!canEditHousehold(data.user)) return;
    if (data.activeWalletId === null) return;
    void runClone(async () => {
      await budgetClient.cloneMonth(data.selectedMonth, data.selectedYear, data.activeWalletId!);
      await data.refresh();
      addNotification('Előző hónap másolva.', 'success');
    });
  };

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1320px] flex-col gap-4 max-sm:gap-3">
      <PageHeader
        breadcrumbs={[{ label: 'Pénzügyek / Költségvetés' }]}
        title="Költségvetés"
        description="Mi van ebben a hónapban, mennyi maradt, mit kell fizetni"
        actions={
          <SegmentedControl
            layoutId="budget-view-tabs" equalWidth nowrap className="w-full max-w-full overflow-x-auto sm:w-auto"
            value={activeView} onChange={(value) => setActiveView(value as 'month' | 'year')}
            options={[
              { value: 'month', label: 'Aktuális hónap', icon: CalendarDays },
              { value: 'year', label: 'Éves nézet', icon: BarChart3 },
            ]}
          />
        }
      />
      {activeView === 'month' ? (
        <div className="grid grid-cols-2 items-stretch gap-2.5 max-sm:gap-2 sm:flex sm:flex-wrap sm:items-center">
          {!data.isReader && canEditHousehold(data.user) ? (
            <>
              <TierGatedButton feature="ai" featureLabel="AI nyugta beolvasása" variant="outline"
                disabled={data.isLoading} onClick={() => setReceiptModalOpen(true)}
                className="min-h-11 min-w-0 w-full max-sm:order-2 sm:w-auto"
                aria-label="Nyugta fotózása és AI beolvasása">
                <Camera size={16} /> Nyugta fotózása
              </TierGatedButton>
              <Button variant="outline" loading={cloning} disabled={data.isLoading} onClick={clonePreviousMonth}
                className="min-h-11 min-w-0 w-full max-sm:order-3 sm:w-auto"
                aria-label="Előző hónap tételeinek másolása az aktuális hónapba">
                {!cloning && <Copy size={16} />} {cloning ? 'Másolás…' : 'Előző hónap másolása'}
              </Button>
              <Button disabled={data.isLoading} className="min-h-11 min-w-0 w-full max-sm:order-1 max-sm:col-span-2 sm:w-auto"
                onClick={() => setTxModal({ mode: 'create', defaultType: 'expense' })}>
                <Plus size={16} /> Új tétel
              </Button>
            </>
          ) : null}
          <div className="col-span-2 min-w-0 [&_button]:min-h-11 [&_button]:w-full max-sm:order-4 max-sm:col-span-1 sm:col-span-1 sm:[&_button]:w-auto">
            <WalletSwitcher />
          </div>
          <details className="col-span-2 min-w-0 text-[13px] text-[#5A6B84] max-sm:order-5 sm:col-span-1">
            <summary className="flex min-h-11 cursor-pointer items-center font-bold text-[#125E9F]">Pénznemekről</summary>
            <p>Külföldi pénznemű tétel eredetiben látszik, az összesítők forintra számolnak élő árfolyamon.</p>
          </details>
        </div>
      ) : null}

      {activeView === 'month' ? (
        data.isLoading ? <BudgetPageGridSkeleton /> : (
        <div className="flex min-w-0 flex-col gap-4 max-sm:gap-3">
          {/* Design: hero grid 1.4fr/1fr */}
          <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] max-sm:gap-3">
            <HeroCard
              label="Még elkölthető ebben a hónapban"
              value={formatHUF(insights.stillSpendable.amount)}
              negative={insights.stillSpendable.isNegative}
              hint={`${REMAINING_FORMULA}${insights.daily.dailyAmount !== null ? ` · napi kb. ${formatHUF(insights.daily.dailyAmount)} a hónap végéig (${insights.daily.daysRemaining} nap)` : ''}`}
            >
              <div className="mb-1.5 mt-2.5 h-2.5 overflow-hidden rounded-full bg-white/30 max-sm:mt-2 max-sm:h-2">
                <i className="block h-full rounded-full bg-white" style={{ width: `${insights.totals.planned > 0 ? Math.min(100, (insights.totals.paid / insights.totals.planned) * 100) : 0}%` }} />
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-[13px] max-sm:gap-2 max-sm:text-xs sm:flex sm:flex-wrap sm:justify-between">
                <span className="min-w-0 truncate">Kifizetve<span className="max-sm:hidden"> eddig</span>: <span className="whitespace-nowrap tabular-nums">{formatHUF(insights.totals.paid)}</span></span>
                <span className="min-w-0 truncate text-right sm:text-left">Tervezett<span className="max-sm:hidden"> kiadás</span>: <span className="whitespace-nowrap tabular-nums">{formatHUF(insights.totals.planned)}</span></span>
              </div>
              {insights.forecast ? (
                <>
                  <div className="mt-3 flex flex-row items-baseline justify-between gap-x-2.5 border-t border-white/35 pt-3 text-[13px] max-sm:mt-2 max-sm:pt-2 sm:flex-wrap">
                    <span className="min-w-0 flex-1 truncate sm:whitespace-normal">Várható hónap végi marad<span className="max-sm:hidden"> jelenlegi ütemmel</span></span>
                    <b className="shrink-0 whitespace-nowrap tabular-nums">{insights.forecast.projectedMonthEndBalance !== null ? formatHUF(insights.forecast.projectedMonthEndBalance) : '—'}</b>
                  </div>
                  <div className="mt-0.5 text-[13px] text-[#D6E6F5] max-sm:hidden">
                    {insights.forecast.projectedOverPlanned > 0
                      ? `A kiadás várható túllépése miatt kb. ${formatHUF(insights.forecast.projectedOverPlanned)} összeggel kevesebb a tervezettnél.`
                      : 'A kiadás a tervezeten belül alakulhat.'}
                  </div>
                </>
              ) : insights.stillSpendable.isNegative ? (
                <div className="mt-3 border-t border-white/35 pt-3 text-[13px]">Az egyenleg {formatHUF(insights.stillSpendable.shortfall)} összeggel nem fedezi a még fizetendő kiadásokat és tartalékokat.</div>
              ) : null}
            </HeroCard>
            {!isImpersonating() ? (
              <BudgetBalancePanel
                manualBalance={manualBalanceInput}
                onManualBalanceChange={(v) => { setManualBalanceInput(v); setBalanceSaved(false); }}
                balanceSaving={balanceSaving} balanceSaved={balanceSaved}
                onSave={() => void handleManualBalanceSave()} isReader={data.isReader || !canEditHousehold(data.user)}
                explanation={isCurrentMonth ? moneyExplanation : null} monthLabel={monthName}
                bankStatus={bankStatus} onBankStatusChange={setBankStatus}
              />
            ) : null}
          </div>

          {insights.forecast && insights.forecast.projectedOverPlanned > 0 ? (
            <div className="flex items-start gap-3 rounded-2xl border border-[#F2DCAE] bg-[#FDF0DC] px-4 py-3.5 max-sm:hidden">
              <span className="inline-flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[11px] bg-[#FDF0DC] text-[#9A5F04]"><Sparkles size={18} /></span>
              <div>
                <b>Elemzés: a kiadás a jelenlegi ütemmel {formatHUF(insights.forecast.projectedOverPlanned)} összeggel a tervezett fölé mehet.</b>
                <div className="text-[13px] text-[#5A6B84]">Napi kb. {insights.daily.dailyAmount !== null ? formatHUF(insights.daily.dailyAmount) : '—'} fér bele a még elkölthető keretbe a hónap végéig.</div>
              </div>
            </div>
          ) : null}
          <BudgetMissedIncomeBanner summary={data.missedIncomeSummary} />

          <BudgetPlannedPaidStrip totals={insights.totals} />
          <MetricStrip items={kpiMetrics} columns={6} variant="separated" gridClassName="grid-cols-2 min-[900px]:grid-cols-3 xl:grid-cols-6" />

          {/* Design: grid 1.65fr/1fr, main left, sidebar right */}
          <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)] max-sm:gap-3">
            <div className="flex min-w-0 flex-col gap-4 max-sm:gap-3">
              <BudgetTransactionFeed {...feedCommon} items={data.incomes} title="Bevételek" subtitle="Befolyt és várható bevételek ebben a hónapban." type="income" />
              {data.reserves.length > 0 ? (
                <BudgetTransactionFeed {...feedCommon} items={data.reserves} title="Tartalékok" subtitle="Félretétel átvezetés: nem kiadás, a vagyon megmarad, csak áthelyeződik." type="expense" />
              ) : null}
              <BudgetTransactionFeed {...feedCommon} items={data.expenses} title="Kiadások kategóriánként"
                subtitle="Minden kategória összecsukható: kategóriaösszeg, keret, kifizetett és még fizetendő rész, alatta minden tétel dátummal és státusszal. A rezsi, tartozás és biztosítás tételek a saját moduljukból jönnek, de csak egyszer számolódnak."
                type="expense" includeBills />
              <BudgetMovementsPanel items={movements} />
            </div>
            <aside className="flex min-w-0 flex-col gap-4 max-sm:gap-3">
              <BudgetCategorySummary categoryData={data.categoryData} totalProjectedExpense={data.totalProjectedExpense} categoryColor={data.categoryColor} />
              <BudgetUpcomingDuesPanel items={insights.upcoming} today={todayDate()} />
              <BudgetFixedVariablePanel split={insights.split} />
              {insights.frameSuggestions.length > 0 ? <BudgetFrameSuggestionsPanel suggestions={insights.frameSuggestions} /> : null}
              <BudgetLiquidityPanel calendar={insights.liquidity} monthLabel={monthName} />
              {insights.subscriptions.items.length > 0 ? <BudgetSubscriptionsPanel summary={insights.subscriptions} /> : null}
            </aside>
          </div>
        </div>
        )
      ) : yearData.loading ? (
        <ModulePageSkeleton />
      ) : (
        <>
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
        isReader={data.isReader || !canEditHousehold(data.user)}
        onClose={() => setTxModal(null)}
        onSaved={handleTxSaved}
        onDelete={(tx) => {
          if (!canEditHousehold(data.user)) return;
          requestDelete({
            title: tx.isBudget ? 'Keret törlése' : 'Tétel törlése',
            message: tx.isBudget
              ? `Törlöd a „${tx.description}" keretet a költésnaplójával és a csatolt nyugtaképekkel együtt? Ezt nem lehet visszavonni.`
              : `Törlöd a „${tx.description}" tételt a csatolt fájlokkal együtt? Ezt nem lehet visszavonni.`,
            onConfirm: async () => {
              await deleteTransaction(tx.id);
              setTxModal(null);
            },
          });
        }}
      />

      <BudgetLedgerModal
        open={ledgerModal !== null}
        target={ledgerModal}
        ledgerItems={ledgerItems}
        selectedYear={data.selectedYear}
        selectedMonth={data.selectedMonth}
        activeWalletId={data.activeWalletId}
        isReader={data.isReader || !canEditHousehold(data.user)}
        onClose={() => setLedgerModal(null)}
        onSaved={handleLedgerSaved}
        requestDelete={requestDelete}
      />

      <BudgetAiReceiptModal
        open={receiptModalOpen && !data.isReader && canEditHousehold(data.user)}
        onClose={() => setReceiptModalOpen(false)}
        categories={data.categories}
        frames={data.expenses.filter(
          (t) => t.isBudget && !t.isSavingsGoal && /^\d+$/.test(String(t.id)),
        )}
        exchangeRates={exchangeRates}
        activeWalletId={data.activeWalletId}
        onSaved={(saved) => {
          const exists = data.transactions.some((t) => String(t.id) === String(saved.id));
          data.setTransactions(
            exists
              ? data.transactions.map((t) => (String(t.id) === String(saved.id) ? saved : t))
              : [...data.transactions, saved],
          );
        }}
      />

      <UtilitiesBillModal
        open={editingBill !== null}
        editingBill={editingBill}
        onClose={() => setEditingBill(null)}
        onSaved={(bill) => {
          useUtilitiesStore.getState().patchBill(bill.id, bill);
          setEditingBill(null);
        }}
      />

      <ConfirmDeleteModal />
    </div>
  );
}
