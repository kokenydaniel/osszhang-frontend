import { describe, expect, it } from 'vitest';
import { budgetCalculations, dedupeDebtInstallmentExpenses } from '@/calculations/budget';
import { budgetYearCalculations } from '@/calculations/budget-year';
import { insuranceCalculations } from '@/calculations/insurance';
import { metersCalculations } from '@/calculations/meters';
import { rentalCalculations } from '@/calculations/rental';
import { savingsCalculations } from '@/calculations/savings';
import { buildInsuranceBudgetExpenses } from '@/helpers/insurance-budget';
import { toHuf } from '@/utils/money';
import type { CashTransaction, SavingsAccount } from '@/types';
import type { Debt } from '@/types/debts';
import type { InsurancePolicy } from '@/types/insurance';
import type { RentalIncomeEntry, RentalProperty } from '@/types/rental';

const RATES = { HUF: 1, EUR: 395 };

function tx(partial: Partial<CashTransaction>): CashTransaction {
  return {
    id: 1,
    type: 'expense',
    description: 'Tétel',
    category: 'Egyéb',
    amount: 0,
    dueDate: '2026-12-10',
    paidDate: null,
    isBudget: false,
    isReserve: false,
    ...partial,
  };
}

describe('1. debt installment double counting', () => {
  const virtual = tx({
    id: 'debt-installment-5-2026-12',
    description: 'Lakáshitel — havi részlet',
    category: 'Hitel',
    amount: 50000,
    paidDate: '2026-12-10',
  });
  const real = tx({
    id: 42,
    description: 'Lakáshitel törlesztés',
    category: 'Hitel',
    amount: 50000,
    paidDate: '2026-12-10',
  });

  it('counts a paid installment once, not twice', () => {
    expect(dedupeDebtInstallmentExpenses([real, virtual])).toEqual([real]);
    const spent = budgetCalculations.calculateTotalActualSpent([real, virtual], [], () => 0, RATES);
    expect(spent).toBe(50000);
  });

  it('keeps the virtual row when there is no real expense', () => {
    expect(dedupeDebtInstallmentExpenses([virtual])).toEqual([virtual]);
  });
});

describe('2. paid reserve must not increase Marad', () => {
  const base = {
    manualBalance: 500000,
    monthIncomes: [],
    monthExpenses: [],
    monthlyBills: [],
    getBillObligationPortion: () => 0,
    getBillPaidPortion: () => 0,
    exchangeRates: RATES,
  };
  const reserve = (paidDate: string | null) =>
    tx({ id: 7, description: 'Tartalék', amount: 100000, isReserve: true, paidDate });

  it('Marad is the same before and after marking the reserve paid', () => {
    const unpaid = budgetCalculations.computeBudgetCashflowMetrics({
      ...base,
      monthReserves: [reserve(null)],
    });
    const paid = budgetCalculations.computeBudgetCashflowMetrics({
      ...base,
      monthReserves: [reserve('2026-12-10')],
    });
    expect(unpaid.disposableRemaining).toBe(400000);
    expect(paid.disposableRemaining).toBe(400000);
  });
});

describe('3. savings goal withdrawal is signed; one balance source', () => {
  const goal: SavingsAccount = {
    id: 1,
    type: 'goal',
    institution: 'Nyaralás',
    currency: 'HUF',
    owner: '',
    count_in_savings: true,
    goalAmount: 500000,
    currentAmount: 999999,
    targetDate: null,
    ledger: [
      { id: 1, date: '2026-11-01', amount: 100000, reason: 'befizetés' },
      { id: 2, date: '2026-12-01', amount: -30000, reason: 'kivét' },
    ],
  };

  it('100k in, 30k out = 70k (not 130k)', () => {
    expect(savingsCalculations.computeBalance(goal)).toBe(70000);
    expect(savingsCalculations.ledgerSumBeforeMonth(goal.ledger, 2026, 12)).toBe(100000);
    expect(savingsCalculations.goalActual(goal.ledger)).toBe(70000);
  });

  it('empty ledger falls back to the stored currentAmount', () => {
    expect(savingsCalculations.computeBalance({ ...goal, ledger: [], currentAmount: 500000 })).toBe(
      500000,
    );
  });

  it('locked savings uses the same balance', () => {
    expect(budgetCalculations.calculateLockedSavings([goal], [], RATES)).toBe(70000);
  });
});

