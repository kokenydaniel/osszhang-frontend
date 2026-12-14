import type { CashTransaction, LedgerEntry, SavingsAccount } from '@/types';
import type { Debt } from '@/types/debts';
import { budgetIncomeCalculations } from '@/calculations/budget-income';
import { debtsCalculations } from '@/calculations/debts';
import { hasSettlementDate, shortMonthName } from '@/utils';
import { isSavingsGoalTransaction } from '@/types';
import { today, toDayjs } from '@/utils/dates';
import { resolveInstallmentPayments } from '@/helpers/debt-installment-payments';
import { toHuf } from '@/utils/money';

export type BudgetYearIncomeCategoryRow = {
  name: string;
  value: number;
  sharePercent: number;
};

export type BudgetYearMissedIncome = {
  totalMissed: number;
  itemCount: number;
  headlineDescription: string;
  byMonth: { month: number; monthLabel: string; amount: number; count: number }[];
};

export type BudgetYearMonthlyDebtPoint = {
  name: string;
  paid: number;
  planned: number;
};

export type BudgetYearDebtsSummary = {
  totalPaidInYear: number;
  totalRemainingNow: number;
  activeDebtsCount: number;
  monthlyChart: BudgetYearMonthlyDebtPoint[];
};

export type BudgetYearMonthlySavingsPoint = {
  name: string;
  monthLabel: string;
  deposits: number;
  withdrawals: number;
  net: number;
  withdrawalReasons: { reason: string; total: number; count: number }[];
};

export type BudgetYearSavingsSummary = {
  totalDepositsInYear: number;
  totalWithdrawalsInYear: number;
  netInYear: number;
  monthlyChart: BudgetYearMonthlySavingsPoint[];
  accountCount: number;
  withdrawalReasons: { reason: string; total: number; count: number }[];
};

export type BudgetYearLedgerMerchantRow = {
  label: string;
  amount: number;
  entryCount: number;
};

export type BudgetYearLedgerGroup = {
  key: string;
  parentDescription: string;
  parentCategory: string;
  totalSpent: number;
  merchants: BudgetYearLedgerMerchantRow[];
};

export type BudgetYearExtended = {
  incomeCategoryRows: BudgetYearIncomeCategoryRow[];
  missedIncome: BudgetYearMissedIncome | null;
  debts: BudgetYearDebtsSummary | null;
  savings: BudgetYearSavingsSummary | null;
  ledgerGroups: BudgetYearLedgerGroup[];
};

function inYear(dateStr: string, year: number): boolean {
  return dateStr.startsWith(String(year));
}

function throughMonthForYear(year: number): number {
  const now = toDayjs(today());
  if (year < now.year()) return 12;
  if (year > now.year()) return 0;
  return now.month() + 1;
}

function sumIncomeByCategory(
  yearTx: CashTransaction[],
  rates: Record<string, number>,
): BudgetYearIncomeCategoryRow[] {
  const totals = new Map<string, number>();
  for (const tx of yearTx) {
    if (tx.type !== 'income' || tx.isReserve || isSavingsGoalTransaction(tx)) continue;
    if (!hasSettlementDate(tx.paidDate)) continue;
    const key = tx.category?.trim() || 'Egyéb';
    totals.set(key, (totals.get(key) ?? 0) + toHuf(tx.amount, tx.currency, rates));
  }
  const total = [...totals.values()].reduce((sum, value) => sum + value, 0);
  if (total <= 0) return [];

  return [...totals.entries()]
    .map(([name, value]) => ({
      name,
      value,
      sharePercent: Math.round((value / total) * 1000) / 10,
    }))
    .sort((a, b) => b.value - a.value);
}

function buildMissedIncomeYear(
  transactions: CashTransaction[],
  year: number,
  rates: Record<string, number>,
): BudgetYearMissedIncome | null {
  const throughMonth = throughMonthForYear(year);
  if (throughMonth < 1) return null;

  const summary = budgetIncomeCalculations.computeMissedIncomeSummary({
    transactions,
    selectedYear: year,
    throughMonth,
    exchangeRates: rates,
  });
  if (!summary) return null;

  const byMonthMap = new Map<number, { amount: number; count: number }>();
  for (const item of summary.items) {
    const prev = byMonthMap.get(item.month) ?? { amount: 0, count: 0 };
    byMonthMap.set(item.month, {
      amount: prev.amount + item.amount,
      count: prev.count + 1,
    });
  }

  const byMonth = [...byMonthMap.entries()]
    .sort(([a], [b]) => a - b)
    .map(([month, data]) => ({
      month,
      monthLabel: toDayjs(`${year}-${String(month).padStart(2, '0')}-01`).format('YYYY. MMMM'),
      amount: data.amount,
      count: data.count,
    }));

  return {
    totalMissed: summary.totalMissed,
    itemCount: summary.itemCount,
    headlineDescription: summary.headlineDescription,
    byMonth,
  };
}

