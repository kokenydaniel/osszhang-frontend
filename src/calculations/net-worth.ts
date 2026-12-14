import { savingsCalculations } from '@/calculations/savings';
import { debtsCalculations } from '@/calculations/debts';
import { normalizeForMatch } from '@/calculations/budget-insights';
import { missingFxCurrencies, toHuf } from '@/utils/money';
import type { Debt, Investment, SavingsAccount } from '@/types';
import type { ReceivableContact } from '@/types/receivables';

/**
 * Dashboard net-worth calculations (phase 4): pure functions over the
 * records the dashboard already loads. Conventions, shared with
 * `budget-insights`:
 * - All amounts are HUF (converted with `exchangeRates`; an unknown
 *   currency is excluded, never treated 1:1, and reported in
 *   `missingFxCurrencies`) and rounded to whole Ft.
 * - Net worth = counted savings accounts/goals + counted investments
 *   + receivables outstanding − debts remaining. "Counted" honours the
 *   existing `count_in_savings` / `countInSavings` flag, so a business
 *   account flagged out (e.g. the shop account) stays out unless the
 *   user flags it in; what was left out is reported, not hidden.
 * - The wallet's manual (current-account) balance is deliberately NOT
 *   added: it is the budget page's spending balance and the same money
 *   may already sit on a savings account, so adding it would double
 *   count. The UI labels the figure with this exact composition.
 * - Nothing here invents data: a missing input yields `null` (the UI
 *   shows an empty state), never a plausible-looking estimate.
 */

/** Reference target for the emergency fund, in months of fixed costs. */
export const EMERGENCY_TARGET_MONTHS = 6;
/** A debt counts as "expensive" above this annual rate (%). */
export const EXPENSIVE_DEBT_RATE_PERCENT = 10;
/** Stress scenario length: months without income. */
export const STRESS_TEST_MONTHS = 3;

export interface NetWorthInput {
  accounts: SavingsAccount[];
  investments: Investment[];
  receivableContacts: ReceivableContact[];
  debts: Debt[];
  exchangeRates?: Record<string, number>;
}

export interface NetWorthBreakdown {
  /** Counted non-goal savings accounts, HUF (the liquid part). */
  liquidAccountsTotal: number;
  /** Counted savings goals, HUF (earmarked, not freely spendable). */
  goalsTotal: number;
  /** liquidAccountsTotal + goalsTotal. */
  accountsTotal: number;
  /** Counted investments at current value, HUF. */
  investmentsTotal: number;
  /** Receivables still out (lent − repaid, per entry currency), HUF. */
  receivablesTotal: number;
  /** Debts still owed (target − paid, floored per debt), HUF, positive. */
  debtsTotal: number;
  /** accounts + investments + receivables − debts. */
  netWorth: number;
  /** Assets only (accounts + investments + receivables). */
  assetsTotal: number;
  /** Flagged-out accounts + investments left out of the figure, HUF. */
  excludedTotal: number;
  excludedCount: number;
  /** Currencies excluded from the totals for lack of a rate. */
  missingFxCurrencies: string[];
  /** False when there is no record at all to base a figure on. */
  hasAnyData: boolean;
}

function ratesOf(input: NetWorthInput): Record<string, number> {
  return input.exchangeRates ?? { HUF: 1 };
}

function roundFt(value: number): number {
  return Math.round(value);
}

function accountBalanceHuf(
  account: SavingsAccount,
  rates: Record<string, number>,
): number {
  return toHuf(savingsCalculations.computeBalance(account), account.currency, rates);
}

function investmentValueHuf(investment: Investment): number {
  // Investments carry no currency field in the data model; their stored
  // value is HUF (same assumption as `calculateLockedSavings`).
  return savingsCalculations.computeInvestmentValue(investment).totalValue;
}

/**
 * Outstanding for one contact from its dated entries (lent +, repaid −,
 * each in its own currency). Only when a contact has no entries at all
 * does the backend-stored `outstanding` stand, mirroring how an account
 * balance falls back to its stored opening amount.
 */
export function receivableOutstandingHuf(
  contact: ReceivableContact,
  rates: Record<string, number>,
): number {
  if (!contact.entries || contact.entries.length === 0) {
    return Number(contact.outstanding) || 0;
  }
  return contact.entries.reduce((sum, entry) => {
    const signed = entry.entryType === 'lent' ? entry.amount : -entry.amount;
    return sum + toHuf(signed, entry.currency, rates);
  }, 0);
}

