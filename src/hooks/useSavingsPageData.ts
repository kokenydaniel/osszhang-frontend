'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useSavingsStore } from '@/stores/savingsStore';
import { isStoreLoading } from '@/utils/loadable-status';
import { savingsClient, investmentsClient } from '@/lib/api-client';
import { StatusCodes } from '@/types/api';
import { savingsCalculations } from '@/calculations/savings';
import { toHuf } from '@/utils/money';
import { resolveSavingsSettings } from '@/settings/savings';
import { useAuthStore } from '@/stores/useAuthStore';
import { useWalletStore } from '@/stores/useWalletStore';
import { usePeriodStore } from '@/stores/usePeriodStore';
import { useExchangeRatesStore } from '@/stores/useExchangeRatesStore';
import { formatCurrency } from '@/utils';
import { isHouseholdReader } from '@/utils/household-role';
import { isSavingsGoalTransaction, type CreateSavingsPayload, type Investment, type SavingsAccount, type UtilityBill } from '@/types';
import { useBudgetStore } from '@/stores/budgetStore';
import { useUtilitiesStore } from '@/stores/utilitiesStore';
import { useDebtsStore } from '@/stores/debtsStore';
import { useInsuranceStore } from '@/stores/insuranceStore';
import { computeFixedVariableSplit } from '@/calculations/budget-insights';
import { dedupeDebtInstallmentExpenses } from '@/calculations/budget';
import { utilitiesCalculations } from '@/calculations/utilities';
import { computeEmergencyFund } from '@/calculations/net-worth';
import { computeNamedEmergencyReserve } from '@/calculations/savings-insights';
import { canUseModuleWithTier, type ModuleId } from '@/helpers/module-access';
import { canUseFeature } from '@/helpers/check-access';
import { resolveDebtsSettings } from '@/settings/debts';
import { resolveInsuranceSettings } from '@/settings/insurance';
import { useDebtBudgetInstallments } from '@/hooks/useDebtBudgetInstallments';
import { useInsuranceBudgetPremiums } from '@/hooks/useInsuranceBudgetPremiums';
import { LoadableStatus } from '@/utils/loadable-status';
import { fetchExchangeRates } from '@/utils/exchange-rates';

