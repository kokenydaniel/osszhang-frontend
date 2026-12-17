import { describe, expect, it } from 'vitest';
import {
  computeDailyAllowance,
  computeFixedVariableSplit,
  computeLiquidityCalendar,
  computeMerchantBreakdown,
  computeMonthEndForecast,
  computePlannedPaidExpected,
  computePlannedSurplus,
  computeStillSpendable,
  computeSubscriptions,
  isFixedExpense,
  paymentTimingBadge,
  suggestCategoryFrame,
  suggestCategoryFrames,
  buildCategoryFrameHistoryMonth,
} from '@/calculations/budget-insights';
import type { CashTransaction, UtilityBill } from '@/types';

const RATES = { HUF: 1, EUR: 400 };
const TODAY = '2026-12-14';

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

function bill(partial: Partial<UtilityBill>): UtilityBill {
  return {
    id: 1,
    type: 'Áram',
    total: 0,
    dueDate: '2026-12-20',
    paidDate: null,
    paidBy: null,
    paidByUserId: null,
    splitRule: 'shared',
    partnerSharePercent: 50,
    ...partial,
  };
}

// December scenario mirroring the design preview's shape.
const expenses: CashTransaction[] = [
  tx({ id: 'debt-installment-5-2026-12', description: 'Lakáshitel — havi részlet', category: 'Hitel', amount: 185000, dueDate: '2026-12-17' }),
  tx({ id: 2, description: 'Internet + mobil', category: 'Telekom', amount: 14990, dueDate: '2026-12-28' }),
  tx({
    id: 3,
    description: 'Kaja',
    category: 'Élelmiszer',
    amount: 100000,
    isBudget: true,
    dueDate: '2026-12-31',
    subItems: [
      { id: 31, date: '2026-12-11', amount: -12300, reason: 'Tesco' },
      { id: 32, date: '2026-12-02', amount: -18420, reason: 'ALDI' },
      { id: 33, date: '2026-12-13', amount: -10000, reason: 'Aldi' },
      { id: 34, date: '2026-12-05', amount: -22180, reason: 'Lidl' },
    ],
  }),
  tx({ id: 4, description: 'Streaming', category: 'Előfizetések', amount: 4490, dueDate: '2026-12-06', paidDate: '2026-12-04' }),
  tx({ id: 5, description: 'Koncertjegy', category: 'Szórakozás', amount: 15000, dueDate: '2026-12-22' }),
];
const bills: UtilityBill[] = [
  bill({ id: 1, type: 'Áram', total: 21640, dueDate: '2026-12-07', paidDate: '2026-12-07' }),
  bill({ id: 2, type: 'Gáz', total: 24380, dueDate: '2026-12-20' }),
];
const incomes: CashTransaction[] = [
  tx({ id: 11, type: 'income', description: 'Fizetés', category: 'Fizetés', amount: 612000, dueDate: '2026-12-02', paidDate: '2026-12-02' }),
  tx({ id: 12, type: 'income', description: 'Fizetés – pár', category: 'Fizetés', amount: 210000, dueDate: '2026-12-20' }),
];

describe('planned / paid / still expected', () => {
  it('separates planned, paid and still expected (envelope remainder only)', () => {
    const result = computePlannedPaidExpected({ expenses, bills, incomes, exchangeRates: RATES });
    // planned: 185000+14990+100000+4490+15000 + bills 46020
    expect(result.planned).toBe(365500);
    // paid: envelope spent 62900 + streaming 4490 + áram 21640
    expect(result.paid).toBe(89030);
    // still: hitel 185000 + telekom 14990 + kaja remainder 37100 + koncert 15000 + gáz 24380
    expect(result.stillExpected).toBe(276470);
    expect(result.paid + result.stillExpected).toBe(result.planned);
    expect(result.committedOverPlanned).toBe(0);
    expect(result.income).toEqual({ planned: 822000, received: 612000, stillExpected: 210000 });
  });

  it('overspent envelope: paid exceeds frame, nothing more expected from it', () => {
    const over = tx({
      id: 9,
      description: 'Kaja',
      category: 'Élelmiszer',
      amount: 50000,
      isBudget: true,
      subItems: [{ id: 1, date: '2026-12-03', amount: -62000, reason: 'ALDI' }],
    });
    const result = computePlannedPaidExpected({ expenses: [over], exchangeRates: RATES });
    expect(result).toMatchObject({ planned: 50000, paid: 62000, stillExpected: 0, committedOverPlanned: 12000 });
  });
});