export function computeNetWorth(input: NetWorthInput): NetWorthBreakdown {
  const rates = ratesOf(input);
  const countedAccounts = input.accounts.filter((acc) => acc.count_in_savings !== false);
  const excludedAccounts = input.accounts.filter((acc) => acc.count_in_savings === false);
  const countedInvestments = input.investments.filter((inv) => inv.countInSavings !== false);
  const excludedInvestments = input.investments.filter((inv) => inv.countInSavings === false);

  const liquidAccountsTotal = countedAccounts
    .filter((acc) => acc.type !== 'goal')
    .reduce((sum, acc) => sum + accountBalanceHuf(acc, rates), 0);
  const goalsTotal = countedAccounts
    .filter((acc) => acc.type === 'goal')
    .reduce((sum, acc) => sum + accountBalanceHuf(acc, rates), 0);
  const accountsTotal = liquidAccountsTotal + goalsTotal;
  const investmentsTotal = countedInvestments.reduce(
    (sum, inv) => sum + investmentValueHuf(inv),
    0,
  );
  const receivablesTotal = input.receivableContacts.reduce(
    (sum, contact) => sum + receivableOutstandingHuf(contact, rates),
    0,
  );
  const debtsTotal = input.debts.reduce(
    (sum, debt) => sum + debtsCalculations.remaining(debt),
    0,
  );
  const excludedTotal =
    excludedAccounts.reduce((sum, acc) => sum + accountBalanceHuf(acc, rates), 0) +
    excludedInvestments.reduce((sum, inv) => sum + investmentValueHuf(inv), 0);

  const assetsTotal = accountsTotal + investmentsTotal + receivablesTotal;

  return {
    liquidAccountsTotal: roundFt(liquidAccountsTotal),
    goalsTotal: roundFt(goalsTotal),
    accountsTotal: roundFt(accountsTotal),
    investmentsTotal: roundFt(investmentsTotal),
    receivablesTotal: roundFt(receivablesTotal),
    debtsTotal: roundFt(debtsTotal),
    assetsTotal: roundFt(assetsTotal),
    netWorth: roundFt(assetsTotal - debtsTotal),
    excludedTotal: roundFt(excludedTotal),
    excludedCount: excludedAccounts.length + excludedInvestments.length,
    missingFxCurrencies: missingFxCurrencies(
      [
        ...countedAccounts.map((acc) => acc.currency),
        ...input.receivableContacts.flatMap((contact) =>
          (contact.entries ?? []).map((entry) => entry.currency),
        ),
      ],
      rates,
    ),
    hasAnyData:
      input.accounts.length > 0 ||
      input.investments.length > 0 ||
      input.receivableContacts.length > 0 ||
      input.debts.length > 0,
  };
}

// ---------------------------------------------------------------------------
// Monthly change from recorded movements (no reconstructed history)
// ---------------------------------------------------------------------------

export interface NetWorthMovementMonth {
  year: number;
  month: number;
  /** Positive ledger entries on counted accounts/goals (gross set aside). */
  savingsGrossPutAside: number;
  /** Negative ledger entries on counted accounts/goals, as a positive sum. */
  savingsWithdrawals: number;
  /** Gross set aside − withdrawals (net put on / taken off). */
  savingsMovement: number;
  /** Lent − repaid that month (money out to others is still an asset). */
  receivablesMovement: number;
  /** Debt principal repaid that month (dated installment payments). */
  debtRepaid: number;
  /** savings + receivables + debt repaid. */
  total: number;
  /** True when at least one dated movement fell in the month. */
  hasMovements: boolean;
}

function monthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/**
 * Net movement of the counted components per month, chronological,
 * ending at the reference month. This is deliberately NOT a net-worth
 * history: opening balances have no date and investment value changes /
 * FX moves are not recorded, so a reconstructed past net worth would be
 * invented. What is real is the dated movement (account entries,
 * receivable entries, debt payments); the UI labels it exactly that.
 */