describe('4. FX conversion, unknown rate is not 1:1', () => {
  it('toHuf converts and excludes unknown currencies', () => {
    expect(toHuf(100, 'EUR', RATES)).toBe(39500);
    expect(toHuf(100, 'XXX', RATES)).toBe(0);
    expect(toHuf(100, 'EUR', {})).toBe(0);
  });

  const policy = (partial: Partial<InsurancePolicy>): InsurancePolicy =>
    ({
      id: 1,
      name: 'Biztosítás',
      isActive: true,
      premiumFree: false,
      paymentAmount: 100,
      paymentFrequency: 'monthly',
      annualPremium: 1200,
      currency: 'EUR',
      policyKind: 'general',
      fundValue: null,
      coveredUntil: null,
      budgetSyncEnabled: true,
      budgetStartYear: 2026,
      budgetStartMonth: 1,
      budgetDueDay: 5,
      paidBudgetPeriods: [],
      deletedAt: null,
      ...partial,
    }) as InsurancePolicy;

  it('insurance summary converts EUR premiums to HUF', () => {
    const summary = insuranceCalculations.buildSummary([policy({})], [], RATES);
    expect(summary.totalAnnualActive).toBe(1200 * 395);
    expect(summary.missingFxCurrencies).toEqual([]);
  });

  it('insurance virtual budget row carries its currency', () => {
    const rows = buildInsuranceBudgetExpenses([policy({})], 2026, 12, ['Biztosítás'], 'biztosít');
    expect(rows[0]?.currency).toBe('EUR');
    expect(budgetCalculations.calculateTotalProjectedExpense(rows, [], () => 0, RATES)).toBe(39500);
  });

  it('rental summary converts per property instead of raw summing', () => {
    const property = (partial: Partial<RentalProperty>): RentalProperty => ({
      id: 1,
      name: 'Lakás',
      address: null,
      monthlyRent: 500,
      monthlyCommonCost: 0,
      currency: 'EUR',
      tenantName: null,
      dueDay: 5,
      notes: null,
      agreementNotes: null,
      contractEndsAt: null,
      isActive: true,
      budgetSyncEnabled: true,
      attachmentCount: 0,
      ...partial,
    });
    const summary = rentalCalculations.buildSummary({
      properties: [
        property({}),
        property({ id: 2, monthlyRent: 200000, currency: 'HUF' }),
      ],
      incomeEntries: [],
      expenses: [],
      year: 2026,
      month: 12,
      exchangeRates: RATES,
    });
    expect(summary.expectedRent).toBe(500 * 395 + 200000);
  });

  it('budget metrics report missing FX currencies', () => {
    const metrics = budgetCalculations.computeBudgetCashflowMetrics({
      manualBalance: 0,
      monthIncomes: [tx({ type: 'income', amount: 100, currency: 'XXX', paidDate: '2026-12-01' })],
      monthExpenses: [],
      monthReserves: [],
      monthlyBills: [],
      getBillObligationPortion: () => 0,
      getBillPaidPortion: () => 0,
      exchangeRates: RATES,
    });
    expect(metrics.incomeReceived).toBe(0);
    expect(metrics.missingFxCurrencies).toEqual(['XXX']);
  });
});

describe('7. meter AI estimate parse guard', () => {
  it('parses Hungarian format', () => {
    expect(metersCalculations.parseAiConsumption('1 200,5')).toBe(1201);
    expect(metersCalculations.parseAiConsumption('1.200')).toBe(1200);
    expect(metersCalculations.parseAiConsumption('kb. 250 kWh')).toBe(250);
    expect(metersCalculations.parseAiConsumption('250')).toBe(250);
  });

  it('rejects ranges and ambiguous answers', () => {
    expect(metersCalculations.parseAiConsumption('kb. 200–250')).toBeNull();
    expect(metersCalculations.parseAiConsumption('2025-ben 250')).toBeNull();
    expect(metersCalculations.parseAiConsumption('nem tudom')).toBeNull();
    expect(metersCalculations.parseAiConsumption('-50')).toBeNull();
  });

  it('plausibility is bounded by history', () => {
    const history = [{ consumption: 200 }, { consumption: 300 }];
    expect(metersCalculations.isPlausibleAiConsumption(250, history, null)).toBe(true);
    expect(metersCalculations.isPlausibleAiConsumption(200250, history, null)).toBe(false);
    expect(metersCalculations.isPlausibleAiConsumption(999999, [], null)).toBe(false);
  });
});