describe('still spendable + daily allowance', () => {
  it('balance - still expected - reserves, negative shown not hidden', () => {
    const ok = computeStillSpendable({ balance: 742318, stillExpected: 276470, reservesTotal: 120000 });
    expect(ok.amount).toBe(345848);
    expect(ok.flooredAmount).toBe(345848);
    expect(ok.shortfall).toBe(0);

    const short = computeStillSpendable({ balance: 100000, stillExpected: 276470 });
    expect(short.amount).toBe(-176470);
    expect(short.flooredAmount).toBe(0);
    expect(short.shortfall).toBe(176470);
    expect(short.isNegative).toBe(true);
  });

  it('planned surplus is the design-card formula, a different number', () => {
    expect(computePlannedSurplus({ plannedIncome: 845000, plannedExpense: 584370, reservesTotal: 120000 })).toBe(140630);
  });

  it('daily allowance counts remaining days including today and floors', () => {
    const daily = computeDailyAllowance({ stillSpendable: 140630, year: 2026, month: 12, today: TODAY });
    expect(daily.daysRemaining).toBe(18); // dec 14..31 inclusive
    expect(daily.dailyAmount).toBe(7812); // floor(140630/18), never overshoots
    expect(daily.dailyAmount! * daily.daysRemaining).toBeLessThanOrEqual(140630);
  });

  it('future month uses the whole month, past month has no allowance', () => {
    expect(computeDailyAllowance({ stillSpendable: 31000, year: 2027, month: 1, today: TODAY }))
      .toMatchObject({ daysRemaining: 31, dailyAmount: 1000 });
    expect(computeDailyAllowance({ stillSpendable: 31000, year: 2026, month: 11, today: TODAY }))
      .toMatchObject({ daysRemaining: 0, dailyAmount: null });
    const negative = computeStillSpendable({ balance: 0, stillExpected: 5000 });
    expect(computeDailyAllowance({ stillSpendable: negative, year: 2026, month: 12, today: TODAY }).dailyAmount).toBe(0);
  });
});

describe('fixed vs variable split', () => {
  it('classifies by virtual row, known categories and bills; envelope food is variable', () => {
    expect(isFixedExpense(expenses[0])).toBe(true); // debt installment
    expect(isFixedExpense(expenses[1])).toBe(true); // Telekom
    expect(isFixedExpense(expenses[2])).toBe(false); // Élelmiszer envelope
    expect(isFixedExpense(expenses[3])).toBe(true); // Előfizetések
    expect(isFixedExpense(expenses[4])).toBe(false); // Szórakozás
    expect(isFixedExpense(tx({ category: 'Albérlet', description: 'Havi díj' }))).toBe(true);
    expect(isFixedExpense(tx({ category: 'Egyéb', description: 'Biztosítás díj' }))).toBe(true);
    expect(isFixedExpense({ ...tx({ category: 'Élelmiszer' }), isRecurring: true })).toBe(true);
    expect(isFixedExpense({ ...tx({ category: 'Rezsi' }), isRecurring: false })).toBe(false);
  });

  it('returns amounts and % of income', () => {
    const split = computeFixedVariableSplit({ expenses, bills, income: 822000, exchangeRates: RATES });
    // fixed planned: hitel 185000 + telekom 14990 + streaming 4490 + bills 46020
    expect(split.fixed.planned).toBe(250500);
    expect(split.variable.planned).toBe(115000);
    expect(split.totalPlanned).toBe(365500);
    expect(split.fixed.percentOfIncome).toBe(30.5);
    expect(split.variable.percentOfIncome).toBe(14);
    expect(split.fixed.stillExpected).toBe(185000 + 14990 + 24380);
    expect(split.variable.paid).toBe(62900);
    expect(computeFixedVariableSplit({ expenses, exchangeRates: RATES }).fixed.percentOfIncome).toBeNull();
  });
});

