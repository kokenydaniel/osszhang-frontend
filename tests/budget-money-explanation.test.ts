import { describe, expect, it } from 'vitest';
import { buildMoneyExplanation } from '@/components/budget/budget-money-explanation';
import type { CashTransaction, UtilityBill } from '@/types';

function tx(partial: Partial<CashTransaction>): CashTransaction {
  return {
    id: 1,
    type: 'expense',
    description: 'Tétel',
    category: 'Egyéb',
    amount: 0,
    dueDate: '2026-12-10',
    paidDate: null,
    ...partial,
  };
}

function bill(partial: Partial<UtilityBill>): UtilityBill {
  return {
    id: 1,
    type: 'Villany',
    total: 0,
    dueDate: '2026-12-10',
    paidDate: null,
    paidBy: null,
    paidByUserId: null,
    splitRule: 'shared',
    partnerSharePercent: 50,
    ...partial,
  };
}

describe('buildMoneyExplanation', () => {
  it('waterfall reaches the current balance with every forint counted once', () => {
    const explanation = buildMoneyExplanation({
      currentBalance: 500_000,
      incomes: [
        tx({ id: 1, type: 'income', category: 'Fizetés', amount: 800_000, paidDate: '2026-12-01' }),
        // Unpaid income does not move the balance yet.
        tx({ id: 2, type: 'income', category: 'Fizetés', amount: 100_000 }),
      ],
      expenses: [
        tx({ id: 3, category: 'Élelmiszer', amount: 60_000, paidDate: '2026-12-03' }),
        tx({ id: 4, category: 'Autó', amount: 20_000, paidDate: '2026-12-04' }),
        // Unpaid expense: still payable, not an outflow line.
        tx({ id: 5, category: 'Autó', amount: 30_000 }),
        // Frame: költésnapló net (spending negative, refund positive).
        tx({
          id: 6,
          description: 'Kaja keret',
          category: 'Élelmiszer',
          amount: 100_000,
          isBudget: true,
          subItems: [
            { id: 1, date: '2026-12-02', reason: 'Bolt', amount: -40_000 },
            { id: 2, date: '2026-12-05', reason: 'Visszatérítés', amount: 5_000 },
          ],
        }),
        // Virtual debt installment duplicated by a real paid expense:
        // only the real one counts, once, as its category.
        tx({
          id: 'debt-installment-7-2026-12',
          description: 'Lakáshitel — részlet',
          category: 'Hitel',
          amount: 150_000,
          paidDate: '2026-12-06',
        }),
        tx({
          id: 8,
          description: 'Lakáshitel törlesztés',
          category: 'Hitel',
          amount: 150_000,
          paidDate: '2026-12-06',
        }),
        tx({
          id: 'insurance-premium-3-2026-12',
          description: 'Biztosítás',
          category: 'Biztosítás',
          amount: 25_000,
          paidDate: '2026-12-07',
        }),
        tx({
          id: 'goal-9',
          description: 'Cél: Utazás',
          category: 'Megtakarítás',
          amount: 50_000,
          isBudget: true,
          isSavingsGoal: true,
          subItems: [{ id: 3, date: '2026-12-08', reason: 'Befizetés', amount: 50_000 }],
        }),
      ],
      reserves: [
        tx({ id: 10, isReserve: true, amount: 70_000, paidDate: '2026-12-02' }),
        tx({ id: 11, isReserve: true, amount: 30_000 }),
      ],
      bills: [
        bill({ id: 1, total: 40_000, paidDate: '2026-12-09' }),
        bill({ id: 2, type: 'Gáz', total: 20_000 }),
      ],
      // Split: only our half left the account.
      getBillPaidPortion: (b) => b.total / 2,
      stillPayable: 95_000,
      reservesTotal: 100_000,
    });

    expect(explanation.incomeReceived).toBe(800_000);
    // 60k + 20k categories, 35k frame net, 150k debt (once), 25k
    // insurance, 50k goal, 20k rezsi portion, 70k paid reserve.
    expect(explanation.totalOut).toBe(430_000);
    expect(explanation.openingDerived).toBe(500_000 - 800_000 + 430_000);
    expect(
      explanation.openingDerived + explanation.incomeReceived - explanation.totalOut,
    ).toBe(explanation.currentBalance);
    // Biggest first.
    expect(explanation.lines[0]).toMatchObject({ label: 'Hitel', amount: 150_000 });
    expect(explanation.lines.find((l) => l.kind === 'frame')?.amount).toBe(35_000);
    expect(explanation.lines.find((l) => l.kind === 'utilities')?.amount).toBe(20_000);
    expect(explanation.lines.find((l) => l.kind === 'reserve')?.amount).toBe(70_000);
    expect(explanation.reservesUnpaid).toBe(30_000);
    expect(explanation.stillSpendable).toBe(500_000 - 95_000 - 100_000);
  });

  it('aggregates categories beyond the top 5', () => {
    const expenses = [70, 60, 50, 40, 30, 20, 10].map((amount, i) =>
      tx({
        id: i + 1,
        category: `Kategória ${i + 1}`,
        amount: amount * 1000,
        paidDate: '2026-12-03',
      }),
    );
    const explanation = buildMoneyExplanation({
      currentBalance: 0,
      incomes: [],
      expenses,
      reserves: [],
      bills: [],
      getBillPaidPortion: () => 0,
      stillPayable: 0,
      reservesTotal: 0,
    });

    expect(explanation.categoryLines).toHaveLength(7);
    expect(explanation.lines).toHaveLength(6);
    expect(explanation.lines.at(-1)).toMatchObject({
      kind: 'other-categories',
      amount: 30_000,
    });
    expect(explanation.totalOut).toBe(280_000);
    expect(explanation.openingDerived).toBe(280_000);
  });
});
