import { describe, expect, it } from 'vitest';
import { receivablesCalculations } from '@/calculations/receivables';
import { rentalCalculations } from '@/calculations/rental';
import { pocketMoneyCalculations } from '@/calculations/pocket-money';
import type { ReceivableContact } from '@/types/receivables';
import type { RentalExpense, RentalIncomeEntry, RentalProperty } from '@/types/rental';
import type { PocketMoneyDisplayMember } from '@/types/pocket-money';

function contact(partial: Partial<ReceivableContact>): ReceivableContact {
  return {
    id: 1,
    name: 'Teszt',
    note: null,
    totalLent: 0,
    totalRepaid: 0,
    outstanding: 0,
    isSettled: false,
    entries: [],
    ...partial,
  };
}

describe('receivables insights', () => {
  it('collected share, largest open and oldest open entry', () => {
    const contacts = [
      contact({
        id: 1,
        name: 'Anna',
        totalLent: 100000,
        totalRepaid: 40000,
        outstanding: 60000,
        entries: [
          {
            id: 11,
            receivableContactId: 1,
            entryType: 'lent',
            amount: 100000,
            currency: 'HUF',
            source: 'transfer',
            entryDate: '2026-09-01',
            note: null,
          },
        ],
      }),
      contact({ id: 2, name: 'Béla', totalLent: 50000, totalRepaid: 50000, isSettled: true }),
    ];
    const insights = receivablesCalculations.buildInsights(contacts, {
      totalLent: 150000,
      totalRepaid: 90000,
      totalOutstanding: 60000,
      openContactCount: 1,
      contactCount: 2,
    });
    expect(insights.collectedShare).toBe(60);
    expect(insights.settledCount).toBe(1);
    expect(insights.largestOpen).toEqual({ name: 'Anna', outstanding: 60000 });
    expect(insights.oldestOpenEntryDate).toBe('2026-09-01');
    expect(receivablesCalculations.repaidShare(contacts[0])).toBe(40);
    expect(receivablesCalculations.repaidShare(contacts[1])).toBe(100);
  });

  it('empty data stays zero, no NaN', () => {
    const insights = receivablesCalculations.buildInsights([], {
      totalLent: 0,
      totalRepaid: 0,
      totalOutstanding: 0,
      openContactCount: 0,
      contactCount: 0,
    });
    expect(insights.collectedShare).toBe(0);
    expect(insights.largestOpen).toBeNull();
    expect(insights.oldestOpenEntryDate).toBeNull();
  });
});

function property(partial: Partial<RentalProperty>): RentalProperty {
  return {
    id: 1,
    name: 'Lakás',
    address: null,
    monthlyRent: 200000,
    monthlyCommonCost: 20000,
    currency: 'HUF',
    tenantName: null,
    dueDay: 5,
    notes: null,
    agreementNotes: null,
    contractEndsAt: null,
    isActive: true,
    budgetSyncEnabled: false,
    attachmentCount: 0,
    ...partial,
  };
}

describe('rental yield insights', () => {
  it('collection rate, net margin and year totals in HUF', () => {
    const properties = [property({}), property({ id: 2, isActive: false })];
    const income: RentalIncomeEntry[] = [
      {
        id: 1,
        rentalPropertyId: 1,
        amount: 220000,
        rentAmount: 200000,
        commonCostAmount: 20000,
        currency: 'HUF',
        periodYear: 2026,
        periodMonth: 11,
        dueDate: '2026-11-05',
        paidDate: '2026-11-04',
        note: null,
      },
      {
        id: 2,
        rentalPropertyId: 1,
        amount: 110000,
        rentAmount: 100000,
        commonCostAmount: 10000,
        currency: 'HUF',
        periodYear: 2026,
        periodMonth: 12,
        dueDate: '2026-12-05',
        paidDate: '2026-12-03',
        note: null,
      },
      {
        id: 3,
        rentalPropertyId: 1,
        amount: 220000,
        rentAmount: 200000,
        commonCostAmount: 20000,
        currency: 'HUF',
        periodYear: 2025,
        periodMonth: 12,
        dueDate: '2025-12-05',
        paidDate: '2025-12-03',
        note: null,
      },
    ];
    const expenses: RentalExpense[] = [
      {
        id: 1,
        rentalPropertyId: 1,
        expenseType: 'maintenance',
        amount: 30000,
        currency: 'HUF',
        expenseDate: '2026-12-01',
        note: null,
      },
    ];
    const summary = rentalCalculations.buildSummary({
      properties,
      incomeEntries: income,
      expenses,
      year: 2026,
      month: 12,
      exchangeRates: { HUF: 1 },
    });
    const insights = rentalCalculations.buildYieldInsights({
      summary,
      properties,
      incomeEntries: income,
      expenses,
      year: 2026,
      exchangeRates: { HUF: 1 },
    });
    expect(summary.expectedGross).toBe(220000);
    expect(insights.collectionRate).toBe(50);
    expect(insights.yearReceived).toBe(330000);
    expect(insights.yearExpenses).toBe(30000);
    expect(insights.yearNet).toBe(300000);
    expect(insights.activeCount).toBe(1);
    expect(insights.propertyCount).toBe(2);
    expect(insights.annualisedNet).toBe(summary.expectedNet * 12);
  });
});

function member(partial: Partial<PocketMoneyDisplayMember>): PocketMoneyDisplayMember {
  return {
    memberKey: 'label:teszt',
    memberLabel: 'Teszt',
    memberUserId: null,
    currency: 'HUF',
    balance: 0,
    openingBalance: 0,
    allowanceTotal: 0,
    expenseTotal: 0,
    adjustmentTotal: 0,
    interestTotal: 0,
    interest: null,
    rosterId: null,
    icon: 'piggy',
    stickerColor: null,
    iconColor: null,
    ...partial,
  };
}

describe('pocket-money insights', () => {
  it('month net, spending share and per-child shares', () => {
    const members = [
      member({ memberKey: 'label:a', memberLabel: 'A', balance: 3000, allowanceTotal: 5000, expenseTotal: 2000 }),
      member({ memberKey: 'label:b', memberLabel: 'B', balance: 1000, allowanceTotal: 5000, expenseTotal: 4000 }),
      member({ memberKey: 'label:c', memberLabel: 'C', balance: -500 }),
    ];
    const insights = pocketMoneyCalculations.buildInsights(members, {
      allowance: 10000,
      expense: 6000,
      balance: 3500,
      memberCount: 3,
    });
    expect(insights.monthNet).toBe(4000);
    expect(insights.spendingShare).toBe(60);
    expect(insights.negativeCount).toBe(1);
    expect(insights.perChild[0].memberLabel).toBe('A');
    expect(Math.round(insights.perChild[0].share)).toBe(86);
    expect(pocketMoneyCalculations.memberSpendingShare(members[0])).toBe(40);
    expect(pocketMoneyCalculations.memberSpendingShare(members[2])).toBeNull();
  });
});
