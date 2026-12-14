import { describe, expect, it } from 'vitest';
import { computeMerchantBreakdown } from '@/calculations/budget-insights';
import { budgetIncomeCalculations } from '@/calculations/budget-income';
import {
  buildMovementsByAccount,
  computeAnnualSetAside,
  type SavingsAccountWithTaxTag,
} from '@/calculations/savings-insights';
import { compareRecordedIdDesc, mapTransactionsToGroupedFeed } from '@/helpers/budget-feed';
import type { CashTransaction } from '@/types';

function tx(partial: Partial<CashTransaction>): CashTransaction {
  return {
    id: 1,
    type: 'expense',
    description: 'Tétel',
    category: 'Élelmiszer',
    amount: 0,
    dueDate: '2026-12-10',
    paidDate: null,
    isBudget: true,
    isReserve: false,
    ...partial,
  };
}

describe('newest-first date order', () => {
  it('merchant entries: date desc, same-date tie by larger id, spelling kept', () => {
    const breakdown = computeMerchantBreakdown([
      { id: 1, date: '2026-12-10', amount: -1000, reason: 'ALDI' },
      { id: 3, date: '2026-12-10', amount: -2000, reason: 'Aldi' },
      { id: 2, date: '2026-12-12', amount: -3000, reason: 'ALDI' },
    ]);
    expect(breakdown.merchants[0].merchant).toBe('ALDI');
    expect(breakdown.merchants[0].entries.map((e) => e.id)).toEqual([2, 3, 1]);
    expect(breakdown.chronologicalEntries.map((e) => e.id)).toEqual([2, 3, 1]);
  });

  it('budget rows: dueDate desc, same-date tie by larger id', () => {
    const grouped = mapTransactionsToGroupedFeed(
      [
        tx({ id: 1, dueDate: '2026-12-10' }),
        tx({ id: 3, dueDate: '2026-12-10' }),
        tx({ id: 2, dueDate: '2026-12-12' }),
      ],
      'expense',
      false,
      ['Élelmiszer'],
      [],
      () => 0,
    );
    expect(grouped['Élelmiszer'].map((row) => row.id)).toEqual([2, 3, 1]);
  });

  it('movement ids: entry id segment decides the tie', () => {
    const ids = ['inc-2', 'led-5-34', 'led-9-7', 'bill-40'];
    expect([...ids].sort(compareRecordedIdDesc)).toEqual([
      'bill-40',
      'led-5-34',
      'led-9-7',
      'inc-2',
    ]);
  });

  it('savings withdrawals and movements: date desc, tie by larger id', () => {
    const account: SavingsAccountWithTaxTag = {
      id: 1,
      type: 'account',
      institution: 'Bank',
      currency: 'HUF',
      owner: 'Közös',
      count_in_savings: true,
      goalAmount: 0,
      currentAmount: 0,
      targetDate: null,
      ledger: [
        { id: 1, date: '2026-02-10', amount: -1000, reason: 'A' },
        { id: 3, date: '2026-02-10', amount: -2000, reason: 'B' },
        { id: 2, date: '2026-02-12', amount: -3000, reason: 'C' },
      ],
    };
    const annual = computeAnnualSetAside([account], 2026, { HUF: 1 });
    // Months array stays Jan–Dec for time-series consumers; the panel
    // displays it reversed. Withdrawals inside a month are newest first.
    expect(annual.months.map((m) => m.month)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(annual.months[1].withdrawals.map((w) => w.id)).toEqual([2, 3, 1]);

    const groups = buildMovementsByAccount([account], 2026, { HUF: 1 });
    expect(groups[0].entries.map((e) => e.id)).toEqual([2, 3, 1]);
  });

  it('missed income: newest first, period label still oldest – newest', () => {
    const summary = budgetIncomeCalculations.computeMissedIncomeSummary({
      transactions: [
        tx({ id: 1, type: 'income', amount: 100_000, dueDate: '2026-10-05', isBudget: false }),
        tx({ id: 2, type: 'income', amount: 100_000, dueDate: '2026-11-05', isBudget: false }),
      ],
      selectedYear: 2026,
      throughMonth: 12,
      referenceDate: '2026-12-14',
    });
    expect(summary?.items.map((item) => item.transactionId)).toEqual([2, 1]);
    expect(summary?.periodLabel).toContain('október');
    expect(summary?.periodLabel.indexOf('október')).toBeLessThan(
      summary?.periodLabel.indexOf('november') ?? -1,
    );
  });
});