export function computeNetWorthMovements(
  input: NetWorthInput & { year: number; month: number; monthsBack?: number },
): NetWorthMovementMonth[] {
  const rates = ratesOf(input);
  const count = Math.max(1, input.monthsBack ?? 6);
  const months = Array.from({ length: count }, (_, i) => {
    const { year, month } = shiftMonth(input.year, input.month, i - (count - 1));
    return {
      year,
      month,
      savingsGrossPutAside: 0,
      savingsWithdrawals: 0,
      savingsMovement: 0,
      receivablesMovement: 0,
      debtRepaid: 0,
      total: 0,
      hasMovements: false,
    } satisfies NetWorthMovementMonth;
  });
  const byKey = new Map(months.map((m) => [monthKey(m.year, m.month), m]));
  const bucketFor = (date: string | null | undefined): NetWorthMovementMonth | undefined =>
    date ? byKey.get(date.slice(0, 7)) : undefined;

  for (const account of input.accounts) {
    if (account.count_in_savings === false) continue;
    for (const entry of account.ledger ?? []) {
      const bucket = bucketFor(entry.date);
      if (!bucket) continue;
      const amountHuf = toHuf(entry.amount, account.currency, rates);
      bucket.savingsMovement += amountHuf;
      if (amountHuf > 0) bucket.savingsGrossPutAside += amountHuf;
      if (amountHuf < 0) bucket.savingsWithdrawals += -amountHuf;
      bucket.hasMovements = true;
    }
  }
  for (const contact of input.receivableContacts) {
    for (const entry of contact.entries ?? []) {
      const bucket = bucketFor(entry.entryDate);
      if (!bucket) continue;
      const signed = entry.entryType === 'lent' ? entry.amount : -entry.amount;
      bucket.receivablesMovement += toHuf(signed, entry.currency, rates);
      bucket.hasMovements = true;
    }
  }
  for (const debt of input.debts) {
    for (const payment of debt.installmentPayments ?? []) {
      const bucket = bucketFor(payment.paidAt);
      if (!bucket) continue;
      bucket.debtRepaid += Number(payment.amount) || 0;
      bucket.hasMovements = true;
    }
  }

  for (const bucket of months) {
    bucket.savingsGrossPutAside = roundFt(bucket.savingsGrossPutAside);
    bucket.savingsWithdrawals = roundFt(bucket.savingsWithdrawals);
    bucket.savingsMovement = roundFt(bucket.savingsMovement);
    bucket.receivablesMovement = roundFt(bucket.receivablesMovement);
    bucket.debtRepaid = roundFt(bucket.debtRepaid);
    bucket.total = bucket.savingsMovement + bucket.receivablesMovement + bucket.debtRepaid;
  }
  return months;
}

// ---------------------------------------------------------------------------
// Emergency reserve
// ---------------------------------------------------------------------------

export type ReserveSource = 'named' | 'liquid-accounts' | 'none';

export interface EmergencyReserve {
  amount: number;
  /**
   * `named`: a counted account/goal whose name says vésztartalék.
   * `liquid-accounts`: no such record, so counted non-goal account
   * balances (goal money is earmarked for its goal, not emergencies).
   * `none`: nothing to count.
   */
  source: ReserveSource;
  /** Names behind the figure, so the UI can show exactly what it is. */
  accountNames: string[];
  /** Every record behind the figure with its balance, so the UI can
   * show the components instead of one unexplained total. The reserve
   * is a subset of the net-worth accounts, never money on top of it. */
  components: { name: string; amount: number; kind: 'account' | 'goal' }[];
}

export function computeEmergencyReserve(input: NetWorthInput): EmergencyReserve {
  const rates = ratesOf(input);
  const counted = input.accounts.filter((acc) => acc.count_in_savings !== false);
  const named = counted.filter((acc) =>
    normalizeForMatch(acc.institution).includes('vesztartalek'),
  );
  const pool = named.length > 0 ? named : counted.filter((acc) => acc.type === 'account');
  if (pool.length === 0) {
    return { amount: 0, source: 'none', accountNames: [], components: [] };
  }
  return {
    amount: roundFt(pool.reduce((sum, acc) => sum + accountBalanceHuf(acc, rates), 0)),
    source: named.length > 0 ? 'named' : 'liquid-accounts',
    accountNames: pool.map((acc) => acc.institution),
    components: pool.map((acc) => ({
      name: acc.institution,
      amount: roundFt(accountBalanceHuf(acc, rates)),
      kind: acc.type === 'goal' ? ('goal' as const) : ('account' as const),
    })),
  };
}

