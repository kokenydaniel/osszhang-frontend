import { CashTransaction, UtilityBill, SavingsAccount, Investment, isSavingsGoalTransaction } from '@/types';
import { hasSettlementDate, isDueOverdue, today as getTodayDate } from '@/utils';
import { savingsCalculations } from '@/calculations/savings';
import { missingFxCurrencies, toHuf } from '@/utils/money';

export interface BudgetCashflowMetrics {
  totalBalance: number;
  totalPending: number;
  unpaidReserves: number;
  disposableRemaining: number;
  overdueTotal: number;
  incomeReceived: number;
  spentThisMonth: number;
  monthlyBalance: number;
  /** Currencies excluded from HUF totals because no exchange rate is known. */
  missingFxCurrencies: string[];
}

export type UnifiedCashflowMetrics = BudgetCashflowMetrics & { lockedSavings?: number };

type TxAmount = Pick<CashTransaction, 'id' | 'amount' | 'currency' | 'subItems' | 'type' | 'isReserve' | 'isBudget' | 'isSavingsGoal' | 'paidDate'>;

function hufAmount(tx: Pick<CashTransaction, 'amount' | 'currency'>, rates: Record<string, number>): number {
  return toHuf(tx.amount, tx.currency, rates);
}

const DEBT_INSTALLMENT_ID_PREFIX = 'debt-installment-';

function isVirtualDebtInstallment(tx: Pick<CashTransaction, 'id'>): boolean {
  return typeof tx.id === 'string' && tx.id.startsWith(DEBT_INSTALLMENT_ID_PREFIX);
}

/**
 * A debt installment can exist twice: as the virtual budget row generated
 * from the debt (id `debt-installment-*`) and as a real expense created when
 * the payment was recorded on the debts page. The real expense is the truth,
 * so the virtual row is dropped when a matching paid real expense exists in
 * the same month and payment category whose description names the debt.
 */
export function dedupeDebtInstallmentExpenses(expenses: CashTransaction[]): CashTransaction[] {
  const realExpenses = expenses.filter(
    (tx) =>
      !isVirtualDebtInstallment(tx) &&
      tx.type === 'expense' &&
      !tx.isReserve &&
      !tx.isBudget &&
      hasSettlementDate(tx.paidDate),
  );
  if (realExpenses.length === 0) return expenses;

  return expenses.filter((tx) => {
    if (!isVirtualDebtInstallment(tx)) return true;
    const debtName = tx.description.split(' — ')[0]?.trim().toLowerCase();
    const month = tx.dueDate.slice(0, 7);
    const duplicated = realExpenses.some(
      (real) =>
        real.dueDate.slice(0, 7) === month &&
        (!debtName || real.description.toLowerCase().includes(debtName)) &&
        // Same payment category, or the exact installment amount under a
        // different category the user picked when recording the payment.
        ((real.category || '') === (tx.category || '') ||
          Math.abs(Math.abs(real.amount) - Math.abs(tx.amount)) <= 1),
    );
    return !duplicated;
  });
}

