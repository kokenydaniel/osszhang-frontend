import { describe, expect, it } from 'vitest';
import { budgetCalculations } from '@/calculations/budget';
import type { CashTransaction } from '@/types';

const RATES = { HUF: 1, EUR: 395 };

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

describe('ledgerMovementAmount sign (movements card)', () => {
  it('envelope spending is negative (red minus), not income', () => {
    expect(budgetCalculations.ledgerMovementAmount(tx({}), -12_000, RATES)).toBe(-12_000);
  });

  it('envelope refund is positive (green plus)', () => {
    expect(budgetCalculations.ledgerMovementAmount(tx({}), 3_000, RATES)).toBe(3_000);
  });

  it('savings-goal deposit is money out (negative), withdrawal positive', () => {
    const goal = tx({ id: 'goal-1', isSavingsGoal: true });
    expect(budgetCalculations.ledgerMovementAmount(goal, 50_000, RATES)).toBe(-50_000);
    expect(budgetCalculations.ledgerMovementAmount(goal, -20_000, RATES)).toBe(20_000);
  });

  it('converts currency keeping the sign', () => {
    expect(
      budgetCalculations.ledgerMovementAmount(tx({ currency: 'EUR' }), -10, RATES),
    ).toBe(-3_950);
  });
});