export interface EmergencyFund {
  reserve: number;
  /** Monthly fixed costs the coverage is measured against. */
  monthlyFixedCosts: number;
  /** reserve / monthlyFixedCosts (1 decimal); null without fixed costs. */
  monthsCovered: number | null;
  targetMonths: number;
  targetAmount: number | null;
  /** Still missing to the target; 0 when reached, null when unknown. */
  missingAmount: number | null;
  /** reserve / targetAmount as % (1 decimal, may exceed 100). */
  percentOfTarget: number | null;
}

export function computeEmergencyFund(params: {
  reserve: number;
  monthlyFixedCosts: number;
  targetMonths?: number;
}): EmergencyFund {
  const targetMonths = params.targetMonths ?? EMERGENCY_TARGET_MONTHS;
  const fixed = Math.max(0, params.monthlyFixedCosts);
  if (fixed <= 0) {
    return {
      reserve: roundFt(params.reserve),
      monthlyFixedCosts: 0,
      monthsCovered: null,
      targetMonths,
      targetAmount: null,
      missingAmount: null,
      percentOfTarget: null,
    };
  }
  const targetAmount = fixed * targetMonths;
  return {
    reserve: roundFt(params.reserve),
    monthlyFixedCosts: roundFt(fixed),
    monthsCovered: Math.round((params.reserve / fixed) * 10) / 10,
    targetMonths,
    targetAmount: roundFt(targetAmount),
    missingAmount: roundFt(Math.max(0, targetAmount - params.reserve)),
    percentOfTarget: Math.round((params.reserve / targetAmount) * 1000) / 10,
  };
}

// ---------------------------------------------------------------------------
// Savings rate
// ---------------------------------------------------------------------------

export interface SavingsRate {
  /** Positive entries on counted accounts/goals in the month. */
  grossPutAside: number;
  /** Negative entries on counted accounts/goals, as a positive sum. */
  withdrawals: number;
  /** grossPutAside − withdrawals: what actually stayed put aside. */
  netPutAside: number;
  /** Income actually received in the month. */
  incomeReceived: number;
  /**
   * Headline rate: grossPutAside / incomeReceived as % (1 decimal);
   * null without income. Gross is the headline because a month where
   * a lot was set aside and a goal was then paid out of savings is
   * not a "saved almost nothing" month — the old net-only rate read
   * 0,2% for exactly that shape. The caveat is shown with it: a
   * transfer between two counted accounts inflates gross and
   * withdrawals by the same amount, so the net figures below are the
   * ones that are immune to internal transfers.
   */
  grossPercent: number | null;
  /** netPutAside / incomeReceived as % (1 decimal); null without income. */
  netPercent: number | null;
}

export function computeSavingsRate(params: {
  grossPutAside: number;
  withdrawals: number;
  incomeReceived: number;
}): SavingsRate {
  const income = Math.max(0, params.incomeReceived);
  const gross = Math.max(0, params.grossPutAside);
  const withdrawals = Math.max(0, params.withdrawals);
  const net = gross - withdrawals;
  const percent = (part: number): number | null =>
    income > 0 ? Math.round((part / income) * 1000) / 10 : null;
  return {
    grossPutAside: roundFt(gross),
    withdrawals: roundFt(withdrawals),
    netPutAside: roundFt(net),
    incomeReceived: roundFt(income),
    grossPercent: percent(gross),
    netPercent: percent(net),
  };
}

// ---------------------------------------------------------------------------
// Goal order
// ---------------------------------------------------------------------------

export type GoalStepId = 'emergency' | 'expensive-debt' | 'tax-advantaged' | 'investment';
export type GoalStepStatus = 'done' | 'next' | 'pending' | 'unknown';

export interface ExpensiveDebt {
  name: string;
  remaining: number;
  annualInterestRate: number;
  /** remaining × rate / 12: what this debt costs per month in interest. */
  monthlyInterestCost: number;
}