export const budgetCalculations = {
  /**
   * Signed ledger total. Envelope spending entries are stored negative and a
   * refund positive, so spent = -(sum): a 3 000 Ft refund after 10 000 Ft
   * spending is 7 000 Ft spent, not 13 000. Savings-goal entries are the
   * opposite (deposit positive, withdrawal negative), so the signed sum is
   * the net amount put aside; a withdrawal reduces it instead of counting
   * as another deposit.
   */
  ledgerSpentAmount(
    tx: Pick<CashTransaction, 'id' | 'subItems' | 'isSavingsGoal'>,
    rates: Record<string, number>,
    currency?: string,
  ): number {
    const signed = tx.subItems?.reduce((acc, item) => acc + item.amount, 0) ?? 0;
    const raw = isSavingsGoalTransaction(tx) ? signed : -signed;
    return toHuf(raw, currency, rates);
  },

  /**
   * Signed cash-flow amount (HUF) of one költésnapló entry for the movements
   * list: money out is negative, money in positive. Envelope entries are
   * already stored that way (spending negative, refund positive), so they
   * pass through unchanged. Savings-goal entries are stored opposite
   * (deposit positive), and a deposit is money leaving the account, so the
   * sign flips: deposit negative, withdrawal positive.
   */
  ledgerMovementAmount(
    tx: Pick<CashTransaction, 'id' | 'isSavingsGoal' | 'currency'>,
    entryAmount: number,
    rates: Record<string, number>,
  ): number {
    const huf = toHuf(entryAmount, tx.currency, rates);
    return isSavingsGoalTransaction(tx) ? -huf : huf;
  },

  dedupeDebtInstallmentExpenses,

  actualExpenseSpentAmount(tx: TxAmount, rates: Record<string, number>): number {
    if (tx.type !== 'expense' || tx.isReserve) return 0;
    if (tx.isBudget) {
      return this.ledgerSpentAmount(tx, rates, tx.currency);
    }
    return hasSettlementDate(tx.paidDate) ? hufAmount(tx, rates) : 0;
  },

  categorySummaryAmount(tx: TxAmount, rates: Record<string, number>): number {
    if (tx.type !== 'expense' || tx.isReserve) return 0;
    if (tx.isBudget) {
      return this.ledgerSpentAmount(tx, rates, tx.currency);
    }
    return hasSettlementDate(tx.paidDate) ? hufAmount(tx, rates) : 0;
  },

  calculateTotalIncomeReceived(incomes: CashTransaction[], rates: Record<string, number>): number {
    return incomes
      .filter((t) => t.type === 'income' && !t.isReserve && !isSavingsGoalTransaction(t))
      .filter((t) => hasSettlementDate(t.paidDate))
      .reduce((s, t) => s + hufAmount(t, rates), 0);
  },

  calculateTotalActualSpent(
    expenses: CashTransaction[],
    monthlyBills: UtilityBill[],
    getBillPaidPortion: (b: UtilityBill) => number,
    rates: Record<string, number>,
  ): number {
    const expensesSpent = dedupeDebtInstallmentExpenses(expenses).reduce(
      (s, t) => s + this.actualExpenseSpentAmount(t, rates),
      0,
    );
    const billsSpent = monthlyBills
      .filter((b) => hasSettlementDate(b.paidDate))
      .reduce((s, b) => s + getBillPaidPortion(b), 0);
    return expensesSpent + billsSpent;
  },

  calculateTotalProjectedExpense(
    expenses: CashTransaction[],
    monthlyBills: UtilityBill[],
    getBillObligationPortion: (b: UtilityBill) => number,
    rates: Record<string, number>,
  ): number {
    const expTotal = dedupeDebtInstallmentExpenses(expenses)
      .filter((t) => t.type === 'expense' && !t.isReserve)
      .reduce((s, t) => s + hufAmount(t, rates), 0);
    const billsTotal = monthlyBills.reduce((s, b) => s + getBillObligationPortion(b), 0);
    return expTotal + billsTotal;
  },

  calculateTotalProjectedIncome(incomes: CashTransaction[], rates: Record<string, number>): number {
    return incomes
      .filter((t) => t.type === 'income' && !t.isReserve && !isSavingsGoalTransaction(t))
      .reduce((s, t) => s + hufAmount(t, rates), 0);
  },

  calculateUnpaidExpenses(
    expenses: CashTransaction[],
    monthlyBills: UtilityBill[],
    getBillObligationPortion: (b: UtilityBill) => number,
    rates: Record<string, number>,
  ): number {
    const unpaidExp = dedupeDebtInstallmentExpenses(expenses)
      .filter((t) => !hasSettlementDate(t.paidDate))
      .reduce((s, t) => {
        if (t.isBudget) {
          const spent = this.ledgerSpentAmount(t, rates, t.currency);
          return s + Math.max(0, hufAmount(t, rates) - spent);
        }
        return s + hufAmount(t, rates);
      }, 0);

    const unpaidBills = monthlyBills
      .filter((b) => !hasSettlementDate(b.paidDate))
      .reduce((s, b) => s + getBillObligationPortion(b), 0);
    return unpaidExp + unpaidBills;
  },

  calculateUnpaidReserves(reserves: CashTransaction[], rates: Record<string, number>): number {
    return reserves
      .filter((t) => !hasSettlementDate(t.paidDate))
      .reduce((s, t) => s + Math.abs(hufAmount(t, rates)), 0);
  },

  /**
   * All reserves for the month, paid or not. Money set aside stays locked
   * for the month: marking a reserve paid must not raise "Marad" (it used
   * to, because only unpaid reserves were subtracted).
   */
  calculateReservesTotal(reserves: CashTransaction[], rates: Record<string, number>): number {
    return reserves.reduce((s, t) => s + Math.abs(hufAmount(t, rates)), 0);
  },

  calculateOverdueExpenses(
    expenses: CashTransaction[],
    monthlyBills: UtilityBill[],
    getBillObligationPortion: (b: UtilityBill) => number,
    rates: Record<string, number>,
  ): number {
    const today = getTodayDate();
    const overdueExp = dedupeDebtInstallmentExpenses(expenses)
      .filter((t) => isDueOverdue(t, today))
      .reduce((s, t) => s + hufAmount(t, rates), 0);
    const overdueBills = monthlyBills
      .filter((b) => isDueOverdue(b, today))
      .reduce((s, b) => s + getBillObligationPortion(b), 0);
    return overdueExp + overdueBills;
  },

  groupTransactionsByCategory(
    categories: string[],
    expenses: CashTransaction[],
    monthlyBills: UtilityBill[],
    getBillObligationPortion: (b: UtilityBill) => number,
    rates: Record<string, number>,
  ) {
    expenses = dedupeDebtInstallmentExpenses(expenses);
    const allExpenseCategories = Array.from(new Set([...categories, ...expenses.map((e) => e.category || 'Egyéb')]));
    return allExpenseCategories
      .map((name) => {
        const amt = expenses
          .filter((e) => (e.category || 'Egyéb') === name)
          .reduce((s, e) => s + this.categorySummaryAmount(e, rates), 0);
        const billAmt = name === 'Rezsi' ? monthlyBills.reduce((s, b) => s + getBillObligationPortion(b), 0) : 0;
        return { name, value: amt + billAmt };
      })
      .filter((c) => c.value > 0)
      .sort((a, b) => b.value - a.value);
  },

  calculateLockedSavings(
    savings: SavingsAccount[],
    investments: Investment[],
    exchangeRates: Record<string, number>,
  ): number {
    const accountsTotal = savings
      .filter((acc) => acc.count_in_savings !== false)
      .reduce(
        (sum, acc) =>
          sum +
          toHuf(savingsCalculations.computeBalance(acc), acc.currency, exchangeRates),
        0,
      );

    const investmentsTotal = investments
      .filter((inv) => inv.countInSavings !== false)
      .reduce((sum, inv) => sum + savingsCalculations.computeInvestmentValue(inv).totalValue, 0);

    return Math.round(accountsTotal + investmentsTotal);
  },

  computeBudgetCashflowMetrics(params: {
    manualBalance: number;
    monthIncomes: CashTransaction[];
    monthExpenses: CashTransaction[];
    monthReserves: CashTransaction[];
    monthlyBills: UtilityBill[];
    getBillObligationPortion: (b: UtilityBill) => number;
    getBillPaidPortion: (b: UtilityBill) => number;
    exchangeRates?: Record<string, number>;
  }): BudgetCashflowMetrics {
    const {
      manualBalance,
      monthIncomes,
      monthExpenses,
      monthReserves,
      monthlyBills,
      getBillObligationPortion,
      getBillPaidPortion,
    } = params;
    const rates = params.exchangeRates ?? { HUF: 1 };

    const incomeReceived = this.calculateTotalIncomeReceived(monthIncomes, rates);
    const spentThisMonth = this.calculateTotalActualSpent(
      monthExpenses,
      monthlyBills,
      getBillPaidPortion,
      rates,
    );
    const totalPending = this.calculateUnpaidExpenses(
      monthExpenses,
      monthlyBills,
      getBillObligationPortion,
      rates,
    );
    const unpaidReserves = this.calculateUnpaidReserves(monthReserves, rates);
    const overdueTotal = this.calculateOverdueExpenses(
      monthExpenses,
      monthlyBills,
      getBillObligationPortion,
      rates,
    );
    const totalBalance = Number(manualBalance);
    const reservesTotal = this.calculateReservesTotal(monthReserves, rates);
    const disposableRemaining = totalBalance - totalPending - reservesTotal;

    return {
      totalBalance: Math.round(totalBalance),
      totalPending: Math.round(totalPending),
      unpaidReserves: Math.round(unpaidReserves),
      disposableRemaining: Math.round(disposableRemaining),
      overdueTotal: Math.round(overdueTotal),
      incomeReceived: Math.round(incomeReceived),
      spentThisMonth: Math.round(spentThisMonth),
      monthlyBalance: Math.round(incomeReceived - spentThisMonth),
      missingFxCurrencies: missingFxCurrencies(
        [...monthIncomes, ...monthExpenses, ...monthReserves].map((t) => t.currency),
        rates,
      ),
    };
  },
};
