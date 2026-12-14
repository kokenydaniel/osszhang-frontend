import { describe, expect, it } from 'vitest';
import {
  computeDashboardNetWorth,
  computeEmergencyFund,
  computeEmergencyReserve,
  computeGoalOrder,
  computeNetWorth,
  computeNetWorthMovements,
  computeSavingsRate,
  computeStressTest,
  computeTaxAdvantagedAmount,
  findExpensiveDebt,
  receivableOutstandingHuf,
  type NetWorthInput,
} from '@/calculations/net-worth';
import type { Debt, Investment, SavingsAccount } from '@/types';
import type { ReceivableContact } from '@/types/receivables';

const RATES = { HUF: 1, EUR: 400 };

function account(partial: Partial<SavingsAccount>): SavingsAccount {
  return {
    id: 1,
    type: 'account',
    institution: 'Bankszámla',
    currency: 'HUF',
    owner: '',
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
    principalAmount: 0,
    annualInterestRate: 0,
    purchaseDate: '2026-01-01',
    maturityDate: null,
    owner: '',
    countInSavings: true,
    // Manual current value keeps the value deterministic (no clock).
    currentValue: 0,
    ...partial,
  };
}

function debt(partial: Partial<Debt>): Debt {
  return {
    id: 1,
    name: 'Hitel',
    targetAmount: 0,
    paidAmount: 0,
    status: 'Van még',
    ...partial,
  };
}

function contact(partial: Partial<ReceivableContact>): ReceivableContact {
  return {
    id: 1,
    name: 'Ismerős',
    note: null,
    totalLent: 0,
    totalRepaid: 0,
    outstanding: 0,
    isSettled: false,
    entries: [],
    ...partial,
  };
}

function input(partial: Partial<NetWorthInput>): NetWorthInput {
  return {
    accounts: [],
    investments: [],
    receivableContacts: [],
    debts: [],
    exchangeRates: RATES,
    ...partial,
  };
}

describe('net worth breakdown', () => {
  it('accounts + investments + receivables − debts, FX converted', () => {
    const result = computeNetWorth(
      input({
        accounts: [
          account({ id: 1, currentAmount: 1_000_000 }),
          account({ id: 2, currency: 'EUR', currentAmount: 1_000 }),
        ],
        investments: [investment({ currentValue: 500_000 })],
        receivableContacts: [
          contact({
            entries: [
              {
                id: 1,
                receivableContactId: 1,
                entryType: 'lent',
                amount: 100,
                currency: 'EUR',
                source: 'cash',
                entryDate: '2026-11-01',
                note: null,
              },
              {
                id: 2,
                receivableContactId: 1,
                entryType: 'repaid',
                amount: 10_000,
                currency: 'HUF',
                source: 'cash',
                entryDate: '2026-12-01',
                note: null,
              },
            ],
          }),
        ],
        debts: [debt({ targetAmount: 2_000_000, paidAmount: 500_000 })],
      }),
    );
    expect(result.accountsTotal).toBe(1_400_000);
    expect(result.investmentsTotal).toBe(500_000);
    expect(result.receivablesTotal).toBe(30_000);
    expect(result.debtsTotal).toBe(1_500_000);
    expect(result.assetsTotal).toBe(1_930_000);
    expect(result.netWorth).toBe(430_000);
    expect(result.hasAnyData).toBe(true);
  });

  it('respects count_in_savings: flagged-out (business) money stays out, reported', () => {
    const result = computeNetWorth(
      input({
        accounts: [
          account({ id: 1, currentAmount: 100_000 }),
          account({ id: 2, institution: 'Vállalkozás', currentAmount: 900_000, count_in_savings: false }),
        ],
        investments: [investment({ currentValue: 50_000, countInSavings: false })],
      }),
    );
    expect(result.accountsTotal).toBe(100_000);
    expect(result.investmentsTotal).toBe(0);
    expect(result.netWorth).toBe(100_000);
    expect(result.excludedTotal).toBe(950_000);
    expect(result.excludedCount).toBe(2);
  });

  it('account balance is the signed movement sum when movements exist', () => {
    const result = computeNetWorth(
      input({
        accounts: [
          account({
            currentAmount: 999_999,
            ledger: [
              { id: 1, date: '2026-11-01', amount: 100_000, reason: 'befizetés' },
              { id: 2, date: '2026-12-01', amount: -30_000, reason: 'kivét' },
            ],
          }),
        ],
      }),
    );
    expect(result.accountsTotal).toBe(70_000);
  });

  it('unknown currency is excluded and reported, never 1:1', () => {
    const result = computeNetWorth(
      input({ accounts: [account({ currency: 'CHF', currentAmount: 1_000 })] }),
    );
    expect(result.accountsTotal).toBe(0);
    expect(result.missingFxCurrencies).toEqual(['CHF']);
  });

  it('debt remaining is floored per debt; overpaid debt is not an asset', () => {
    const result = computeNetWorth(
      input({ debts: [debt({ targetAmount: 100_000, paidAmount: 150_000 })] }),
    );
    expect(result.debtsTotal).toBe(0);
    expect(result.netWorth).toBe(0);
  });

  it('receivable without entries falls back to stored outstanding', () => {
    expect(receivableOutstandingHuf(contact({ outstanding: 42_000 }), RATES)).toBe(42_000);
  });

  it('no records at all: hasAnyData false (empty state, not a fake zero story)', () => {
    const result = computeNetWorth(input({}));
    expect(result.hasAnyData).toBe(false);
    expect(result.netWorth).toBe(0);
  });

  it('liquid accounts and goals are split, so earmarked money is visible', () => {
    const result = computeNetWorth(
      input({
        accounts: [
          account({ id: 1, currentAmount: 400_000 }),
          account({ id: 2, type: 'goal', institution: 'Nyaralás', currentAmount: 250_000 }),
          account({ id: 3, type: 'goal', institution: 'Autó', currentAmount: 50_000, count_in_savings: false }),
        ],
      }),
    );
    expect(result.liquidAccountsTotal).toBe(400_000);
    expect(result.goalsTotal).toBe(250_000);
    expect(result.accountsTotal).toBe(650_000);
    expect(result.netWorth).toBe(650_000);
  });
});

