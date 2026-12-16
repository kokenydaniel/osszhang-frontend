import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BUDGET_YEAR_CHART_COLORS,
  budgetYearCalculations,
  closedMonthsForYear,
  closedPeriodLabel,
} from '../src/calculations/budget-year';
import type { CashTransaction } from '../src/types';

const root = new URL('..', import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), 'utf8');

function expense(id: number, dueDate: string, amount: number): CashTransaction {
  return {
    id,
    walletId: null,
    type: 'expense',
    description: 'Tétel',
    category: 'Egyéb',
    amount,
    dueDate,
    paidDate: dueDate,
    isBudget: false,
    isReserve: false,
  } as CashTransaction;
}

describe('annual view partial-year math', () => {
  it('closed months: past year 12, current year elapsed months, future 0', () => {
    const now = new Date(2026, 11, 16);
    expect(closedMonthsForYear(2025, now)).toEqual({ closedMonths: 12, partialMonth: null });
    expect(closedMonthsForYear(2026, now)).toEqual({ closedMonths: 11, partialMonth: 12 });
    expect(closedMonthsForYear(2027, now)).toEqual({ closedMonths: 0, partialMonth: null });
    expect(closedPeriodLabel(11)).toBe('január–november');
  });

  it('year-over-year compares the same closed period, never partial vs full', () => {
    const year = new Date().getFullYear();
    const snapshot = budgetYearCalculations.computeYearSnapshot({
      transactions: [
        expense(1, `${year}-01-10`, 100000),
        expense(2, `${year - 1}-01-10`, 80000),
        // Previous December must not enter a Jan–closed-months comparison
        // unless December itself is already closed.
        expense(3, `${year - 1}-12-10`, 500000),
      ],
      goalRows: [],
      bills: [],
      debts: [],
      savings: [],
      year,
      categories: ['Egyéb'],
      debtCategoryPattern: 'hitel',
      getBillPortion: () => 0,
      includeDebts: false,
      includeSavings: false,
    });
    if (snapshot.closedMonths < 12) {
      expect(snapshot.totalExpensePreviousYear).toBe(80000);
      expect(snapshot.yearOverYearDelta).toBe(20000);
    }
    const insights = budgetYearCalculations.buildYearInsights(snapshot, year);
    const avg = insights.find((i) => i.title === 'Átlagos havi kiadás');
    expect(avg?.hint).toContain('lezárt hónap');
    expect(insights.find((i) => i.title === 'Pluszos hónapok')?.value).toContain(
      `/ ${snapshot.closedMonths}`,
    );
  });

  it('debt and savings movement are green, income/expense are blue shades', () => {
    expect(BUDGET_YEAR_CHART_COLORS.debt).toBe('#15803D');
    expect(BUDGET_YEAR_CHART_COLORS.savings).toBe('#15803D');
    expect(BUDGET_YEAR_CHART_COLORS.income).toBe('#1673C4');
    expect(BUDGET_YEAR_CHART_COLORS.expense).toBe('#9DB9D6');
  });
});

describe('annual view layout (approved preview)', () => {
  const tab = read('src/components/budget/budget-year-tab.tsx');
  const extra = read('src/components/budget/budget-year-extra-panels.tsx');
  const insights = read('src/components/budget/budget-year-insights-panel.tsx');
  const page = read('src/components/budget/budget-page.tsx');

  it('stacked in financial order, no side-by-side columns or empty space', () => {
    expect(tab).not.toContain('lg:grid-cols-5');
    expect(tab).not.toContain('lg:order-');
    expect(extra).not.toContain('lg:grid-cols-2');
    const order = [
      'BudgetYearMissedIncomePanel',
      'Bevétel és kiadás havonta',
      'Mire ment el?',
      'BudgetYearIncomePanel',
      'BudgetYearDebtsSavingsPanel',
      'BudgetYearLedgerPanel',
      'BudgetYearInsightsPanel',
      'BudgetYearAiPanel',
    ].map((needle) => tab.indexOf(needle, tab.indexOf('return (')));
    expect(order.every((pos, i) => pos >= 0 && (i === 0 || pos > order[i - 1]))).toBe(true);
  });

  it('summary KPIs replace the duplicated metric strip', () => {
    expect(page).not.toContain('yearData.yearMetrics');
    expect(tab).toContain('Megtakarítási arány');
    expect(tab).toContain('lezárt hónap');
    expect(tab).toContain('Összes kategória');
  });

  it('missed income is one line with modal, savings details collapsed', () => {
    expect(extra).toContain('várt bevétel nem folyt be');
    expect(extra).toContain('<Modal');
    expect(extra).toContain('Havi részletek és kivételi okok');
    expect(extra).toContain('aria-expanded={savingsOpen}');
    expect(extra).toContain('BUDGET_YEAR_CHART_COLORS.debt');
  });

  it('insights are compact rows, not large cards', () => {
    expect(insights).not.toContain('xl:grid-cols-3');
    expect(insights).toContain('border-b');
  });
});