export interface GoalStep {
  id: GoalStepId;
  status: GoalStepStatus;
  /** Step-specific real numbers; absent fields mean "not in the data". */
  emergency?: EmergencyFund;
  expensiveDebt?: ExpensiveDebt | null;
  /** Highest recorded debt rate when none is expensive. */
  highestDebtRate?: number | null;
  debtsRemaining?: number;
  /** Balance on records named like a tax-advantaged account, if any. */
  taxAdvantagedAmount?: number | null;
  investmentsTotal?: number;
}

const TAX_ADVANTAGED_KEYWORDS = [
  'nyesz',
  'tbsz',
  'egeszsegpenztar',
  'onkentes nyugdij',
  'nyugdijpenztar',
  'nyugdij-elotakarekossag',
] as const;

/**
 * Balance held on records whose name identifies a tax-advantaged
 * account (NYESZ, TBSZ, egészségpénztár, önkéntes nyugdíjpénztár).
 * `null` when no such record exists — the app has no dedicated field
 * for these, so absence must read as "not recorded", not as zero.
 */
export function computeTaxAdvantagedAmount(input: NetWorthInput): number | null {
  const rates = ratesOf(input);
  const matches = (name: string) =>
    TAX_ADVANTAGED_KEYWORDS.some((keyword) => normalizeForMatch(name).includes(keyword));
  const accounts = input.accounts.filter((acc) => matches(acc.institution));
  const investments = input.investments.filter((inv) => matches(inv.name));
  if (accounts.length === 0 && investments.length === 0) return null;
  return roundFt(
    accounts.reduce((sum, acc) => sum + accountBalanceHuf(acc, rates), 0) +
      investments.reduce((sum, inv) => sum + investmentValueHuf(inv), 0),
  );
}

export function findExpensiveDebt(debts: Debt[]): {
  expensive: ExpensiveDebt | null;
  highestRate: number | null;
  anyRateRecorded: boolean;
} {
  let expensive: ExpensiveDebt | null = null;
  let highestRate: number | null = null;
  for (const debt of debts) {
    const remaining = debtsCalculations.remaining(debt);
    const rate = debt.annualInterestRate;
    if (remaining <= 0 || rate === null || rate === undefined || !(rate > 0)) continue;
    if (highestRate === null || rate > highestRate) highestRate = rate;
    if (
      rate > EXPENSIVE_DEBT_RATE_PERCENT &&
      (expensive === null || rate > expensive.annualInterestRate)
    ) {
      expensive = {
        name: debt.name,
        remaining: roundFt(remaining),
        annualInterestRate: rate,
        monthlyInterestCost: roundFt((remaining * rate) / 100 / 12),
      };
    }
  }
  return { expensive, highestRate, anyRateRecorded: highestRate !== null };
}

/**
 * The order money should work in, judged on the real numbers:
 * emergency fund → expensive debt → tax-advantaged → investment.
 * The first step that is not done (and is knowable) is `next`; a step
 * the data cannot judge is `unknown` and never silently skipped.
 */
export function computeGoalOrder(params: {
  emergency: EmergencyFund;
  debts: Debt[];
  taxAdvantagedAmount: number | null;
  investmentsTotal: number;
}): GoalStep[] {
  const { expensive, highestRate, anyRateRecorded } = findExpensiveDebt(params.debts);
  const debtsRemaining = roundFt(
    params.debts.reduce((sum, debt) => sum + debtsCalculations.remaining(debt), 0),
  );

  const emergencyDone =
    params.emergency.missingAmount !== null && params.emergency.missingAmount <= 0;
  const debtDone = debtsRemaining <= 0 || (anyRateRecorded && expensive === null);
  const debtUnknown = debtsRemaining > 0 && !anyRateRecorded;

  const steps: GoalStep[] = [
    {
      id: 'emergency',
      status:
        params.emergency.monthsCovered === null
          ? 'unknown'
          : emergencyDone
            ? 'done'
            : 'pending',
      emergency: params.emergency,
    },
    {
      id: 'expensive-debt',
      status: debtUnknown ? 'unknown' : debtDone ? 'done' : 'pending',
      expensiveDebt: expensive,
      highestDebtRate: highestRate,
      debtsRemaining,
    },
    {
      id: 'tax-advantaged',
      // A recorded tax-advantaged balance means the step is in use; how
      // much room is left in it is not in the data, so it is never
      // marked done from here.
      status: params.taxAdvantagedAmount === null ? 'unknown' : 'pending',
      taxAdvantagedAmount: params.taxAdvantagedAmount,
    },
    {
      id: 'investment',
      status: 'pending',
      investmentsTotal: roundFt(params.investmentsTotal),
    },
  ];

  const next = steps.find((step) => step.status === 'pending' || step.status === 'unknown');
  if (next) next.status = 'next';
  return steps;
}