function buildDebtsSummary(
  debts: Debt[],
  year: number,
): BudgetYearDebtsSummary | null {
  if (debts.length === 0) return null;

  const monthlyChart: BudgetYearMonthlyDebtPoint[] = Array.from({ length: 12 }, (_, index) => ({
    name: shortMonthName(index + 1),
    paid: 0,
    planned: 0,
  }));

  // Count recorded installment payments only. A payment belongs to the month
  // it was actually paid (paidAt); legacy records without paidAt belong to
  // their installment period. Planned/future installments never count, and
  // fully repaid debts stay included for the year they were paid in.
  for (const debt of debts) {
    for (const payment of resolveInstallmentPayments(debt)) {
      const date = payment.paidAt?.slice(0, 10) || `${payment.period}-01`;
      if (!inYear(date, year)) continue;
      const month = Number(date.slice(5, 7));
      if (month < 1 || month > 12) continue;
      const amount = Number(payment.amount) || 0;
      if (amount <= 0) continue;
      monthlyChart[month - 1].paid += amount;
    }
  }
  for (const point of monthlyChart) point.paid = Math.round(point.paid);

  const totalPaidInYear = monthlyChart.reduce((sum, point) => sum + point.paid, 0);
  const activeDebts = debts.filter((debt) => debtsCalculations.remaining(debt) > 0);
  const totalRemainingNow = activeDebts.reduce((sum, debt) => sum + debtsCalculations.remaining(debt), 0);

  if (totalPaidInYear <= 0 && totalRemainingNow <= 0 && activeDebts.length === 0) {
    return null;
  }

  return {
    totalPaidInYear,
    totalRemainingNow: Math.round(totalRemainingNow),
    activeDebtsCount: activeDebts.length,
    monthlyChart,
  };
}

type SavingsMovement = {
  accountId: number;
  date: string;
  month: number;
  amountHuf: number;
  reason: string;
};

const INTERNAL_TRANSFER_HINT =
  /átvezet|átutal|transfer|számlák között|saját számla|másik számla/i;

function buildSavingsSummary(
  savings: SavingsAccount[],
  year: number,
  exchangeRates?: Record<string, number>,
): BudgetYearSavingsSummary | null {
  // Only accounts the user marked as counting into savings. Business /
  // Little Loom money is excluded by switching that off on the account card.
  const accounts = savings.filter((account) => account.count_in_savings !== false);
  if (accounts.length === 0) return null;

  const rates = exchangeRates ?? { HUF: 1 };
  const movements: SavingsMovement[] = [];
  for (const account of accounts) {
    for (const entry of account.ledger) {
      const date = entry.date.slice(0, 10);
      if (!inYear(date, year)) continue;
      const month = Number(date.slice(5, 7));
      if (month < 1 || month > 12) continue;
      movements.push({
        accountId: account.id,
        date,
        month,
        amountHuf: toHuf(entry.amount, account.currency, rates),
        reason: entry.reason ?? '',
      });
    }
  }

  // Moving money between two included accounts is neither putting aside nor
  // taking out. Ledger entries have no transfer marker, so only pair exact
  // opposite same-day entries on different accounts when the note says it
  // was a transfer; anything else stays a real deposit/withdrawal.
  const excluded = new Set<number>();
  movements.forEach((movement, index) => {
    if (excluded.has(index) || movement.amountHuf === 0) return;
    const pairIndex = movements.findIndex(
      (other, otherIndex) =>
        otherIndex !== index &&
        !excluded.has(otherIndex) &&
        other.accountId !== movement.accountId &&
        other.date === movement.date &&
        Math.abs(other.amountHuf + movement.amountHuf) <= 1 &&
        (INTERNAL_TRANSFER_HINT.test(movement.reason) ||
          INTERNAL_TRANSFER_HINT.test(other.reason)),
    );
    if (pairIndex >= 0) {
      excluded.add(index);
      excluded.add(pairIndex);
    }
  });

  const monthlyChart: BudgetYearMonthlySavingsPoint[] = Array.from({ length: 12 }, (_, index) => ({
    name: shortMonthName(index + 1),
    monthLabel: toDayjs(`${year}-${String(index + 1).padStart(2, '0')}-01`).format('MMMM'),
    deposits: 0,
    withdrawals: 0,
    net: 0,
    withdrawalReasons: [],
  }));

  movements.forEach((movement, index) => {
    if (excluded.has(index)) return;
    const point = monthlyChart[movement.month - 1];
    if (movement.amountHuf >= 0) point.deposits += movement.amountHuf;
    else point.withdrawals += Math.abs(movement.amountHuf);
  });
  for (const point of monthlyChart) {
    point.deposits = Math.round(point.deposits);
    point.withdrawals = Math.round(point.withdrawals);
    point.net = point.deposits - point.withdrawals;
  }

  const totalDepositsInYear = monthlyChart.reduce((sum, point) => sum + point.deposits, 0);
  const totalWithdrawalsInYear = monthlyChart.reduce((sum, point) => sum + point.withdrawals, 0);

  // What the money was taken out for, grouped by the note on each ledger
  // entry (same included accounts and transfer exclusions as the totals).
  const reasonMap = new Map<string, { reason: string; total: number; count: number }>();
  movements.forEach((movement, index) => {
    if (excluded.has(index) || movement.amountHuf >= 0) return;
    const label = movement.reason.trim() || 'Megjegyzés nélkül';
    const key = label.toLowerCase();
    const row = reasonMap.get(key) ?? { reason: label, total: 0, count: 0 };
    row.total += Math.abs(movement.amountHuf);
    row.count += 1;
    reasonMap.set(key, row);

    const monthReasons = monthlyChart[movement.month - 1].withdrawalReasons;
    const monthRow = monthReasons.find((r) => r.reason.toLowerCase() === key);
    if (monthRow) {
      monthRow.total += Math.abs(movement.amountHuf);
      monthRow.count += 1;
    } else {
      monthReasons.push({ reason: label, total: Math.abs(movement.amountHuf), count: 1 });
    }
  });
  for (const point of monthlyChart) {
    point.withdrawalReasons = point.withdrawalReasons
      .map((row) => ({ ...row, total: Math.round(row.total) }))
      .sort((a, b) => b.total - a.total);
  }
  const withdrawalReasons = [...reasonMap.values()]
    .map((row) => ({ ...row, total: Math.round(row.total) }))
    .sort((a, b) => b.total - a.total);

  return {
    totalDepositsInYear,
    totalWithdrawalsInYear,
    netInYear: totalDepositsInYear - totalWithdrawalsInYear,
    monthlyChart,
    accountCount: accounts.length,
    withdrawalReasons,
  };
}

