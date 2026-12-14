import { budgetCalculations } from '@/calculations/budget';
import { DEBT_BUDGET_ID_PREFIX } from '@/helpers/debt-budget';
import { INSURANCE_BUDGET_ID_PREFIX } from '@/helpers/insurance-budget';
import { hasSettlementDate } from '@/utils';
import { toHuf } from '@/utils/money';
import { isSavingsGoalTransaction, type CashTransaction, type UtilityBill } from '@/types';

export type MoneyExplanationLineKind =
  | 'category'
  | 'frame'
  | 'utilities'
  | 'debt'
  | 'insurance'
  | 'goal'
  | 'reserve'
  | 'other-categories';

export interface MoneyExplanationLine {
  kind: MoneyExplanationLineKind;
  label: string;
  /** Money that left the account this month (HUF, rounded). */
  amount: number;
}

export interface MoneyExplanation {
  /** Derived (visszaszámolt) opening balance — not a recorded figure. */
  openingDerived: number;
  incomeReceived: number;
  /** Outflow lines, biggest first; categories beyond the top 5 aggregated. */
  lines: MoneyExplanationLine[];
  /** Every paid category, biggest first (for the collapsed detail). */
  categoryLines: MoneyExplanationLine[];
  /** Frame (keret) spending per frame, biggest first (detail). */
  frameLines: MoneyExplanationLine[];
  totalOut: number;
  currentBalance: number;
  stillPayable: number;
  reservesTotal: number;
  reservesPaid: number;
  reservesUnpaid: number;
  /** balance - stillPayable - reservesTotal (same as "Még elkölthető"). */
  stillSpendable: number;
}

const round = (value: number) => Math.round(value);

/**
 * "Miért ennyi a pénzünk?" — current-month waterfall from recorded data:
 *
 *   visszaszámolt nyitó + befolyt bevétel − kifizetett kiadások
 *   = mostani egyenleg
 *
 * Every paid forint lands in exactly one outflow line (category / frame /
 * rezsi / tartozás / biztosítás / cél / tartalék), so nothing is counted
 * twice: bills are not part of `expenses`, frames and goals use their
 * költésnapló net, and duplicated debt installments are deduped the same
 * way as everywhere else in the budget. Only money that actually moved
 * counts here; unpaid items appear below as "még fizetendő".
 */
export function buildMoneyExplanation(input: {
  currentBalance: number;
  incomes: CashTransaction[];
  expenses: CashTransaction[];
  reserves: CashTransaction[];
  bills: UtilityBill[];
  getBillPaidPortion: (bill: UtilityBill) => number;
  stillPayable: number;
  reservesTotal: number;
  exchangeRates?: Record<string, number>;
}): MoneyExplanation {
  const rates = input.exchangeRates ?? { HUF: 1 };
  const currentBalance = round(input.currentBalance);
  const incomeReceived = round(
    budgetCalculations.calculateTotalIncomeReceived(input.incomes, rates),
  );

  const byCategory = new Map<string, number>();
  const byFrame = new Map<string, number>();
  let utilities = 0;
  let debt = 0;
  let insurance = 0;
  let goal = 0;

  for (const tx of budgetCalculations.dedupeDebtInstallmentExpenses(input.expenses)) {
    const spent = budgetCalculations.actualExpenseSpentAmount(tx, rates);
    if (spent === 0) continue;
    const id = String(tx.id);
    if (id.startsWith(DEBT_BUDGET_ID_PREFIX)) {
      debt += spent;
    } else if (id.startsWith(INSURANCE_BUDGET_ID_PREFIX)) {
      insurance += spent;
    } else if (isSavingsGoalTransaction(tx)) {
      goal += spent;
    } else if (tx.isBudget) {
      byFrame.set(tx.description, (byFrame.get(tx.description) ?? 0) + spent);
    } else {
      const category = tx.category?.trim() || 'Egyéb';
      byCategory.set(category, (byCategory.get(category) ?? 0) + spent);
    }
  }

  for (const bill of input.bills) {
    if (hasSettlementDate(bill.paidDate)) utilities += input.getBillPaidPortion(bill);
  }

  const reservesPaid = round(
    input.reserves
      .filter((t) => hasSettlementDate(t.paidDate))
      .reduce((sum, t) => sum + Math.abs(toHuf(t.amount, t.currency, rates)), 0),
  );
  const reservesTotal = round(input.reservesTotal);

  const sorted = (map: Map<string, number>, kind: MoneyExplanationLineKind) =>
    [...map.entries()]
      .map(([label, amount]) => ({ kind, label, amount: round(amount) }))
      .filter((line) => line.amount !== 0)
      .sort((a, b) => b.amount - a.amount);

  const categoryLines = sorted(byCategory, 'category');
  const frameLines = sorted(byFrame, 'frame');
  const frameTotal = frameLines.reduce((sum, line) => sum + line.amount, 0);

  const topCategories = categoryLines.slice(0, 5);
  const restCategories = categoryLines.slice(5);
  const lines: MoneyExplanationLine[] = [
    ...topCategories,
    ...(restCategories.length > 0
      ? [
          {
            kind: 'other-categories' as const,
            label: `További kategóriák (${restCategories.length})`,
            amount: restCategories.reduce((sum, line) => sum + line.amount, 0),
          },
        ]
      : []),
    ...(frameTotal !== 0
      ? [{ kind: 'frame' as const, label: 'Keretes költések (költésnapló)', amount: frameTotal }]
      : []),
    ...(round(utilities) !== 0
      ? [{ kind: 'utilities' as const, label: 'Rezsi', amount: round(utilities) }]
      : []),
    ...(round(debt) !== 0
      ? [{ kind: 'debt' as const, label: 'Tartozás törlesztés', amount: round(debt) }]
      : []),
    ...(round(insurance) !== 0
      ? [{ kind: 'insurance' as const, label: 'Biztosítás', amount: round(insurance) }]
      : []),
    ...(round(goal) !== 0
      ? [{ kind: 'goal' as const, label: 'Megtakarítási célra félretett', amount: round(goal) }]
      : []),
    ...(reservesPaid !== 0
      ? [{ kind: 'reserve' as const, label: 'Tartalékba átvezetve', amount: reservesPaid }]
      : []),
  ]
    .filter((line) => line.amount !== 0)
    .sort((a, b) => b.amount - a.amount);

  const totalOut = lines.reduce((sum, line) => sum + line.amount, 0);
  const stillPayable = round(input.stillPayable);

  return {
    openingDerived: currentBalance - incomeReceived + totalOut,
    incomeReceived,
    lines,
    categoryLines,
    frameLines,
    totalOut,
    currentBalance,
    stillPayable,
    reservesTotal,
    reservesPaid,
    reservesUnpaid: Math.max(0, reservesTotal - reservesPaid),
    stillSpendable: currentBalance - stillPayable - reservesTotal,
  };
}