describe('10. annual view: repaid debt history, actual amounts, rental income', () => {
  const repaidDebt = {
    id: 5,
    name: 'Lakáshitel',
    walletId: null,
    targetAmount: 300000,
    paidAmount: 300000,
    minimumPayment: 60000,
    budgetSyncEnabled: true,
    budgetStartYear: 2026,
    budgetStartMonth: 1,
    dueDay: 10,
    installmentPayments: [
      { period: '2026-01', paidAt: '2026-01-10', amount: 50000, source: 'budget' },
      { period: '2026-02', paidAt: '2026-02-10', amount: 45000, source: 'budget' },
    ],
    paidInstallmentMonths: ['2026-01', '2026-02'],
  } as unknown as Debt;

  const property: RentalProperty = {
    id: 1,
    name: 'Kiadó lakás',
    address: null,
    monthlyRent: 150000,
    monthlyCommonCost: 0,
    currency: 'HUF',
    tenantName: null,
    dueDay: 5,
    notes: null,
    agreementNotes: null,
    contractEndsAt: null,
    isActive: true,
    budgetSyncEnabled: true,
    attachmentCount: 0,
  };
  const rentEntry: RentalIncomeEntry = {
    id: 1,
    rentalPropertyId: 1,
    amount: 150000,
    rentAmount: 150000,
    commonCostAmount: 0,
    currency: 'HUF',
    periodYear: 2026,
    periodMonth: 3,
    dueDate: '2026-03-05',
    paidDate: '2026-03-06',
    note: null,
  };

  it('keeps repaid debt payments at actual amounts and counts rent', () => {
    const snapshot = budgetYearCalculations.computeYearSnapshot({
      transactions: [],
      goalRows: [],
      bills: [],
      debts: [repaidDebt],
      rentalProperties: [property],
      rentalIncomeEntries: [rentEntry],
      savings: [],
      year: 2026,
      categories: ['Hitel', 'Bérleti díj'],
      debtCategoryPattern: 'hitel',
      rentalCategoryPattern: 'bérleti',
      getBillPortion: () => 0,
      includeDebts: true,
      includeRental: true,
      includeSavings: false,
      exchangeRates: RATES,
    });
    // 50 000 + 45 000 actual, even though the debt is fully repaid and
    // today's minimum is 60 000.
    expect(snapshot.totalExpenseYTD).toBe(95000);
    expect(snapshot.totalIncomeYTD).toBe(150000);
    expect(snapshot.monthlyChart[2].bevetel).toBe(150000);
  });
});

describe('11. envelope refund sign; goal withdrawal is not income', () => {
  it('refund reduces envelope spending', () => {
    const envelope = tx({
      id: 9,
      description: 'Élelmiszer keret',
      category: 'Élelmiszer',
      amount: 100000,
      isBudget: true,
      subItems: [
        { id: 1, date: '2026-12-02', amount: -10000, reason: 'ALDI' },
        { id: 2, date: '2026-12-03', amount: 3000, reason: 'visszatérítés' },
      ],
    });
    expect(budgetCalculations.actualExpenseSpentAmount(envelope, RATES)).toBe(7000);
  });

  it('goal withdrawal does not count as income', () => {
    const withdrawal = tx({
      id: 'goal-1',
      type: 'income',
      description: 'Cél: Nyaralás',
      amount: 30000,
      paidDate: '2026-12-05',
      isSavingsGoal: true,
    });
    const salary = tx({
      id: 3,
      type: 'income',
      description: 'Fizetés',
      amount: 400000,
      paidDate: '2026-12-01',
    });
    expect(budgetCalculations.calculateTotalIncomeReceived([withdrawal, salary], RATES)).toBe(
      400000,
    );
    expect(budgetCalculations.calculateTotalProjectedIncome([withdrawal, salary], RATES)).toBe(
      400000,
    );
  });
});
