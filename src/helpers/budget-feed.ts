import type { CashTransaction, LedgerEntry, UtilityBill } from '@/types';
import { isDebtInstallmentTransaction } from '@/helpers/debt-budget';
import { isInsurancePremiumTransaction } from '@/helpers/insurance-budget';
import { isRentalIncomeTransaction } from '@/helpers/rental-budget';

export function isExternallyManagedBudgetRow(id: string | number): boolean {
  if (typeof id !== 'string') return false;
  return (
    isInsurancePremiumTransaction({ id }) ||
    isDebtInstallmentTransaction({ id }) ||
    isRentalIncomeTransaction({ id })
  );
}

export interface BudgetTableItem {
  id: string | number;
  description: string;
  amount: number;
  currency?: string;
  dueDate: string;
  paidDate: string | null;
  isBill?: boolean;
  isSavingsGoal?: boolean;
  isBudget?: boolean;
  type?: 'income' | 'expense';
  subItems?: LedgerEntry[];
}

interface BudgetRowIdKey {
  prefix: string;
  numericId: number;
  raw: string;
}

function budgetRowIdKey(id: string | number): BudgetRowIdKey {
  if (typeof id === 'number') {
    return { prefix: '', numericId: id, raw: String(id) };
  }

  const match = /^(.*?)(\d+)$/.exec(id);
  if (!match) {
    return { prefix: id, numericId: Number.POSITIVE_INFINITY, raw: id };
  }

  // A purely numeric string id sorts with the numeric ids; synthetic ids
  // (goal-3, bill-2, debt-installment-5, ...) sort by prefix, then by the
  // embedded numeric id, so goal-2 always precedes goal-10.
  return { prefix: match[1], numericId: Number(match[2]), raw: id };
}

/**
 * Later-recorded first for movement ids like `inc-12`, `led-5-34`, `bill-7`:
 * numeric segments compared from the last one (the entry id) backwards,
 * then the raw id descending for determinism.
 */
export function compareRecordedIdDesc(a: string | number, b: string | number): number {
  const segments = (id: string | number) =>
    String(id).match(/\d+/g)?.map(Number) ?? [];
  const aSegments = segments(a);
  const bSegments = segments(b);
  for (let i = 1; i <= Math.max(aSegments.length, bSegments.length); i += 1) {
    const diff = (bSegments[bSegments.length - i] ?? 0) - (aSegments[aSegments.length - i] ?? 0);
    if (diff !== 0) return diff;
  }
  return String(b).localeCompare(String(a), 'hu');
}

function compareBudgetRows(a: BudgetTableItem, b: BudgetTableItem): number {
  // dueDate is an ISO date string, so lexical order is chronological;
  // an empty dueDate sorts last under descending order.
  const byDueDate = b.dueDate.localeCompare(a.dueDate);
  if (byDueDate !== 0) return byDueDate;

  // Same date: later-recorded (larger id) first.
  const aKey = budgetRowIdKey(a.id);
  const bKey = budgetRowIdKey(b.id);
  if (aKey.numericId !== bKey.numericId) return bKey.numericId - aKey.numericId;
  const byPrefix = bKey.prefix.localeCompare(aKey.prefix, 'hu');
  if (byPrefix !== 0) return byPrefix;
  return bKey.raw.localeCompare(aKey.raw, 'hu');
}

export function mapTransactionsToGroupedFeed(
  items: CashTransaction[],
  type: 'income' | 'expense',
  includeBills: boolean,
  categories: string[],
  monthlyBills: UtilityBill[],
  getBillPortion: (bill: UtilityBill) => number
): Record<string, BudgetTableItem[]> {
  const grouped: Record<string, BudgetTableItem[]> = {};

  for (const item of items) {

    const catName = item.category || 'Egyéb';
    if (!grouped[catName]) {
      grouped[catName] = [];
    }

    grouped[catName].push({
      id: item.id,
      description: item.description,
      amount: Math.abs(item.amount),
      currency: item.currency,
      dueDate: item.dueDate || '',
      paidDate: item.paidDate || null,
      isSavingsGoal: item.isSavingsGoal,
      isBudget: item.isBudget,
      type: item.type,
      subItems: item.subItems || [],
    });
  }

  if (includeBills && type === 'expense') {
    for (const bill of monthlyBills) {
      const portion = getBillPortion(bill);
      if (portion <= 0) continue;

      const catName = 'Rezsi';
      if (!grouped[catName]) {
        grouped[catName] = [];
      }

      grouped[catName].push({
        id: `bill-${bill.id}`,
        description: bill.type || '',
        amount: portion,
        currency: 'HUF',
        dueDate: bill.dueDate || '',
        paidDate: bill.paidDate || null,
        isBill: true,
        type: 'expense',
      });
    }
  }

  // Deterministic order, independent of input/refetch order: groups follow
  // the configured category list (unknown categories afterwards, Hungarian
  // alphabetical), rows are dueDate-descending, ties by larger id first.
  // Bills in the Rezsi group follow the same row rule via their bill- ids.
  const categoryIndex = new Map<string, number>();
  categories.forEach((category, index) => {
    if (!categoryIndex.has(category)) {
      categoryIndex.set(category, index);
    }
  });

  const orderedGrouped: Record<string, BudgetTableItem[]> = {};
  const groupNames = Object.keys(grouped).sort((a, b) => {
    const aIndex = categoryIndex.get(a);
    const bIndex = categoryIndex.get(b);
    if (aIndex !== undefined && bIndex !== undefined) return aIndex - bIndex;
    if (aIndex !== undefined) return -1;
    if (bIndex !== undefined) return 1;
    return a.localeCompare(b, 'hu');
  });

  for (const groupName of groupNames) {
    orderedGrouped[groupName] = grouped[groupName].sort(compareBudgetRows);
  }

  return orderedGrouped;
}