function merchantKey(reason: string): string {
  return reason.trim().toLowerCase() || 'névtelen';
}

function parentLedgerKey(tx: CashTransaction): string {
  return `${tx.category || 'Egyéb'}::${tx.description.trim().toLowerCase() || 'keret'}`;
}

function entryInYear(entry: LedgerEntry, year: number): boolean {
  return inYear(entry.date.slice(0, 10), year);
}

function buildLedgerGroups(
  yearTx: CashTransaction[],
  year: number,
  rates: Record<string, number>,
): BudgetYearLedgerGroup[] {
  const groups = new Map<
    string,
    {
      parentDescription: string;
      parentCategory: string;
      totalSpent: number;
      merchants: Map<string, { label: string; amount: number; entryCount: number }>;
    }
  >();

  for (const tx of yearTx) {
    if (tx.type !== 'expense' || !tx.isBudget) continue;
    const items = tx.subItems ?? [];
    if (items.length === 0) continue;

    const key = parentLedgerKey(tx);
    if (!groups.has(key)) {
      groups.set(key, {
        parentDescription: tx.description.trim() || 'Saját keret',
        parentCategory: tx.category || 'Egyéb',
        totalSpent: 0,
        merchants: new Map(),
      });
    }
    const group = groups.get(key)!;

    for (const entry of items) {
      if (!entryInYear(entry, year)) continue;
      // Envelope entries: spending negative, refund positive. Signed spent
      // so a refund reduces the group total instead of adding to it.
      const amount = toHuf(-entry.amount, tx.currency, rates);
      if (amount === 0) continue;
      group.totalSpent += amount;

      const mKey = merchantKey(entry.reason);
      const prev = group.merchants.get(mKey);
      const displayLabel = entry.reason.trim() || 'Névtelen';
      group.merchants.set(mKey, {
        label: prev?.label ?? displayLabel,
        amount: (prev?.amount ?? 0) + amount,
        entryCount: (prev?.entryCount ?? 0) + 1,
      });
    }
  }

  return [...groups.values()]
    .filter((group) => group.totalSpent > 0)
    .map((group) => ({
      key: `${group.parentCategory}::${group.parentDescription}`,
      parentDescription: group.parentDescription,
      parentCategory: group.parentCategory,
      totalSpent: Math.round(group.totalSpent),
      merchants: [...group.merchants.values()]
        .map((row) => ({
          label: row.label,
          amount: Math.round(row.amount),
          entryCount: row.entryCount,
        }))
        .sort((a, b) => b.amount - a.amount),
    }))
    .sort((a, b) => b.totalSpent - a.totalSpent);
}

export const budgetYearExtendedCalculations = {
  computeExtended(params: {
    transactions: CashTransaction[];
    year: number;
    debts: Debt[];
    savings: SavingsAccount[];
    categories: string[];
    debtCategoryPattern: string;
    includeDebts: boolean;
    includeSavings: boolean;
    exchangeRates?: Record<string, number>;
  }): BudgetYearExtended {
    const {
      transactions,
      year,
      debts,
      savings,
      includeDebts,
      includeSavings,
      exchangeRates,
    } = params;

    const yearTx = transactions.filter((tx) => inYear(tx.dueDate, year));
    const rates = exchangeRates ?? { HUF: 1 };

    return {
      incomeCategoryRows: sumIncomeByCategory(yearTx, rates),
      missedIncome: buildMissedIncomeYear(transactions, year, rates),
      debts: includeDebts ? buildDebtsSummary(debts, year) : null,
      savings: includeSavings ? buildSavingsSummary(savings, year, exchangeRates) : null,
      ledgerGroups: buildLedgerGroups(yearTx, year, rates),
    };
  },
};