describe('monthly movements', () => {
  const data = input({
    accounts: [
      account({
        ledger: [
          { id: 1, date: '2026-10-05', amount: 50_000, reason: '' },
          { id: 2, date: '2026-12-03', amount: 120_000, reason: '' },
          { id: 3, date: '2026-12-20', amount: -20_000, reason: '' },
        ],
      }),
      account({
        id: 2,
        count_in_savings: false,
        ledger: [{ id: 4, date: '2026-12-01', amount: 999_000, reason: '' }],
      }),
    ],
    receivableContacts: [
      contact({
        entries: [
          {
            id: 1,
            receivableContactId: 1,
            entryType: 'lent',
            amount: 30_000,
            currency: 'HUF',
            source: 'cash',
            entryDate: '2026-12-10',
            note: null,
          },
        ],
      }),
    ],
    debts: [
      debt({
        targetAmount: 1_000_000,
        paidAmount: 40_000,
        installmentPayments: [
          { period: '2026-12', paidAt: '2026-12-15', amount: 40_000, source: 'budget' },
          { period: '2027-01', paidAt: null, amount: 40_000, source: 'budget' },
        ],
      }),
    ],
  });

  it('chronological series ending at the reference month', () => {
    const months = computeNetWorthMovements({ ...data, year: 2026, month: 12, monthsBack: 3 });
    expect(months.map((m) => `${m.year}-${m.month}`)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(months[0].total).toBe(50_000);
    expect(months[1].hasMovements).toBe(false);
    expect(months[1].total).toBe(0);
  });

  it('current month: savings + receivables + debt repaid, flagged-out excluded', () => {
    const months = computeNetWorthMovements({ ...data, year: 2026, month: 12 });
    const current = months[months.length - 1];
    expect(current.savingsGrossPutAside).toBe(120_000);
    expect(current.savingsWithdrawals).toBe(20_000);
    expect(current.savingsMovement).toBe(100_000);
    expect(current.receivablesMovement).toBe(30_000);
    expect(current.debtRepaid).toBe(40_000);
    expect(current.total).toBe(170_000);
  });

  it('crosses the year boundary', () => {
    const months = computeNetWorthMovements({ ...data, year: 2027, month: 1, monthsBack: 3 });
    expect(months.map((m) => `${m.year}-${m.month}`)).toEqual(['2026-11', '2026-12', '2027-1']);
  });
});

describe('emergency reserve and fund', () => {
  it('prefers a record named vésztartalék', () => {
    const reserve = computeEmergencyReserve(
      input({
        accounts: [
          account({ id: 1, currentAmount: 500_000 }),
          account({ id: 2, type: 'goal', institution: 'Vésztartalék', currentAmount: 300_000 }),
        ],
      }),
    );
    expect(reserve).toMatchObject({ amount: 300_000, source: 'named' });
    expect(reserve.components).toEqual([
      { name: 'Vésztartalék', amount: 300_000, kind: 'goal' },
    ]);
  });

  it('otherwise liquid non-goal accounts; goal money is earmarked', () => {
    const reserve = computeEmergencyReserve(
      input({
        accounts: [
          account({ id: 1, currentAmount: 500_000 }),
          account({ id: 2, type: 'goal', institution: 'Nyaralás', currentAmount: 300_000 }),
          account({ id: 3, currentAmount: 900_000, count_in_savings: false }),
        ],
      }),
    );
    expect(reserve).toMatchObject({ amount: 500_000, source: 'liquid-accounts' });
    // Every liquid account behind the figure is listed; the goal and
    // the flagged-out account are not part of the reserve.
    expect(reserve.components).toEqual([
      { name: 'Bankszámla', amount: 500_000, kind: 'account' },
    ]);
  });

  it('months covered, target and missing amount', () => {
    const fund = computeEmergencyFund({ reserve: 900_000, monthlyFixedCosts: 300_000 });
    expect(fund.monthsCovered).toBe(3);
    expect(fund.targetAmount).toBe(1_800_000);
    expect(fund.missingAmount).toBe(900_000);
    expect(fund.percentOfTarget).toBe(50);
  });

  it('no fixed costs: unknown, not zero months', () => {
    const fund = computeEmergencyFund({ reserve: 900_000, monthlyFixedCosts: 0 });
    expect(fund.monthsCovered).toBeNull();
    expect(fund.missingAmount).toBeNull();
  });
});

describe('savings rate', () => {
  it('headline is gross set aside over income; net is shown alongside', () => {
    const rate = computeSavingsRate({
      grossPutAside: 150_000,
      withdrawals: 30_000,
      incomeReceived: 800_000,
    });
    expect(rate.netPutAside).toBe(120_000);
    expect(rate.grossPercent).toBe(18.8);
    expect(rate.netPercent).toBe(15);
  });

  it('quoted shape: large set-aside paid back out is not "0,2% saved"', () => {
    // Net +1 749 on 1 146 121 income read as 0,2% under the old
    // net-only rate even though 300 000 was set aside in the month.
    const rate = computeSavingsRate({
      grossPutAside: 300_000,
      withdrawals: 298_251,
      incomeReceived: 1_146_121,
    });
    expect(rate.netPutAside).toBe(1_749);
    expect(rate.netPercent).toBe(0.2);
    expect(rate.grossPercent).toBe(26.2);
  });

  it('internal transfer inflates gross and withdrawals, never the net', () => {
    const before = computeSavingsRate({
      grossPutAside: 100_000,
      withdrawals: 0,
      incomeReceived: 800_000,
    });
    const afterTransfer = computeSavingsRate({
      grossPutAside: 100_000 + 200_000,
      withdrawals: 200_000,
      incomeReceived: 800_000,
    });
    expect(afterTransfer.netPutAside).toBe(before.netPutAside);
    expect(afterTransfer.netPercent).toBe(before.netPercent);
    expect(afterTransfer.grossPercent).toBeGreaterThan(before.grossPercent ?? 0);
  });

  it('withdrawal month: gross still positive, net rate negative; no income is unknown', () => {
    const rate = computeSavingsRate({
      grossPutAside: 10_000,
      withdrawals: 50_000,
      incomeReceived: 800_000,
    });
    expect(rate.grossPercent).toBe(1.3);
    expect(rate.netPercent).toBe(-5);
    const noIncome = computeSavingsRate({
      grossPutAside: 40_000,
      withdrawals: 0,
      incomeReceived: 0,
    });
    expect(noIncome.grossPercent).toBeNull();
    expect(noIncome.netPercent).toBeNull();
  });
});

describe('goal order', () => {
  const emergencyShort = computeEmergencyFund({ reserve: 300_000, monthlyFixedCosts: 300_000 });
  const emergencyDone = computeEmergencyFund({ reserve: 2_000_000, monthlyFixedCosts: 300_000 });

  it('emergency first while it is short', () => {
    const steps = computeGoalOrder({
      emergency: emergencyShort,
      debts: [debt({ targetAmount: 100_000, annualInterestRate: 25 })],
      taxAdvantagedAmount: null,
      investmentsTotal: 0,
    });
    expect(steps.map((s) => s.id)).toEqual([
      'emergency',
      'expensive-debt',
      'tax-advantaged',
      'investment',
    ]);
    expect(steps[0].status).toBe('next');
    expect(steps[1].status).toBe('pending');
    expect(steps[2].status).toBe('unknown');
  });

  it('expensive debt is next once the reserve is full, with its monthly interest cost', () => {
    const steps = computeGoalOrder({
      emergency: emergencyDone,
      debts: [
        debt({ id: 1, name: 'Lakáshitel', targetAmount: 10_000_000, annualInterestRate: 6 }),
        debt({ id: 2, name: 'Hitelkártya', targetAmount: 600_000, annualInterestRate: 30 }),
      ],
      taxAdvantagedAmount: null,
      investmentsTotal: 0,
    });
    expect(steps[0].status).toBe('done');
    expect(steps[1].status).toBe('next');
    expect(steps[1].expensiveDebt).toMatchObject({
      name: 'Hitelkártya',
      remaining: 600_000,
      monthlyInterestCost: 15_000,
    });
  });

  it('cheap recorded debt is done; unrecorded rate is unknown, never guessed', () => {
    const cheap = computeGoalOrder({
      emergency: emergencyDone,
      debts: [debt({ targetAmount: 10_000_000, annualInterestRate: 6 })],
      taxAdvantagedAmount: 100_000,
      investmentsTotal: 0,
    });
    expect(cheap[1].status).toBe('done');
    expect(cheap[1].highestDebtRate).toBe(6);
    expect(cheap[2].status).toBe('next');

    const unknown = computeGoalOrder({
      emergency: emergencyDone,
      debts: [debt({ targetAmount: 10_000_000 })],
      taxAdvantagedAmount: null,
      investmentsTotal: 0,
    });
    expect(unknown[1].status).toBe('next');
    expect(unknown[1].expensiveDebt).toBeNull();
    expect(unknown[1].highestDebtRate).toBeNull();
  });

  it('findExpensiveDebt ignores settled debts', () => {
    const { expensive, highestRate } = findExpensiveDebt([
      debt({ targetAmount: 100_000, paidAmount: 100_000, annualInterestRate: 40 }),
    ]);
    expect(expensive).toBeNull();
    expect(highestRate).toBeNull();
  });
});

describe('tax-advantaged detection', () => {
  it('finds NYESZ / egészségpénztár records by name', () => {
    expect(
      computeTaxAdvantagedAmount(
        input({
          accounts: [account({ institution: 'Egészségpénztár', currentAmount: 80_000 })],
          investments: [investment({ name: 'NYESZ', currentValue: 200_000 })],
        }),
      ),
    ).toBe(280_000);
  });

  it('null when nothing is recorded (not zero)', () => {
    expect(
      computeTaxAdvantagedAmount(input({ accounts: [account({ currentAmount: 1 })] })),
    ).toBeNull();
  });
});

describe('stress test', () => {
  it('three months without income against the reserve', () => {
    const stress = computeStressTest({ reserve: 900_000, monthlyFixedCosts: 300_000 });
    expect(stress.totalFixedCosts).toBe(900_000);
    expect(stress.monthsCovered).toBe(3);
    expect(stress.reserveAfter).toBe(0);
    expect(stress.survives).toBe(true);
  });

  it('shortfall is explicit when the reserve runs out', () => {
    const stress = computeStressTest({ reserve: 500_000, monthlyFixedCosts: 300_000 });
    expect(stress.reserveAfter).toBe(-400_000);
    expect(stress.shortfall).toBe(400_000);
    expect(stress.survives).toBe(false);
  });

  it('no fixed costs: unknown', () => {
    const stress = computeStressTest({ reserve: 500_000, monthlyFixedCosts: 0 });
    expect(stress.survives).toBeNull();
    expect(stress.totalFixedCosts).toBeNull();
  });
});

describe('aggregator', () => {
  it('combines breakdown, movement, reserve, rate, order and stress', () => {
    const result = computeDashboardNetWorth({
      ...input({
        accounts: [
          account({
            institution: 'Vésztartalék',
            type: 'goal',
            ledger: [{ id: 1, date: '2026-12-02', amount: 900_000, reason: '' }],
          }),
        ],
        debts: [debt({ targetAmount: 600_000, annualInterestRate: 30 })],
      }),
      year: 2026,
      month: 12,
      monthlyFixedCosts: 300_000,
      incomeReceived: 900_000,
    });
    expect(result.breakdown.netWorth).toBe(300_000);
    expect(result.currentMonthMovement.savingsMovement).toBe(900_000);
    expect(result.reserve.source).toBe('named');
    expect(result.emergency.monthsCovered).toBe(3);
    expect(result.savingsRate.grossPutAside).toBe(900_000);
    expect(result.savingsRate.withdrawals).toBe(0);
    expect(result.savingsRate.grossPercent).toBe(100);
    expect(result.savingsRate.netPercent).toBe(100);
    expect(result.goalOrder[0].status).toBe('next');
    expect(result.stressTest.survives).toBe(true);
  });
});