export function useSavingsPageData() {
  const activeWalletId = useWalletStore((s) => s.activeWalletId);
  const { user } = useAuthStore();
  const { selectedMonth, selectedYear } = usePeriodStore();
  const exchangeRates = useExchangeRatesStore((s) => s.rates);
  const setExchangeRates = useExchangeRatesStore((s) => s.setRates);

  const savings = useSavingsStore((s) => s.savings);
  const investments = useSavingsStore((s) => s.investments);
  const status = useSavingsStore((s) => s.status);
  const setSavings = useSavingsStore((s) => s.setSavings);
  const setInvestments = useSavingsStore((s) => s.setInvestments);
  const loading = isStoreLoading(status);

  // Monthly fixed costs for the emergency-months KPI come from the same
  // budget composition the dashboard uses (budget rows + utility bills +
  // synced debt installments and insurance premiums), never from a
  // second, savings-only estimate.
  const transactions = useBudgetStore((s) => s.transactions);
  const goalRows = useBudgetStore((s) => s.goalRows);
  const budgetStatus = useBudgetStore((s) => s.status);
  const budgetLoadedKey = useBudgetStore((s) => s.loadedKey);
  const bills = useUtilitiesStore((s) => s.bills);
  const utilitiesStatus = useUtilitiesStore((s) => s.status);
  const debts = useDebtsStore((s) => s.debts);
  const debtsStatus = useDebtsStore((s) => s.status);
  const debtsLoadedWalletId = useDebtsStore((s) => s.loadedWalletId);
  const insurancePolicies = useInsuranceStore((s) => s.budgetPolicies);
  const insuranceStatus = useInsuranceStore((s) => s.status);
  const canUse = useCallback(
    (moduleId: ModuleId) => canUseModuleWithTier(user, moduleId),
    [user],
  );

  useEffect(() => {
    void useSavingsStore.getState().fetch(activeWalletId);
  }, [activeWalletId]);

  useEffect(() => {
    void fetchExchangeRates().then(setExchangeRates);
  }, [setExchangeRates]);

  const hasNamedEmergencyReserve = savings.some(
    (account) =>
      account.count_in_savings !== false &&
      account.institution
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .includes('vesztartalek'),
  );

  useEffect(() => {
    if (!user || activeWalletId === null || !hasNamedEmergencyReserve) return;
    if (canUse('budget')) {
      void useBudgetStore.getState().fetch(activeWalletId, selectedYear, selectedMonth);
    }
    if (canUse('utilities')) void useUtilitiesStore.getState().fetch();
    if (canUse('debts')) void useDebtsStore.getState().fetch(activeWalletId);
    if (canUse('insurance')) void useInsuranceStore.getState().fetch();
  }, [activeWalletId, canUse, hasNamedEmergencyReserve, selectedMonth, selectedYear, user]);

  const refresh = useCallback(() => {
    void useSavingsStore.getState().fetch(activeWalletId, true);
  }, [activeWalletId]);

  const savingsSettings = useMemo(
    () => resolveSavingsSettings(user?.household),
    [user?.household],
  );
  const separateOwner = savingsSettings.separate_owner.trim();
  const isReader = isHouseholdReader(user);

  const convertToHUF = useCallback(
    (amount: number, currency: string) => toHuf(amount, currency, exchangeRates),
    [exchangeRates],
  );

  const formatCurrencyAmount = useCallback((amount: number, currency: string): string => {
    return formatCurrency(amount, currency);
  }, []);

  const accounts = useMemo(() => savings.filter((s) => s.type === 'account'), [savings]);
  const goals = useMemo(() => savings.filter((s) => s.type === 'goal'), [savings]);

  const personalAccounts = useMemo(
    () => (separateOwner ? accounts.filter((s) => s.owner !== separateOwner) : accounts),
    [accounts, separateOwner],
  );
  const separateOwnerAccounts = useMemo(
    () => (separateOwner ? accounts.filter((s) => s.owner === separateOwner) : []),
    [accounts, separateOwner],
  );
  const personalInvestments = useMemo(
    () => (separateOwner ? investments.filter((i) => i.owner !== separateOwner) : investments),
    [investments, separateOwner],
  );
  const separateOwnerInvestments = useMemo(
    () => (separateOwner ? investments.filter((i) => i.owner === separateOwner) : []),
    [investments, separateOwner],
  );

  const sumPersonalInvestments = useMemo(
    () =>
      personalInvestments
        .filter((i) => i.countInSavings !== false)
        .reduce((sum, inv) => sum + savingsCalculations.computeInvestmentValue(inv).totalValue, 0),
    [personalInvestments],
  );
  const sumSeparateOwnerInvestments = useMemo(
    () =>
      separateOwnerInvestments
        .filter((i) => i.countInSavings !== false)
        .reduce((sum, inv) => sum + savingsCalculations.computeInvestmentValue(inv).totalValue, 0),
    [separateOwnerInvestments],
  );

  const sumPersonal = useMemo(
    () =>
      [...personalAccounts, ...goals.filter((g) => !separateOwner || g.owner !== separateOwner)]
        .filter((s) => s.count_in_savings !== false)
        .reduce((sum, acc) => sum + convertToHUF(savingsCalculations.computeBalance(acc), acc.currency), 0) +
      sumPersonalInvestments,
    [personalAccounts, goals, separateOwner, convertToHUF, sumPersonalInvestments],
  );
  const sumSeparateOwner = useMemo(
    () =>
      [...separateOwnerAccounts, ...goals.filter((g) => separateOwner && g.owner === separateOwner)]
        .filter((s) => s.count_in_savings !== false)
        .reduce((sum, acc) => sum + convertToHUF(savingsCalculations.computeBalance(acc), acc.currency), 0) +
      sumSeparateOwnerInvestments,
    [separateOwnerAccounts, goals, separateOwner, convertToHUF, sumSeparateOwnerInvestments],
  );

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
  const utilitySplitEnabled =
    canUse('utilities') &&
    (user?.household?.utility_split_enabled ?? false) &&
    canUseFeature(user, 'utility_split');
  const utilityViewerContext = useMemo(
    () => utilitiesCalculations.viewerContextFor(user, utilitySplitEnabled),
    [user, utilitySplitEnabled],
  );

  const monthlyFixedCosts = useMemo(() => {
    if (!canUse('budget')) return 0;
    const prefix = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
    const monthTransactions = transactions.filter((t) => t.dueDate.startsWith(prefix));
    const expenses = dedupeDebtInstallmentExpenses([
      ...monthTransactions.filter((t) => t.type === 'expense' && !t.isReserve),
      ...goalRows,
      ...debtInstallments,
      ...insurancePremiums,
    ]);
    const monthBills = canUse('utilities')
      ? bills.filter(
          (bill) =>
            bill.dueDate.startsWith(prefix) &&
            !utilitiesCalculations.isLegacySettlementBill(bill),
        )
      : [];
    const split = computeFixedVariableSplit({
      // Savings-goal set-asides are saving, not a cost that keeps
      // running without income (same rule as the dashboard).
      expenses: expenses.filter((tx) => !isSavingsGoalTransaction(tx)),
      bills: monthBills,
      getBillObligationPortion: (bill: UtilityBill) =>
        utilitiesCalculations.viewerUtilityPortion(bill, utilityViewerContext),
      getBillPaidPortion: (bill: UtilityBill) =>
        utilitiesCalculations.viewerBudgetBillPortion(bill, utilityViewerContext),
      exchangeRates,
    });
    return split.fixed.planned;
  }, [
    bills,
    canUse,
    debtInstallments,
    exchangeRates,
    goalRows,
    insurancePremiums,
    utilityViewerContext,
    selectedMonth,
    selectedYear,
    transactions,
    utilitySplitEnabled,
  ]);

  const fixedCostSourcePending = (status: LoadableStatus) =>
    status === LoadableStatus.Unloaded || status === LoadableStatus.Loading;
  const fixedCostsLoading =
    (canUse('budget') &&
      (fixedCostSourcePending(budgetStatus) ||
        (budgetStatus === LoadableStatus.Loaded &&
          budgetLoadedKey !== `${activeWalletId}-${selectedYear}-${selectedMonth}`))) ||
    (canUse('utilities') && fixedCostSourcePending(utilitiesStatus)) ||
    (canUse('debts') &&
      (fixedCostSourcePending(debtsStatus) ||
        (debtsStatus === LoadableStatus.Loaded && debtsLoadedWalletId !== activeWalletId))) ||
    (canUse('insurance') && fixedCostSourcePending(insuranceStatus));
  const fixedCostsUnavailable =
    (canUse('budget') && budgetStatus === LoadableStatus.Error) ||
    (canUse('utilities') && utilitiesStatus === LoadableStatus.Error) ||
    (canUse('debts') && debtsStatus === LoadableStatus.Error) ||
    (canUse('insurance') && insuranceStatus === LoadableStatus.Error);

  const emergency = useMemo(() => {
    const reserve = computeNamedEmergencyReserve(savings, exchangeRates);
    return {
      reserve,
      fund: reserve
        ? computeEmergencyFund({
            reserve: reserve.amountHuf,
            monthlyFixedCosts: fixedCostsUnavailable ? 0 : monthlyFixedCosts,
          })
        : null,
      loading: reserve !== null && fixedCostsLoading,
      hasFixedCostSource: canUse('budget') && !fixedCostsUnavailable,
    };
  }, [canUse, exchangeRates, fixedCostsLoading, fixedCostsUnavailable, monthlyFixedCosts, savings]);

  const getAccountById = useCallback(
    (id: number) => savings.find((s) => s.id === id) ?? null,
    [savings],
  );

  const addSavingsAccount = useCallback(
    async (payload: CreateSavingsPayload): Promise<SavingsAccount> => {
      const res = await savingsClient.create({
        type: payload.type,
        institution: payload.institution,
        currency: payload.currency,
        owner: payload.owner,
        count_in_savings: payload.count_in_savings ?? true,
        goal_amount: payload.goalAmount,
        current_amount: payload.currentAmount,
        target_date: payload.targetDate,
        wallet_id: payload.walletId ?? activeWalletId,
      });
      if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
        throw new Error('Hiba történt a létrehozás során');
      }
      if (!activeWalletId) throw new Error();
      setSavings([...savings, res[1]], activeWalletId);
      return res[1];
    },
    [activeWalletId, savings, setSavings],
  );

  const updateSavingsAccount = useCallback(
    async (id: number, partial: Partial<Omit<SavingsAccount, 'id' | 'ledger'>>) => {
      const optimistic = savings.find((s) => s.id === id);
      if (optimistic) {
        if (activeWalletId) {
          setSavings(savings.map((s) => (s.id === id ? { ...optimistic, ...partial } : s)), activeWalletId);
        }
      }
      try {
        const res = await savingsClient.update(id, {
          type: partial.type,
          institution: partial.institution,
          currency: partial.currency,
          owner: partial.owner,
          count_in_savings: partial.count_in_savings,
          goal_amount: partial.goalAmount,
          current_amount: partial.currentAmount,
          target_date: partial.targetDate,
          wallet_id: partial.walletId,
        });
        if (!res || res[0] !== StatusCodes.Http200) throw new Error();
        if (activeWalletId) setSavings(savings.map((s) => (s.id === id ? res[1] : s)), activeWalletId);
      } catch (err) {
        if (optimistic && activeWalletId) {
          setSavings(savings.map((s) => (s.id === id ? optimistic : s)), activeWalletId);
        }
        throw err;
      }
    },
    [activeWalletId, savings, setSavings],
  );

  const deleteSavingsAccount = useCallback(
    async (id: number) => {
      const res = await savingsClient.delete(id);
      if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http204)) {
        throw new Error();
      }
      if (!activeWalletId) throw new Error();
      setSavings(savings.filter((s) => s.id !== id), activeWalletId);
    },
    [activeWalletId, savings, setSavings],
  );

  const saveLedgerEntry = useCallback(
    async (
      savingsId: number,
      entry: { date: string; amount: number; reason: string },
      editingLedgerId: number | null,
    ): Promise<SavingsAccount> => {
      let updated: SavingsAccount;
      if (editingLedgerId) {
        const res = await savingsClient.updateEntry(savingsId, editingLedgerId, entry);
        if (!res || res[0] !== StatusCodes.Http200) throw new Error();
        updated = res[1];
      } else {
        const res = await savingsClient.addEntry(savingsId, entry);
        if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
          throw new Error();
        }
        updated = res[1];
      }
      if (!activeWalletId) throw new Error();
      setSavings(savings.map((s) => (s.id === savingsId ? updated : s)), activeWalletId);
      return updated;
    },
    [activeWalletId, savings, setSavings],
  );

  const deleteLedgerEntry = useCallback(
    async (savingsId: number, entryId: number) => {
      const res = await savingsClient.deleteEntry(savingsId, entryId);
      if (!res || res[0] !== StatusCodes.Http200) throw new Error();
      if (!activeWalletId) throw new Error();
      setSavings(savings.map((s) => (s.id === savingsId ? res[1] : s)), activeWalletId);
    },
    [activeWalletId, savings, setSavings],
  );

  const addInvestment = useCallback(
    async (data: Omit<Investment, 'id'>) => {
      const res = await investmentsClient.create(data);
      if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
        throw new Error();
      }
      setInvestments([...investments, res[1]]);
    },
    [investments, setInvestments],
  );

  const updateInvestment = useCallback(
    async (id: number, data: Partial<Omit<Investment, 'id'>>) => {
      const { patchInvestment, investments: current } = useSavingsStore.getState();
      const previous = current.find((i) => i.id === id);
      if (previous) patchInvestment(id, { ...previous, ...data });
      try {
        const res = await investmentsClient.update(id, data);
        if (!res || res[0] !== StatusCodes.Http200) throw new Error();
        patchInvestment(id, res[1]);
      } catch (err) {
        if (previous) patchInvestment(id, previous);
        throw err;
      }
    },
    [],
  );

  const deleteInvestment = useCallback(
    async (id: number) => {
      const res = await investmentsClient.delete(id);
      if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http204)) {
        throw new Error();
      }
      setInvestments(investments.filter((i) => i.id !== id));
    },
    [investments, setInvestments],
  );

  return {
    user,
    activeWalletId,
    savings,
    investments,
    loading,
    refresh,
    isReader,
    savingsSettings,
    separateOwner,
    accounts,
    goals,
    personalAccounts,
    separateOwnerAccounts,
    emergency,
    sumPersonal,
    sumSeparateOwner,
    convertToHUF,
    formatCurrencyAmount,
    getInvestmentValue: savingsCalculations.computeInvestmentValue,
    getMaturityAmount: savingsCalculations.computeMaturityAmount,
    getAccountById,
    selectedMonth,
    selectedYear,
    addSavingsAccount,
    updateSavingsAccount,
    deleteSavingsAccount,
    saveLedgerEntry,
    deleteLedgerEntry,
    addInvestment,
    updateInvestment,
    deleteInvestment,
  };
}
