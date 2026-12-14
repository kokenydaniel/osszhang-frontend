import { describe, expect, it } from 'vitest';
import {
  buildMovementsByAccount,
  computeAnnualSetAside,
  computeRealReturn,
  computeTaxOptimization,
  detectTaxAdvantageKind,
  type SavingsAccountWithTaxTag,
} from '@/calculations/savings-insights';
import {
  computeDebtCost,
  computeTotalDebtCost,
  debtStatusBadge,
  simulateAmortisation,
  simulateExtraPayment,
} from '@/calculations/debt-cost';
import { debtsCalculations } from '@/calculations/debts';
import {
  computeCoverageSummary,
  computePolicyCoverage,
  type InsurancePolicyWithCoverage,
} from '@/calculations/insurance-coverage';
import type { Debt, Investment } from '@/types';

const RATES = { HUF: 1, EUR: 400 };
const TODAY = '2026-12-14';

function account(partial: Partial<SavingsAccountWithTaxTag>): SavingsAccountWithTaxTag {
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

function entry(id: number, date: string, amount: number, reason = 'Befizetés') {
  return { id, date, amount, reason };
}

describe('tax optimization', () => {
  it('recognises kinds by tag first, then by name (NYESZ before nyugdíj)', () => {
    expect(detectTaxAdvantageKind(account({ institution: 'NYESZ számla' }))).toBe('nyesz');
    expect(
      detectTaxAdvantageKind(account({ institution: 'Önkéntes Nyugdíjpénztár' })),
    ).toBe('voluntary_pension');
    expect(detectTaxAdvantageKind(account({ institution: 'Egészségpénztár' }))).toBe(
      'health_fund',
    );
    expect(
      detectTaxAdvantageKind(
        account({ institution: 'Nyugdíjpénztár', taxAdvantageType: 'health_fund' }),
      ),
    ).toBe('health_fund');
    expect(detectTaxAdvantageKind(account({ institution: 'Revolut' }))).toBeNull();
  });

  it('sums this year deposits only, caps refund and shows remaining to max', () => {
    const result = computeTaxOptimization(
      [
        account({
          institution: 'Önkéntes nyugdíjpénztár',
          ledger: [
            entry(1, '2026-01-10', 300_000),
            entry(2, '2026-06-10', 200_000),
            entry(3, '2025-12-10', 500_000), // last year: excluded
            entry(4, '2026-07-01', -50_000, 'Kivét'), // withdrawal: not a payment
          ],
        }),
      ],
      2026,
      RATES,
    );
    const pension = result.rows.find((r) => r.rule.kind === 'voluntary_pension');
    expect(pension?.paidThisYearHuf).toBe(500_000);
    expect(pension?.refundHuf).toBe(100_000);
    expect(pension?.remainingToMaxHuf).toBe(250_000);
    expect(pension?.extraRefundHuf).toBe(50_000);
    expect(result.totalRefundHuf).toBe(100_000);
    expect(result.hasAnyAccount).toBe(true);
  });

  it('applies per-kind and combined caps', () => {
    const maxed = (id: number, institution: string) =>
      account({ id, institution, ledger: [entry(id, '2026-03-01', 1_000_000)] });
    const result = computeTaxOptimization(
      [maxed(1, 'Nyugdíjpénztár'), maxed(2, 'Egészségpénztár'), maxed(3, 'NYESZ')],
      2026,
      RATES,
    );
    // 150k + 150k + 100k = 400k before the 280k combined cap.
    expect(result.refundBeforeCombinedCapHuf).toBe(400_000);
    expect(result.totalRefundHuf).toBe(280_000);
    expect(result.combinedCapApplied).toBe(true);
    expect(result.rows.every((r) => r.isMaxedOut)).toBe(true);
  });

  it('reports no recognised account instead of inventing payments', () => {
    const result = computeTaxOptimization([account({ institution: 'Bank' })], 2026, RATES);
    expect(result.hasAnyAccount).toBe(false);
    expect(result.totalRefundHuf).toBe(0);
  });
});

describe('real return', () => {
  const inv = (partial: Partial<Investment>): Investment => ({
    id: 1,
    name: 'PMÁP',
    type: 'bond',
    principalAmount: 1_000_000,
    annualInterestRate: 7,
    purchaseDate: '2026-01-01',
    maturityDate: null,
    owner: 'Közös',
    countInSavings: true,
    ...partial,
  });

  it('subtracts the inflation assumption and weights by principal', () => {
    const result = computeRealReturn(
      [
        inv({ id: 1, principalAmount: 3_000_000, annualInterestRate: 7 }),
        inv({ id: 2, name: 'DKJ', principalAmount: 1_000_000, annualInterestRate: 3 }),
        inv({ id: 3, name: 'Ismeretlen', annualInterestRate: 0 }),
      ],
      4,
    );
    expect(result.rows).toHaveLength(2);
    expect(result.unratedCount).toBe(1);
    expect(result.weightedNominalPercent).toBeCloseTo(6);
    expect(result.weightedRealPercent).toBeCloseTo(2);
    expect(result.rows[0].realPercent).toBe(3);
  });

  it('returns null averages when nothing is rated', () => {
    const result = computeRealReturn([inv({ annualInterestRate: 0 })], 4);
    expect(result.weightedNominalPercent).toBeNull();
    expect(result.weightedRealPercent).toBeNull();
  });
});

describe('annual set-aside and movements', () => {
  const accounts = [
    account({
      id: 1,
      institution: 'Bank',
      ledger: [
        entry(2, '2026-02-05', -30_000, 'Autó javítás'),
        entry(1, '2026-01-05', 100_000),
        entry(3, '2026-02-01', 50_000),
      ],
    }),
    account({
      id: 2,
      institution: 'Vállalkozás',
      count_in_savings: false,
      ledger: [entry(4, '2026-01-05', 999_000)],
    }),
  ];

  it('breaks the year down by month with every withdrawal reason', () => {
    const result = computeAnnualSetAside(accounts, 2026, RATES);
    expect(result.accountCount).toBe(1);
    expect(result.months[0]).toMatchObject({ depositedHuf: 100_000, netHuf: 100_000 });
    expect(result.months[1].depositedHuf).toBe(50_000);
    expect(result.months[1].withdrawnHuf).toBe(30_000);
    expect(result.months[1].withdrawals).toEqual([
      { id: 2, date: '2026-02-05', accountName: 'Bank', reason: 'Autó javítás', amountHuf: 30_000 },
    ]);
    expect(result.totalNetHuf).toBe(120_000);
  });

  it('lists movements newest first per account', () => {
    const groups = buildMovementsByAccount(accounts, 2026, RATES);
    expect(groups).toHaveLength(1);
    expect(groups[0].entries.map((e) => e.date)).toEqual([
      '2026-02-05',
      '2026-02-01',
      '2026-01-05',
    ]);
    expect(groups[0].netHuf).toBe(120_000);
  });
});

function debt(partial: Partial<Debt>): Debt {
  return {
    id: 1,
    name: 'Hitel',
    targetAmount: 1_200_000,
    paidAmount: 200_000,
    annualInterestRate: 12,
    minimumPayment: 100_000,
    dueDay: 10,
    status: 'Van még',
    ...partial,
  };
}

describe('debt true cost', () => {
  it('amortises month by month with a smaller final payment', () => {
    // 1 000 000 at 12%/yr, 100 000/month: 11 months, interest < 100 000.
    const sim = simulateAmortisation(1_000_000, 12, 100_000);
    expect(sim.months).toBe(11);
    expect(sim.totalInterest).toBeGreaterThan(50_000);
    expect(sim.totalInterest).toBeLessThan(100_000);
    expect(sim.isUnderwater).toBe(false);
  });

  it('zero rate finishes with zero interest', () => {
    expect(simulateAmortisation(300_000, 0, 100_000)).toMatchObject({
      months: 3,
      totalInterest: 0,
    });
  });

  it('flags underwater payments and the minimum viable payment', () => {
    const cost = computeDebtCost(debt({ minimumPayment: 5_000 }), TODAY);
    expect(cost.status).toBe('underwater');
    expect(cost.remainingInterest).toBeNull();
    expect(cost.minimumViablePayment).toBe(10_001);
  });

  it('missing rate or payment is missing data, not a number', () => {
    expect(computeDebtCost(debt({ annualInterestRate: null }), TODAY).status).toBe(
      'missing-rate',
    );
    expect(computeDebtCost(debt({ minimumPayment: null }), TODAY).status).toBe(
      'missing-payment',
    );
    const total = computeTotalDebtCost(
      [debt({}), debt({ id: 2, annualInterestRate: null })],
      TODAY,
    );
    expect(total.excluded).toHaveLength(1);
    expect(total.totalRemaining).toBe(2_000_000);
    expect(total.totalRemainingInterest).toBeGreaterThan(0);
  });

  it('extra payment saves months and interest', () => {
    const sim = simulateExtraPayment(debt({}), 100_000, TODAY);
    expect(sim).not.toBeNull();
    expect(sim?.monthsSaved).toBeGreaterThan(0);
    expect(sim?.interestSaved).toBeGreaterThan(0);
    expect(sim?.newMonths).toBeLessThan(11);
  });

  it('extra payment can rescue an underwater debt without fake savings', () => {
    const sim = simulateExtraPayment(debt({ minimumPayment: 5_000 }), 100_000, TODAY);
    expect(sim?.baseUnderwater).toBe(true);
    expect(sim?.monthsSaved).toBeNull();
    expect(sim?.interestSaved).toBeNull();
    expect(sim?.newMonths).toBeGreaterThan(0);
  });

  it('monthly minimum counts active debts only, not paid-off instalments', () => {
    const active = debt({});
    const paidOff = debt({ id: 2, paidAmount: 1_200_000, minimumPayment: 50_000 });
    const summary = debtsCalculations.buildSummaryMetrics(
      [active, paidOff],
      debtsCalculations.enrichWithPayoff([active]),
    );
    expect(summary.monthlyMinimum).toBe(100_000);
    expect(summary.totalPaid).toBe(1_400_000);
  });

  it('status badge follows instalment history and due day', () => {
    expect(debtStatusBadge(debt({ paidAmount: 1_200_000 }), TODAY, []).kind).toBe('paid');
    expect(debtStatusBadge(debt({}), TODAY, ['2026-12']).label).toContain('fizetve');
    expect(debtStatusBadge(debt({ dueDay: 10 }), TODAY, []).kind).toBe('overdue');
    expect(debtStatusBadge(debt({ dueDay: 20 }), TODAY, []).kind).toBe('pending');
  });
});

function policy(partial: Partial<InsurancePolicyWithCoverage>): InsurancePolicyWithCoverage {
  return {
    id: 1,
    name: 'Lakásbiztosítás',
    insurer: 'Biztosító',
    policyKind: 'general',
    annualPremium: 120_000,
    monthlyPremium: 10_000,
    fundValue: null,
    premiumFree: false,
    paymentFrequency: 'monthly',
    paymentAmount: 10_000,
    currency: 'HUF',
    renewalDate: null,
    coveredUntil: null,
    notes: null,
    isActive: true,
    budgetSyncEnabled: false,
    budgetStartYear: null,
    budgetStartMonth: null,
    budgetDueDay: null,
    paidBudgetPeriods: [],
    attachmentCount: 0,
    ...partial,
  };
}

describe('insurance coverage', () => {
  it('computes gap and coverage percent when both figures are entered', () => {
    const row = computePolicyCoverage(
      policy({ coverageAmount: 40_000_000, replacementValue: 50_000_000 }),
      RATES,
    );
    expect(row.status).toBe('underinsured');
    expect(row.gapHuf).toBe(10_000_000);
    expect(row.coveragePercent).toBe(80);
  });

  it('missing figures stay missing', () => {
    expect(computePolicyCoverage(policy({}), RATES).status).toBe('missing-coverage');
    const row = computePolicyCoverage(policy({ coverageAmount: 1_000_000 }), RATES);
    expect(row.status).toBe('missing-replacement');
    expect(row.gapHuf).toBeNull();
  });

  it('life cover income multiple from entered income', () => {
    const row = computePolicyCoverage(
      policy({
        policyKind: 'life_investment',
        coverageAmount: 48_000_000,
        annualIncome: 9_600_000,
      }),
      RATES,
    );
    expect(row.incomeMultiple).toBe(5);
  });

  it('summary totals only fully-known policies and lists the rest', () => {
    const summary = computeCoverageSummary(
      [
        policy({ id: 1, coverageAmount: 40_000_000, replacementValue: 50_000_000 }),
        policy({ id: 2, name: 'Autó' }),
      ],
      RATES,
    );
    expect(summary.totalGapHuf).toBe(10_000_000);
    expect(summary.totalEnteredCoverageHuf).toBe(40_000_000);
    expect(summary.enteredCoverageCount).toBe(1);
    expect(summary.fullyKnownCount).toBe(1);
    expect(summary.underinsured).toHaveLength(1);
    expect(summary.missingData).toHaveLength(1);
  });
});
