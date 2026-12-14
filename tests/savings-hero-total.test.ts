import { describe, expect, it } from 'vitest';
import { computeSavingsHeroTotal } from '@/calculations/savings-insights';
import type { Investment, SavingsAccount } from '@/types';

const RATES = { HUF: 1, EUR: 400 };

function account(partial: Partial<SavingsAccount>): SavingsAccount {
  return {
    id: 1,
    type: 'account',
    institution: 'Bank',
    currency: 'HUF',
    owner: 'Közös',
    count_in_savings: true,
    goalAmount: 0,
    currentAmount: 0,
    targetDate: null,
    ledger: [],
    ...partial,
  };
}

function investment(partial: Partial<Investment>): Investment {
  return {
    id: 1,
    name: 'PMÁP',
    type: 'bond',
    principalAmount: 1_000_000,
    annualInterestRate: 0,
    purchaseDate: '2026-01-01',
    maturityDate: null,
    owner: 'Közös',
    countInSavings: true,
    ...partial,
  };
}

describe('savings hero total', () => {
  it('adds counted accounts + goals + investments, converts FX', () => {
    const result = computeSavingsHeroTotal({
      accounts: [
        account({ id: 1, currentAmount: 500_000 }),
        account({ id: 2, type: 'goal', institution: 'Utazás', currentAmount: 200_000 }),
        account({ id: 3, institution: 'Revolut', currency: 'EUR', currentAmount: 100 }),
      ],
      investments: [investment({ principalAmount: 1_000_000 })],
      exchangeRates: RATES,
    });
    expect(result.accountsHuf).toBe(540_000);
    expect(result.goalsHuf).toBe(200_000);
    expect(result.investmentsHuf).toBe(1_000_000);
    expect(result.totalHuf).toBe(1_740_000);
    expect(result.countedAccountCount).toBe(2);
    expect(result.countedGoalCount).toBe(1);
    expect(result.countedInvestmentCount).toBe(1);
    expect(result.excludedCount).toBe(0);
  });

  it('switched-off items are excluded and reported, ledger beats opening', () => {
    const result = computeSavingsHeroTotal({
      accounts: [
        account({
          id: 1,
          currentAmount: 999_999,
          ledger: [
            { id: 1, date: '2026-01-05', amount: 100_000, reason: 'Befizetés' },
            { id: 2, date: '2026-02-05', amount: -30_000, reason: 'Kivétel' },
          ],
        }),
        account({ id: 2, institution: 'Vállalkozás', count_in_savings: false, currentAmount: 800_000 }),
      ],
      investments: [investment({ countInSavings: false, principalAmount: 300_000 })],
      exchangeRates: RATES,
    });
    expect(result.totalHuf).toBe(70_000);
    expect(result.excludedCount).toBe(2);
    expect(result.excludedHuf).toBe(1_100_000);
  });

  it('unknown currency is named and not summed raw', () => {
    const result = computeSavingsHeroTotal({
      accounts: [account({ currency: 'CHF', currentAmount: 1_000 })],
      investments: [],
      exchangeRates: RATES,
    });
    expect(result.missingFxCurrencies).toContain('CHF');
    expect(result.totalHuf).toBe(0);
  });
});