describe('month-end forecast', () => {
  it('projects variable pace and adds fixed remaining; current month only', () => {
    const forecast = computeMonthEndForecast({
      expenses,
      bills,
      year: 2026,
      month: 12,
      today: TODAY,
      balance: 742318,
      expectedIncomeRemaining: 210000,
      exchangeRates: RATES,
    });
    expect(forecast).not.toBeNull();
    // variable spent 62900 in 14 days -> pace 4492.86/day -> 139279 by dec 31,
    // above committed 62900+37100+15000=115000, so pace wins.
    expect(forecast!.variableSpentSoFar).toBe(62900);
    expect(forecast!.projectedVariableTotal).toBe(139279);
    expect(forecast!.fixedPlanned).toBe(250500);
    expect(forecast!.fixedStillExpected).toBe(224370);
    expect(forecast!.projectedTotalExpense).toBe(389779);
    expect(forecast!.projectedOverPlanned).toBe(24279);
    expect(forecast!.projectedRemainingSpend).toBe(389779 - 89030);
    expect(forecast!.projectedMonthEndBalance).toBe(742318 + 210000 - (389779 - 89030));

    expect(computeMonthEndForecast({ expenses, year: 2026, month: 11, today: TODAY })).toBeNull();
    expect(computeMonthEndForecast({ expenses, year: 2027, month: 1, today: TODAY })).toBeNull();
  });

  it('unpaid reserves leave the month-end balance, like in liquidity', () => {
    const base = {
      expenses,
      bills,
      year: 2026,
      month: 12,
      today: TODAY,
      balance: 742318,
      expectedIncomeRemaining: 210000,
      exchangeRates: RATES,
    };
    const without = computeMonthEndForecast(base);
    const withReserves = computeMonthEndForecast({ ...base, unpaidReserves: 120000 });
    expect(withReserves!.unpaidReserves).toBe(120000);
    expect(withReserves!.projectedMonthEndBalance).toBe(
      (without!.projectedMonthEndBalance ?? 0) - 120000,
    );
  });

  it('committed variable items floor the projection when pace is low', () => {
    const early = computeMonthEndForecast({
      expenses: [tx({ id: 1, category: 'Szórakozás', description: 'Koncert', amount: 90000, dueDate: '2026-12-28' })],
      year: 2026,
      month: 12,
      today: '2026-12-02',
      exchangeRates: RATES,
    });
    expect(early!.projectedVariableTotal).toBe(90000);
    expect(early!.projectedMonthEndBalance).toBeNull(); // no balance given
  });
});

describe('liquidity calendar', () => {
  it('projects daily from balance, finds the lowest point', () => {
    const calendar = computeLiquidityCalendar({
      expenses,
      bills,
      incomes,
      balance: 300000,
      year: 2026,
      month: 12,
      today: TODAY,
      exchangeRates: RATES,
    });
    expect(calendar.startDate).toBe('2026-12-14');
    expect(calendar.endDate).toBe('2026-12-31');
    expect(calendar.days).toHaveLength(18);

    const dec17 = calendar.days.find((d) => d.date === '2026-12-17')!;
    expect(dec17.events.some((e) => e.kind === 'expense' && e.amount === -185000)).toBe(true);
    const dec20 = calendar.days.find((d) => d.date === '2026-12-20')!;
    expect(dec20.income).toBe(210000);
    expect(dec20.events.some((e) => e.kind === 'bill' && e.amount === -24380)).toBe(true);
    // Paid streaming / áram / received salary are already in the balance.
    expect(calendar.days.flatMap((d) => d.events).some((e) => e.label === 'Streaming')).toBe(false);
    // Envelope remainder 37100 is spread, not one lump.
    const envelopeTotal = calendar.days
      .flatMap((d) => d.events)
      .filter((e) => e.kind === 'envelope')
      .reduce((s, e) => s - e.amount, 0);
    expect(envelopeTotal).toBe(37100);
    // 300000 - 276470 still expected + 210000 expected income
    expect(calendar.endingBalance).toBe(233530);
    expect(calendar.lowestPoint.balance).toBe(Math.min(...calendar.days.map((d) => d.projectedBalance)));
    expect(calendar.goesNegative).toBe(false);
  });

  it('overdue unpaid lands on the first day and can push the projection negative', () => {
    const calendar = computeLiquidityCalendar({
      expenses: [tx({ id: 1, description: 'Parkolási díj', amount: 50000, dueDate: '2026-12-04' })],
      balance: 30000,
      year: 2026,
      month: 12,
      today: TODAY,
      exchangeRates: RATES,
    });
    expect(calendar.days[0].date).toBe('2026-12-14');
    expect(calendar.days[0].expense).toBe(50000);
    expect(calendar.lowestPoint).toEqual({ date: '2026-12-14', balance: -20000 });
    expect(calendar.goesNegative).toBe(true);
  });
});