// ---------------------------------------------------------------------------
// Stress test
// ---------------------------------------------------------------------------

export interface StressTest {
  months: number;
  monthlyFixedCosts: number;
  /** Fixed costs for the whole income-loss period. */
  totalFixedCosts: number | null;
  reserve: number;
  /** How many months of fixed costs the reserve covers (1 decimal). */
  monthsCovered: number | null;
  /** Reserve left after the period; negative is the shortfall. */
  reserveAfter: number | null;
  shortfall: number | null;
  survives: boolean | null;
}

/**
 * "No income for N months, fixed costs keep running": the reserve
 * against the real monthly fixed costs. Variable spending is assumed
 * cut to zero, which the UI states — anything else would need an
 * invented cut rate.
 */
export function computeStressTest(params: {
  reserve: number;
  monthlyFixedCosts: number;
  months?: number;
}): StressTest {
  const months = params.months ?? STRESS_TEST_MONTHS;
  const fixed = Math.max(0, params.monthlyFixedCosts);
  if (fixed <= 0) {
    return {
      months,
      monthlyFixedCosts: 0,
      totalFixedCosts: null,
      reserve: roundFt(params.reserve),
      monthsCovered: null,
      reserveAfter: null,
      shortfall: null,
      survives: null,
    };
  }
  const totalFixedCosts = fixed * months;
  const reserveAfter = params.reserve - totalFixedCosts;
  return {
    months,
    monthlyFixedCosts: roundFt(fixed),
    totalFixedCosts: roundFt(totalFixedCosts),
    reserve: roundFt(params.reserve),
    monthsCovered: Math.round((params.reserve / fixed) * 10) / 10,
    reserveAfter: roundFt(reserveAfter),
    shortfall: roundFt(Math.max(0, -reserveAfter)),
    survives: reserveAfter >= 0,
  };
}

// ---------------------------------------------------------------------------
// Aggregator for the dashboard section
// ---------------------------------------------------------------------------

export interface DashboardNetWorth {
  breakdown: NetWorthBreakdown;
  /** Chronological monthly movements, ending at the reference month. */
  movements: NetWorthMovementMonth[];
  /** Movement of the reference month (last entry of `movements`). */
  currentMonthMovement: NetWorthMovementMonth;
  reserve: EmergencyReserve;
  emergency: EmergencyFund;
  savingsRate: SavingsRate;
  goalOrder: GoalStep[];
  stressTest: StressTest;
}

export function computeDashboardNetWorth(
  input: NetWorthInput & {
    year: number;
    month: number;
    /** Planned fixed costs of the reference month (budget-insights). */
    monthlyFixedCosts: number;
    /** Income received in the reference month. */
    incomeReceived: number;
  },
): DashboardNetWorth {
  const breakdown = computeNetWorth(input);
  const movements = computeNetWorthMovements(input);
  const currentMonthMovement = movements[movements.length - 1];
  const reserve = computeEmergencyReserve(input);
  const emergency = computeEmergencyFund({
    reserve: reserve.amount,
    monthlyFixedCosts: input.monthlyFixedCosts,
  });
  return {
    breakdown,
    movements,
    currentMonthMovement,
    reserve,
    emergency,
    savingsRate: computeSavingsRate({
      grossPutAside: currentMonthMovement.savingsGrossPutAside,
      withdrawals: currentMonthMovement.savingsWithdrawals,
      incomeReceived: input.incomeReceived,
    }),
    goalOrder: computeGoalOrder({
      emergency,
      debts: input.debts,
      taxAdvantagedAmount: computeTaxAdvantagedAmount(input),
      investmentsTotal: breakdown.investmentsTotal,
    }),
    stressTest: computeStressTest({
      reserve: reserve.amount,
      monthlyFixedCosts: input.monthlyFixedCosts,
    }),
  };
}