describe('subscriptions', () => {
  it('extracts keyword and small recurring items with monthly/yearly totals', () => {
    const summary = computeSubscriptions({
      expenses: [
        ...expenses,
        tx({ id: 6, description: 'Edzőterem', category: 'Sport / hobbi', amount: 12220, dueDate: '2026-12-15' }),
        tx({ id: 7, description: 'Felhőtárhely', category: 'Előfizetések', amount: 1290, dueDate: '2026-12-26' }),
        { ...tx({ id: 8, description: 'Kis ismétlődő', category: 'Egyéb', amount: 990, dueDate: '2026-12-09' }), isRecurring: true },
      ],
      exchangeRates: RATES,
    });
    expect(summary.items.map((i) => i.name)).toEqual(['Edzőterem', 'Streaming', 'Felhőtárhely', 'Kis ismétlődő']);
    expect(summary.monthlyTotal).toBe(12220 + 4490 + 1290 + 990);
    expect(summary.yearlyTotal).toBe(summary.monthlyTotal * 12);
    expect(summary.items.find((i) => i.name === 'Streaming')!.isPaid).toBe(true);
  });

  it('envelope subscriptions come from költésnapló entries, not double counted', () => {
    const envelope = tx({
      id: 20,
      description: 'Előfizetések keret',
      category: 'Előfizetések',
      amount: 12000,
      isBudget: true,
      subItems: [
        { id: 1, date: '2026-12-06', amount: -4490, reason: 'Streaming' },
        { id: 2, date: '2026-12-09', amount: -1990, reason: 'Zene' },
      ],
    });
    const summary = computeSubscriptions({ expenses: [envelope], exchangeRates: RATES });
    expect(summary.items.map((i) => i.name)).toEqual(['Streaming', 'Zene']);
    expect(summary.monthlyTotal).toBe(6480);
  });

  it('empty when nothing looks like a subscription', () => {
    expect(computeSubscriptions({ expenses: [expenses[2], expenses[4]], exchangeRates: RATES }))
      .toEqual({ items: [], monthlyTotal: 0, yearlyTotal: 0 });
  });
});

describe('category frame learning', () => {
  it('suggests the rounded average when over frame in 2 of last 3 months', () => {
    const suggestion = suggestCategoryFrame({
      category: 'Kaja',
      currentFrame: 100000,
      history: [
        { yearMonth: '2026-08', spent: 90000, frame: 100000 },
        { yearMonth: '2026-09', spent: 112000, frame: 100000 },
        { yearMonth: '2026-10', spent: 118000, frame: 100000 },
        { yearMonth: '2026-11', spent: 115000, frame: 100000 },
      ],
    });
    // last 3 avg = 115000 exactly
    expect(suggestion).toMatchObject({
      category: 'Kaja',
      suggestedFrame: 115000,
      increaseAmount: 15000,
      overMonths: 3,
      monthsConsidered: 3,
      averageSpent: 115000,
    });
  });

  it('counts only entries dated in that month (cumulative subItems regression)', () => {
    // Envelope carries a whole year of entries; Nov spend is 110k, not 1.3M.
    const entries = [
      { id: 1, date: '2026-09-05', amount: -400000, reason: 'ALDI' },
      { id: 2, date: '2026-10-05', amount: -400000, reason: 'ALDI' },
      { id: 3, date: '2026-11-05', amount: -110000, reason: 'ALDI' },
      { id: 3, date: '2026-11-05', amount: -110000, reason: 'ALDI' },
      { id: 4, date: '2026-12-05', amount: -458053, reason: 'ALDI' },
    ];
    const txs = [
      tx({ id: 10, category: 'Kaja', amount: 95000, isBudget: true, subItems: entries }),
      tx({ id: 11, type: 'income', category: 'Kaja', amount: 900000, isBudget: true, subItems: entries }),
      tx({ id: 12, category: 'Kaja', amount: 500000, isBudget: true, isReserve: true, subItems: entries }),
      tx({ id: 13, category: 'Más', amount: 500000, isBudget: true, subItems: entries }),
    ];
    expect(buildCategoryFrameHistoryMonth({ transactions: txs, category: 'Kaja', yearMonth: '2026-11' }))
      .toEqual({ yearMonth: '2026-11', frame: 95000, spent: 110000 });
  });

  it('suppresses absurd suggestions (sanity cap)', () => {
    expect(suggestCategoryFrame({
      category: 'Kaja', currentFrame: 95000,
      history: [
        { spent: 1368053, frame: 95000 },
        { spent: 1368053, frame: 95000 },
        { spent: 1368053, frame: 95000 },
      ],
    })).toBeNull();
  });

  it('no suggestion for one-off overspend or short history', () => {
    expect(suggestCategoryFrame({
      category: 'Kaja',
      currentFrame: 100000,
      history: [
        { spent: 130000, frame: 100000 },
        { spent: 80000, frame: 100000 },
        { spent: 90000, frame: 100000 },
      ],
    })).toBeNull();
    expect(suggestCategoryFrame({
      category: 'Kaja',
      currentFrame: 100000,
      history: [{ spent: 130000, frame: 100000 }],
    })).toBeNull();
    expect(suggestCategoryFrames([
      { category: 'Kaja', currentFrame: 100000, history: [
        { spent: 112000, frame: 100000 },
        { spent: 118000, frame: 100000 },
        { spent: 115000, frame: 100000 },
      ] },
      { category: 'Szórakozás', currentFrame: 45000, history: [
        { spent: 30000, frame: 45000 },
        { spent: 32000, frame: 45000 },
        { spent: 31000, frame: 45000 },
      ] },
    ]).map((s) => s.category)).toEqual(['Kaja']);
  });
});

describe('merchant breakdown', () => {
  it('groups by reason case-insensitively, shares, newest-first entries', () => {
    const breakdown = computeMerchantBreakdown(expenses[2].subItems ?? []);
    expect(breakdown.totalSpent).toBe(62900);
    expect(breakdown.merchants.map((m) => m.merchant)).toEqual(['ALDI', 'Lidl', 'Tesco']);
    expect(breakdown.merchants[0].amount).toBe(28420); // ALDI + Aldi merged
    expect(breakdown.merchants[0].sharePercent).toBe(45.2);
    expect(breakdown.merchants[0].entries.map((e) => e.date)).toEqual(['2026-12-13', '2026-12-02']);
    expect(breakdown.chronologicalEntries.map((e) => e.date)).toEqual([
      '2026-12-13',
      '2026-12-11',
      '2026-12-05',
      '2026-12-02',
    ]);
  });

  it('refunds reduce the merchant total; empty entries are safe', () => {
    const breakdown = computeMerchantBreakdown([
      { id: 1, date: '2026-12-02', amount: -10000, reason: 'ALDI' },
      { id: 2, date: '2026-12-03', amount: 3000, reason: 'ALDI' },
      { id: 3, date: '2026-12-04', amount: -2000, reason: '' },
    ]);
    expect(breakdown.merchants[0]).toMatchObject({ merchant: 'ALDI', amount: 7000 });
    expect(breakdown.merchants[1].merchant).toBe('Ismeretlen hely');
    expect(computeMerchantBreakdown([])).toEqual({
      merchants: [],
      totalSpent: 0,
      entryCount: 0,
      chronologicalEntries: [],
    });
  });
});

describe('payment timing badge', () => {
  it('late, early and on-time Hungarian labels', () => {
    expect(paymentTimingBadge('2026-11-30', '2026-12-03')).toEqual({
      kind: 'late',
      diffDays: 3,
      label: '3 nap késéssel',
    });
    expect(paymentTimingBadge('2026-12-15', '2026-12-10')).toEqual({
      kind: 'early',
      diffDays: -5,
      label: '5 nappal korábban',
    });
    expect(paymentTimingBadge('2026-12-06', '2026-12-05')!.label).toBe('1 nappal korábban');
    expect(paymentTimingBadge('2026-12-06', '2026-12-06')).toEqual({
      kind: 'on-time',
      diffDays: 0,
      label: 'Határidőre fizetve',
    });
    expect(paymentTimingBadge('2026-12-06', null)).toBeNull();
  });
});
