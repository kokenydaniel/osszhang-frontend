import { budgetCalculations, dedupeDebtInstallmentExpenses } from '@/calculations/budget';
import { isSavingsGoalTransaction } from '@/types';
import type { CashTransaction, LedgerEntry, UtilityBill } from '@/types';
import { hasSettlementDate, today as getTodayDate } from '@/utils';
import { toHuf } from '@/utils/money';

/**
 * Budget design (phase 3) insight calculations: pure functions over the
 * month data `useBudgetPageData` already assembles.
 *
 * Conventions shared by every function here:
 * - All amounts are HUF (converted with `exchangeRates`, unknown currency
 *   excluded exactly like `budgetCalculations`) and rounded to whole Ft.
 * - `expenses` is the month expense list from the hook: real expenses plus
 *   virtual debt-installment / insurance-premium / savings-goal rows,
 *   reserves NOT included. Debt installments are de-duplicated here too,
 *   so passing the hook list as-is is safe.
 * - `bills` are the month utility bills. Pass the hook's bill portion
 *   callbacks so split bills count only the household share; without a
 *   callback the full bill total is used.
 * - Envelope (`isBudget`) rows: planned = frame amount, paid = költésnapló
 *   spent (refunds reduce it), still expected = unspent frame remainder.
 * - Nothing here reads the clock unless `today` is omitted.
 */

/**
 * CashTransaction has no recurring flag today. If one is ever added (or the
 * UI annotates rows), it is honoured by the fixed/variable and subscription
 * heuristics: `true` counts as fixed, `false` as variable.
 */
export type InsightTransaction = CashTransaction & {
  isRecurring?: boolean;
  recurring?: boolean;
};

export interface BudgetInsightsInput {
  expenses: InsightTransaction[];
  bills?: UtilityBill[];
  /** Household share of a bill's obligation. Defaults to the full total. */
  getBillObligationPortion?: (bill: UtilityBill) => number;
  /** Household share of a paid bill. Defaults to the obligation portion. */
  getBillPaidPortion?: (bill: UtilityBill) => number;
  exchangeRates?: Record<string, number>;
}

const DEBT_INSTALLMENT_ID_PREFIX = 'debt-installment-';
const DEBT_PAYMENT_ID_PREFIX = 'debt-payment-';
const INSURANCE_PREMIUM_ID_PREFIX = 'insurance-premium-';
const SAVINGS_GOAL_ID_PREFIX = 'goal-';

function ratesOf(input: BudgetInsightsInput): Record<string, number> {
  return input.exchangeRates ?? { HUF: 1 };
}

function billObligation(input: BudgetInsightsInput, bill: UtilityBill): number {
  return input.getBillObligationPortion ? input.getBillObligationPortion(bill) : bill.total;
}

function billPaid(input: BudgetInsightsInput, bill: UtilityBill): number {
  if (input.getBillPaidPortion) return input.getBillPaidPortion(bill);
  return billObligation(input, bill);
}

/** Accent- and case-insensitive form for keyword matching ("Előfizetések" -> "elofizetesek"). */
export function normalizeForMatch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function matchesAny(haystack: string, keywords: readonly string[]): boolean {
  return keywords.some((keyword) => haystack.includes(keyword));
}

function parseIsoDate(value: string | null | undefined): { year: number; month: number; day: number } | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function daysInMonthOf(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Whole days from `from` to `to` (positive when `to` is later). */
function diffDays(from: string, to: string): number | null {
  const a = parseIsoDate(from);
  const b = parseIsoDate(to);
  if (!a || !b) return null;
  const ms = Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day);
  return Math.round(ms / 86_400_000);
}

function roundFt(value: number): number {
  return Math.round(value);
}

function percentOf(part: number, whole: number): number | null {
  if (!Number.isFinite(whole) || whole <= 0) return null;
  return Math.round((part / whole) * 1000) / 10;
}

interface ItemAmounts {
  tx: InsightTransaction;
  planned: number;
  paid: number;
  stillExpected: number;
}

function expenseItems(input: BudgetInsightsInput): ItemAmounts[] {
  const rates = ratesOf(input);
  return dedupeDebtInstallmentExpenses(input.expenses)
    .filter((tx) => tx.type === 'expense' && !tx.isReserve)
    .map((tx) => {
      const planned = toHuf(tx.amount, tx.currency, rates);
      const paid = budgetCalculations.actualExpenseSpentAmount(tx, rates);
      let stillExpected = 0;
      if (!hasSettlementDate(tx.paidDate)) {
        stillExpected = tx.isBudget ? Math.max(0, planned - paid) : planned;
      }
      return { tx, planned, paid, stillExpected };
    });
}

// ---------------------------------------------------------------------------
// Planned / paid / still expected
// ---------------------------------------------------------------------------

export interface PlannedPaidExpected {
  /** Tervezett kiadás: every expense frame/amount + bill obligations. */
  planned: number;
  /** Kifizetve: settled expenses + envelope költésnapló spent + paid bills. */
  paid: number;
  /**
   * Még várható / még fizetendő: unpaid non-envelope items in full,
   * unspent envelope frame remainder, unpaid bill obligations.
   * `paid + stillExpected` can exceed `planned` when an envelope is
   * overspent (the overspend is already paid, nothing more is expected).
   */
  stillExpected: number;
  /** max(0, paid + stillExpected - planned): already-committed overspend. */
  committedOverPlanned: number;
  /** Only present when `incomes` was passed. */
  income?: {
    planned: number;
    received: number;
    /** Planned but not yet received; floored at 0. */
    stillExpected: number;
  };
}

export function computePlannedPaidExpected(
  input: BudgetInsightsInput & { incomes?: CashTransaction[] },
): PlannedPaidExpected {
  const rates = ratesOf(input);
  const bills = input.bills ?? [];
  const planned = budgetCalculations.calculateTotalProjectedExpense(
    input.expenses,
    bills,
    (bill) => billObligation(input, bill),
    rates,
  );
  const paid = budgetCalculations.calculateTotalActualSpent(
    input.expenses,
    bills,
    (bill) => billPaid(input, bill),
    rates,
  );
  const stillExpected = budgetCalculations.calculateUnpaidExpenses(
    input.expenses,
    bills,
    (bill) => billObligation(input, bill),
    rates,
  );

  const result: PlannedPaidExpected = {
    planned: roundFt(planned),
    paid: roundFt(paid),
    stillExpected: roundFt(stillExpected),
    committedOverPlanned: roundFt(Math.max(0, paid + stillExpected - planned)),
  };

  if (input.incomes) {
    const plannedIncome = budgetCalculations.calculateTotalProjectedIncome(input.incomes, rates);
    const received = budgetCalculations.calculateTotalIncomeReceived(input.incomes, rates);
    result.income = {
      planned: roundFt(plannedIncome),
      received: roundFt(received),
      stillExpected: roundFt(Math.max(0, plannedIncome - received)),
    };
  }
  return result;
}

// ---------------------------------------------------------------------------
// Still spendable + daily allowance
// ---------------------------------------------------------------------------

export interface StillSpendable {
  /**
   * balance - stillExpected - reservesTotal. NOT floored: a negative value
   * is real information (the balance does not cover what is still due) and
   * the UI should show it as a shortfall, not hide it behind 0.
   */
  amount: number;
  /** max(0, amount): the floor for "how much can I still spend" displays. */
  flooredAmount: number;
  /** max(0, -amount): how much is missing to cover the still-expected. */
  shortfall: number;
  isNegative: boolean;
  balance: number;
  stillExpected: number;
  reservesTotal: number;
}

/**
 * "Még elkölthető" from the actual balance: what is left once everything
 * still expected this month is paid. Pass `reservesTotal` (all reserves of
 * the month, paid or not — `budgetCalculations.calculateReservesTotal`) so
 * set-aside money is not spendable twice; with it, `amount` matches the
 * existing "Marad" (`disposableRemaining`) when stillExpected is the
 * unpaid total.
 */
export function computeStillSpendable(params: {
  balance: number;
  stillExpected: number;
  reservesTotal?: number;
}): StillSpendable {
  const reservesTotal = params.reservesTotal ?? 0;
  const amount = roundFt(params.balance - params.stillExpected - reservesTotal);
  return {
    amount,
    flooredAmount: Math.max(0, amount),
    shortfall: Math.max(0, -amount),
    isNegative: amount < 0,
    balance: roundFt(params.balance),
    stillExpected: roundFt(params.stillExpected),
    reservesTotal: roundFt(reservesTotal),
  };
}

/**
 * The design card's alternative formula: planned income - planned expense
 * - reserves. This is the month's planned surplus, independent of the
 * current bank balance; it is NOT the same number as
 * `computeStillSpendable`. Kept separate so the UI labels it honestly.
 */
export function computePlannedSurplus(params: {
  plannedIncome: number;
  plannedExpense: number;
  reservesTotal?: number;
}): number {
  return roundFt(params.plannedIncome - params.plannedExpense - (params.reservesTotal ?? 0));
}

export interface DailyAllowance {
  /** Days left in the month including today; whole month for a future month, 0 for a past month. */
  daysRemaining: number;
  /** Floored Ft/day so spending it every remaining day never exceeds the total. Null when no days remain. */
  dailyAmount: number | null;
  /** The (floored) total the daily amount was derived from. */
  totalSpendable: number;
}

export function computeDailyAllowance(params: {
  stillSpendable: number | StillSpendable;
  year: number;
  month: number;
  today?: string;
}): DailyAllowance {
  const total =
    typeof params.stillSpendable === 'number'
      ? Math.max(0, roundFt(params.stillSpendable))
      : params.stillSpendable.flooredAmount;
  const today = parseIsoDate(params.today ?? getTodayDate());
  const monthDays = daysInMonthOf(params.year, params.month);

  let daysRemaining: number;
  if (!today) {
    daysRemaining = monthDays;
  } else if (params.year === today.year && params.month === today.month) {
    daysRemaining = monthDays - today.day + 1; // today included
  } else if (params.year * 12 + params.month > today.year * 12 + today.month) {
    daysRemaining = monthDays;
  } else {
    daysRemaining = 0;
  }

  return {
    daysRemaining,
    dailyAmount: daysRemaining > 0 ? Math.floor(total / daysRemaining) : null,
    totalSpendable: total,
  };
}

// ---------------------------------------------------------------------------
// Fixed vs variable
// ---------------------------------------------------------------------------

/**
 * Fixed-cost heuristic. There is no recurring flag on CashTransaction, so
 * classification is, in order:
 * 1. An explicit `isRecurring`/`recurring` annotation when present.
 * 2. Virtual rows generated from other modules (debt installment,
 *    insurance premium, savings-goal set-aside) and utility bills: fixed.
 * 3. Category (then description) keyword match, accent-insensitive,
 *    against the category names the app actually creates (onboarding:
 *    Rezsi, Albérlet, Előfizetések, Telekom/One/Yettel/Digi/Vodafone,
 *    Szolgáltató; module patterns: hitel|tartoz|törleszt, biztosít) plus
 *    the design's fixed groups (lakhatás, rezsi, hitel, biztosítás,
 *    előfizetés).
 * 4. Everything else (Élelmiszer, Tankolás/Autó, Gyerek, Utazás,
 *    Sport/hobbi, envelopes without a fixed category, ...) is variable.
 * Callers can extend the keyword list via `extraFixedKeywords`
 * (already-normalized or not; they are normalized here).
 */
export const FIXED_CATEGORY_KEYWORDS: readonly string[] = [
  'lakhatas',
  'rezsi',
  'kozmu',
  'alberlet',
  'lakber',
  'kozos koltseg',
  'hitel',
  'tartozas',
  'torlesztes',
  'kolcson',
  'biztositas',
  'biztosit',
  'elofizetes',
  'szolgaltato',
  'telekom',
  'vodafone',
  'yettel',
  'digi',
  'internet',
  'mobil',
  'telefon',
  'bankkoltseg',
  'szamlavezet',
];

const FIXED_DESCRIPTION_KEYWORDS: readonly string[] = [
  'lakashitel',
  'torlesztes',
  'biztositas',
  'elofizetes',
  'alberlet',
  'lakber',
  'kozos koltseg',
  'reszlet',
];

export function isFixedExpense(
  tx: InsightTransaction,
  extraFixedKeywords: readonly string[] = [],
): boolean {
  const recurring = tx.isRecurring ?? tx.recurring;
  if (typeof recurring === 'boolean') return recurring;
  if (typeof tx.id === 'string') {
    if (
      tx.id.startsWith(DEBT_INSTALLMENT_ID_PREFIX) ||
      tx.id.startsWith(DEBT_PAYMENT_ID_PREFIX) ||
      tx.id.startsWith(INSURANCE_PREMIUM_ID_PREFIX) ||
      tx.id.startsWith(SAVINGS_GOAL_ID_PREFIX)
    ) {
      return true;
    }
  }
  const extra = extraFixedKeywords.map(normalizeForMatch).filter(Boolean);
  const category = normalizeForMatch(tx.category || '');
  if (category && matchesAny(category, [...FIXED_CATEGORY_KEYWORDS, ...extra])) return true;
  const description = normalizeForMatch(tx.description || '');
  return matchesAny(description, [...FIXED_DESCRIPTION_KEYWORDS, ...extra]);
}

export interface FixedVariableBucket {
  planned: number;
  paid: number;
  stillExpected: number;
  /** Planned as % of income (1 decimal); null when income is not positive. */
  percentOfIncome: number | null;
  /** Planned as % of total planned expense; null when nothing is planned. */
  percentOfPlanned: number | null;
}

export interface FixedVariableSplit {
  fixed: FixedVariableBucket;
  variable: FixedVariableBucket;
  totalPlanned: number;
  /** The income the percentages were computed against (0 when not given). */
  income: number;
}

export function computeFixedVariableSplit(
  input: BudgetInsightsInput & {
    /** Planned (or received) month income for the % figures. */
    income?: number;
    extraFixedKeywords?: readonly string[];
  },
): FixedVariableSplit {
  const sums = {
    fixed: { planned: 0, paid: 0, stillExpected: 0 },
    variable: { planned: 0, paid: 0, stillExpected: 0 },
  };
  for (const item of expenseItems(input)) {
    const bucket = isFixedExpense(item.tx, input.extraFixedKeywords) ? sums.fixed : sums.variable;
    bucket.planned += item.planned;
    bucket.paid += item.paid;
    bucket.stillExpected += item.stillExpected;
  }
  // Utility bills are rezsi: always fixed.
  for (const bill of input.bills ?? []) {
    sums.fixed.planned += billObligation(input, bill);
    if (hasSettlementDate(bill.paidDate)) {
      sums.fixed.paid += billPaid(input, bill);
    } else {
      sums.fixed.stillExpected += billObligation(input, bill);
    }
  }

  const income = input.income ?? 0;
  const totalPlanned = sums.fixed.planned + sums.variable.planned;
  const bucket = (s: { planned: number; paid: number; stillExpected: number }): FixedVariableBucket => ({
    planned: roundFt(s.planned),
    paid: roundFt(s.paid),
    stillExpected: roundFt(s.stillExpected),
    percentOfIncome: percentOf(s.planned, income),
    percentOfPlanned: percentOf(s.planned, totalPlanned),
  });
  return {
    fixed: bucket(sums.fixed),
    variable: bucket(sums.variable),
    totalPlanned: roundFt(totalPlanned),
    income: roundFt(income),
  };
}

// ---------------------------------------------------------------------------
// Month-end forecast (current month only)
// ---------------------------------------------------------------------------

export interface MonthEndForecast {
  daysInMonth: number;
  /** Days elapsed including today; the pace denominator. */
  daysElapsed: number;
  daysRemaining: number;
  variableSpentSoFar: number;
  variableDailyPace: number;
  /**
   * Variable spend projected to month end at the current pace
   * (spent / elapsed * daysInMonth), but never below what is already
   * spent + still expected on variable items, so committed variable
   * items are not lost when the pace is still low.
   */
  projectedVariableTotal: number;
  fixedPlanned: number;
  fixedStillExpected: number;
  paidSoFar: number;
  plannedTotal: number;
  /** fixedPlanned (or fixed paid+expected when higher) + projectedVariableTotal. */
  projectedTotalExpense: number;
  /** projectedTotalExpense - plannedTotal; positive = over plan. */
  projectedOverPlanned: number;
  /** Projected spend still ahead: projectedTotalExpense - paidSoFar. */
  projectedRemainingSpend: number;
  /** Unpaid reserves subtracted from the month-end balance (0 default). */
  unpaidReserves: number;
  /**
   * balance + expectedIncomeRemaining - projectedRemainingSpend
   * - unpaidReserves. Null when no balance was given. Unpaid reserves
   * leave the balance on their due date (as in the liquidity
   * calendar), so leaving them out would overstate month end.
   */
  projectedMonthEndBalance: number | null;
}

/**
 * Pace forecast for the current month; returns null for any other month
 * (a past month has actuals, a future month has no pace yet).
 */
export function computeMonthEndForecast(
  input: BudgetInsightsInput & {
    year: number;
    month: number;
    today?: string;
    balance?: number;
    expectedIncomeRemaining?: number;
    unpaidReserves?: number;
    extraFixedKeywords?: readonly string[];
  },
): MonthEndForecast | null {
  const today = parseIsoDate(input.today ?? getTodayDate());
  if (!today || today.year !== input.year || today.month !== input.month) return null;

  const split = computeFixedVariableSplit(input);
  const totals = computePlannedPaidExpected(input);
  const monthDays = daysInMonthOf(input.year, input.month);
  const daysElapsed = Math.min(today.day, monthDays);

  const variableSpent = split.variable.paid;
  const dailyPace = daysElapsed > 0 ? variableSpent / daysElapsed : 0;
  const paceProjection = dailyPace * monthDays;
  const committedVariable = variableSpent + split.variable.stillExpected;
  const projectedVariableTotal = Math.max(paceProjection, committedVariable, variableSpent);

  const fixedTotal = Math.max(
    split.fixed.planned,
    split.fixed.paid + split.fixed.stillExpected,
  );
  const projectedTotalExpense = fixedTotal + projectedVariableTotal;
  const projectedRemainingSpend = Math.max(0, projectedTotalExpense - totals.paid);

  return {
    daysInMonth: monthDays,
    daysElapsed,
    daysRemaining: monthDays - daysElapsed,
    variableSpentSoFar: roundFt(variableSpent),
    variableDailyPace: roundFt(dailyPace),
    projectedVariableTotal: roundFt(projectedVariableTotal),
    fixedPlanned: split.fixed.planned,
    fixedStillExpected: split.fixed.stillExpected,
    paidSoFar: totals.paid,
    plannedTotal: totals.planned,
    projectedTotalExpense: roundFt(projectedTotalExpense),
    projectedOverPlanned: roundFt(projectedTotalExpense - totals.planned),
    projectedRemainingSpend: roundFt(projectedRemainingSpend),
    unpaidReserves: roundFt(input.unpaidReserves ?? 0),
    projectedMonthEndBalance:
      input.balance === undefined
        ? null
        : roundFt(
            input.balance +
              (input.expectedIncomeRemaining ?? 0) -
              projectedRemainingSpend -
              (input.unpaidReserves ?? 0),
          ),
  };
}

// ---------------------------------------------------------------------------
// Liquidity calendar
// ---------------------------------------------------------------------------

export interface LiquidityEvent {
  kind: 'income' | 'expense' | 'envelope' | 'bill' | 'reserve';
  id: number | string;
  label: string;
  /** Signed: income positive, money out negative. */
  amount: number;
}

export interface LiquidityDay {
  date: string;
  income: number;
  /** Money out that day, as a positive number. */
  expense: number;
  netChange: number;
  /** Projected balance at end of day. */
  projectedBalance: number;
  events: LiquidityEvent[];
}

export interface LiquidityCalendar {
  startDate: string;
  endDate: string;
  startingBalance: number;
  days: LiquidityDay[];
  /** Lowest end-of-day projected balance in the range (first such day). */
  lowestPoint: { date: string; balance: number };
  endingBalance: number;
  /** True when the projection dips below zero at any point. */
  goesNegative: boolean;
}

/**
 * Daily projection from the current balance to month end.
 * - Range: today..month end for the current month, the whole month for a
 *   future (or past) month.
 * - Unpaid non-envelope expenses and bills land on their due date;
 *   overdue ones land on the first day (they are due now). Items due
 *   after the range are left out.
 * - Expected (unpaid) income lands on its due date, overdue income on
 *   the first day. Paid income/expenses are already in the balance and
 *   are not applied again.
 * - An envelope's unspent frame remainder has no real due date, so it is
 *   spread evenly over the remaining days (remainder Ft on the last day)
 *   instead of landing as one lump.
 * - Unpaid reserves, when passed, leave the balance on their due date.
 */
export function computeLiquidityCalendar(
  input: BudgetInsightsInput & {
    balance: number;
    year: number;
    month: number;
    incomes?: CashTransaction[];
    reserves?: CashTransaction[];
    today?: string;
  },
): LiquidityCalendar {
  const rates = ratesOf(input);
  const monthDays = daysInMonthOf(input.year, input.month);
  const monthStart = isoDate(input.year, input.month, 1);
  const endDate = isoDate(input.year, input.month, monthDays);
  const today = parseIsoDate(input.today ?? getTodayDate());
  const isCurrentMonth = today !== null && today.year === input.year && today.month === input.month;
  const startDate = isCurrentMonth ? isoDate(input.year, input.month, today.day) : monthStart;

  const dayCount = (diffDays(startDate, endDate) ?? 0) + 1;
  const eventsByDate = new Map<string, LiquidityEvent[]>();
  const addEvent = (date: string, event: LiquidityEvent) => {
    const list = eventsByDate.get(date) ?? [];
    list.push(event);
    eventsByDate.set(date, list);
  };
  /** Clamp a due date into the range; null when it falls after the range. */
  const clampDue = (dueDate: string): string | null => {
    const due = parseIsoDate(dueDate);
    if (!due) return startDate;
    const dueIso = isoDate(due.year, due.month, due.day);
    if (dueIso < startDate) return startDate;
    if (dueIso > endDate) return null;
    return dueIso;
  };

  for (const item of expenseItems(input)) {
    if (item.stillExpected <= 0) continue;
    if (item.tx.isBudget) {
      const perDay = Math.floor(item.stillExpected / dayCount);
      const remainder = roundFt(item.stillExpected - perDay * dayCount);
      for (let i = 0; i < dayCount; i += 1) {
        const amount = perDay + (i === dayCount - 1 ? remainder : 0);
        if (amount === 0) continue;
        const date = isoDate(input.year, input.month, Number(startDate.slice(8, 10)) + i);
        addEvent(date, {
          kind: 'envelope',
          id: item.tx.id,
          label: item.tx.description,
          amount: -amount,
        });
      }
    } else {
      const date = clampDue(item.tx.dueDate);
      if (date) {
        addEvent(date, {
          kind: 'expense',
          id: item.tx.id,
          label: item.tx.description,
          amount: -roundFt(item.stillExpected),
        });
      }
    }
  }

  for (const bill of input.bills ?? []) {
    if (hasSettlementDate(bill.paidDate)) continue;
    const date = clampDue(bill.dueDate);
    if (date) {
      addEvent(date, {
        kind: 'bill',
        id: bill.id,
        label: bill.type,
        amount: -roundFt(billObligation(input, bill)),
      });
    }
  }

  for (const income of input.incomes ?? []) {
    if (income.type !== 'income' || income.isReserve || isSavingsGoalTransaction(income)) continue;
    if (hasSettlementDate(income.paidDate)) continue;
    const date = clampDue(income.dueDate);
    if (date) {
      addEvent(date, {
        kind: 'income',
        id: income.id,
        label: income.description,
        amount: roundFt(toHuf(income.amount, income.currency, rates)),
      });
    }
  }

  for (const reserve of input.reserves ?? []) {
    if (hasSettlementDate(reserve.paidDate)) continue;
    const date = clampDue(reserve.dueDate);
    if (date) {
      addEvent(date, {
        kind: 'reserve',
        id: reserve.id,
        label: reserve.description,
        amount: -roundFt(Math.abs(toHuf(reserve.amount, reserve.currency, rates))),
      });
    }
  }

  const days: LiquidityDay[] = [];
  let balance = roundFt(input.balance);
  let lowestPoint = { date: startDate, balance: Number.POSITIVE_INFINITY };
  for (let i = 0; i < dayCount; i += 1) {
    const date = isoDate(input.year, input.month, Number(startDate.slice(8, 10)) + i);
    const events = eventsByDate.get(date) ?? [];
    const income = events.filter((e) => e.amount > 0).reduce((s, e) => s + e.amount, 0);
    const expense = events.filter((e) => e.amount < 0).reduce((s, e) => s - e.amount, 0);
    const netChange = income - expense;
    balance += netChange;
    days.push({ date, income, expense, netChange, projectedBalance: balance, events });
    if (balance < lowestPoint.balance) lowestPoint = { date, balance };
  }

  return {
    startDate,
    endDate,
    startingBalance: roundFt(input.balance),
    days,
    lowestPoint,
    endingBalance: balance,
    goesNegative: lowestPoint.balance < 0,
  };
}

// ---------------------------------------------------------------------------
// Subscriptions
// ---------------------------------------------------------------------------

/**
 * Subscription heuristic: category/description keyword match (the app's
 * own "Előfizetések" category plus common services), or an explicitly
 * recurring item at or below `smallRecurringMaxAmount`. Debt installments
 * and insurance premiums are fixed costs, not subscriptions, and are
 * never included. Amounts are treated as monthly (there is no frequency
 * field), so yearly = monthly * 12.
 */
export const SUBSCRIPTION_KEYWORDS: readonly string[] = [
  'elofizetes',
  'streaming',
  'netflix',
  'spotify',
  'youtube',
  'hbo',
  'disney',
  'icloud',
  'google one',
  'felhotarhely',
  'zene',
  'edzoterem',
  'konditerem',
  'gym',
  'tagsag',
  'klubdij',
  'antivirus',
  'microsoft 365',
  'adobe',
  'chatgpt',
];

export interface SubscriptionItem {
  id: number | string;
  name: string;
  category: string;
  monthlyAmount: number;
  yearlyAmount: number;
  dueDate: string | null;
  paidDate: string | null;
  isPaid: boolean;
}

export interface SubscriptionsSummary {
  items: SubscriptionItem[];
  monthlyTotal: number;
  yearlyTotal: number;
}

function isSubscriptionLike(tx: InsightTransaction): boolean {
  if (typeof tx.id === 'string') {
    if (
      tx.id.startsWith(DEBT_INSTALLMENT_ID_PREFIX) ||
      tx.id.startsWith(DEBT_PAYMENT_ID_PREFIX) ||
      tx.id.startsWith(INSURANCE_PREMIUM_ID_PREFIX)
    ) {
      return false;
    }
  }
  const text = `${normalizeForMatch(tx.category || '')} ${normalizeForMatch(tx.description || '')}`;
  return matchesAny(text, SUBSCRIPTION_KEYWORDS);
}

export function computeSubscriptions(
  input: BudgetInsightsInput & { smallRecurringMaxAmount?: number },
): SubscriptionsSummary {
  const rates = ratesOf(input);
  const smallMax = input.smallRecurringMaxAmount ?? 20_000;
  const items: SubscriptionItem[] = [];

  for (const item of expenseItems(input)) {
    const tx = item.tx;
    const recurring = tx.isRecurring ?? tx.recurring;
    const qualifies =
      isSubscriptionLike(tx) ||
      (recurring === true && item.planned > 0 && item.planned <= smallMax && !tx.isBudget);
    if (!qualifies) continue;

    if (tx.isBudget && tx.subItems && tx.subItems.length > 0) {
      // An "Előfizetések" envelope: its költésnapló entries are the
      // individual subscriptions; listing the envelope too would double.
      for (const entry of tx.subItems) {
        const monthly = roundFt(toHuf(-entry.amount, tx.currency, rates));
        if (monthly <= 0) continue;
        items.push({
          id: entry.id,
          name: entry.reason,
          category: tx.category,
          monthlyAmount: monthly,
          yearlyAmount: monthly * 12,
          dueDate: entry.date,
          paidDate: entry.date,
          isPaid: true,
        });
      }
      continue;
    }

    const monthly = roundFt(item.planned);
    if (monthly <= 0) continue;
    items.push({
      id: tx.id,
      name: tx.description,
      category: tx.category,
      monthlyAmount: monthly,
      yearlyAmount: monthly * 12,
      dueDate: tx.dueDate,
      paidDate: tx.paidDate,
      isPaid: hasSettlementDate(tx.paidDate),
    });
  }

  items.sort((a, b) => b.monthlyAmount - a.monthlyAmount);
  const monthlyTotal = items.reduce((s, i) => s + i.monthlyAmount, 0);
  return { items, monthlyTotal, yearlyTotal: monthlyTotal * 12 };
}

// ---------------------------------------------------------------------------
// Category frame learning suggestion
// ---------------------------------------------------------------------------

export interface CategoryFrameHistoryMonth {
  /** e.g. "2026-11"; only used for display, order is chronological input order. */
  yearMonth?: string;
  spent: number;
  frame: number;
}

/**
 * One complete month of envelope history for one category.
 * Only költésnapló entries DATED inside `yearMonth` count: a cloned or
 * long-lived envelope transaction can carry entries from other months,
 * and summing all subItems made one month look like ~14 months of spend
 * (95 000 Ft frame -> 1 368 053 Ft "average"). Entries are de-duplicated
 * by id, incomes/reserves/non-envelope rows never count.
 */
export function buildCategoryFrameHistoryMonth(params: {
  transactions: readonly CashTransaction[];
  category: string;
  yearMonth: string;
  exchangeRates?: Record<string, number>;
}): CategoryFrameHistoryMonth {
  const rates = params.exchangeRates ?? { HUF: 1 };
  const rows = params.transactions.filter(
    (t) => t.type === 'expense' && t.isBudget && !t.isReserve && !t.isSavingsGoal && t.category === params.category,
  );
  const seen = new Set<number>();
  let spent = 0;
  for (const row of rows) {
    for (const entry of row.subItems ?? []) {
      if (!entry.date?.startsWith(params.yearMonth) || seen.has(entry.id)) continue;
      seen.add(entry.id);
      spent += toHuf(-entry.amount, row.currency, rates);
    }
  }
  return {
    yearMonth: params.yearMonth,
    frame: rows.reduce((s, t) => s + toHuf(t.amount, t.currency, rates), 0),
    spent: Math.max(0, spent),
  };
}

export interface CategoryFrameSuggestion {
  category: string;
  currentFrame: number;
  suggestedFrame: number;
  increaseAmount: number;
  increasePercent: number | null;
  /** Months (of those considered) where spent exceeded the frame. */
  overMonths: number;
  monthsConsidered: number;
  averageSpent: number;
}

/**
 * Suggest a higher frame when a category overspent its frame in at least
 * 2 of the last 3 months. Suggested frame = average spent over the
 * considered months, rounded to `roundingStep` (default 5 000 Ft).
 * Returns null when there is not enough history (<2 months), the
 * overspend is not recurrent, or the average does not exceed the current
 * frame. History must be chronological, oldest first.
 */
export function suggestCategoryFrame(params: {
  category: string;
  currentFrame: number;
  history: CategoryFrameHistoryMonth[];
  roundingStep?: number;
}): CategoryFrameSuggestion | null {
  const considered = params.history.slice(-3).filter((m) => m.frame > 0);
  if (considered.length < 2) return null;
  const overMonths = considered.filter((m) => m.spent > m.frame).length;
  if (overMonths < 2) return null;

  const averageSpent = considered.reduce((s, m) => s + m.spent, 0) / considered.length;
  // Sanity guard: an average several times the frame is a data/scope
  // error, not a suggestion worth showing (e.g. +1342%).
  if (params.currentFrame > 0 && averageSpent > params.currentFrame * 2.5) return null;
  if (considered.some((m) => m.spent > m.frame * 4)) return null;
  const step = params.roundingStep && params.roundingStep > 0 ? params.roundingStep : 5_000;
  const suggestedFrame = Math.round(averageSpent / step) * step;
  if (suggestedFrame <= params.currentFrame) return null;

  return {
    category: params.category,
    currentFrame: roundFt(params.currentFrame),
    suggestedFrame,
    increaseAmount: suggestedFrame - roundFt(params.currentFrame),
    increasePercent: percentOf(suggestedFrame - params.currentFrame, params.currentFrame),
    overMonths,
    monthsConsidered: considered.length,
    averageSpent: roundFt(averageSpent),
  };
}

export function suggestCategoryFrames(
  categories: Array<{
    category: string;
    currentFrame: number;
    history: CategoryFrameHistoryMonth[];
  }>,
  roundingStep?: number,
): CategoryFrameSuggestion[] {
  return categories
    .map((c) => suggestCategoryFrame({ ...c, roundingStep }))
    .filter((s): s is CategoryFrameSuggestion => s !== null)
    .sort((a, b) => b.increaseAmount - a.increaseAmount);
}

// ---------------------------------------------------------------------------
// Merchant / place breakdown of envelope költésnapló entries
// ---------------------------------------------------------------------------

export interface MerchantEntry {
  id: number;
  date: string;
  reason: string;
  /** Spent amount in HUF: positive = spending, negative = refund. */
  spentAmount: number;
}

export interface MerchantGroup {
  merchant: string;
  /** Net spent at this place (refunds reduce it). */
  amount: number;
  /** % of total net spent, 1 decimal; null when total is not positive. */
  sharePercent: number | null;
  entryCount: number;
  /** Newest first; same-date ties by larger (later-recorded) id. */
  entries: MerchantEntry[];
}

export interface MerchantBreakdown {
  /** Sorted by amount, largest first. */
  merchants: MerchantGroup[];
  totalSpent: number;
  entryCount: number;
  /** Every entry, newest first; same-date ties by larger id. */
  chronologicalEntries: MerchantEntry[];
}

/**
 * Group envelope költésnapló entries by their `reason` (the place/bolt
 * field). Grouping is by the full reason text, case-insensitively
 * ("ALDI" and "Aldi" merge, first-seen spelling is displayed); there is
 * no separate place/note field to split on. Entries are always returned
 * newest first (same-date ties by larger id), like every recorded list.
 */
export function computeMerchantBreakdown(
  entries: readonly LedgerEntry[],
  options?: {
    currency?: string;
    exchangeRates?: Record<string, number>;
    unknownLabel?: string;
  },
): MerchantBreakdown {
  const rates = options?.exchangeRates ?? { HUF: 1 };
  const unknownLabel = options?.unknownLabel ?? 'Ismeretlen hely';

  const mappedEntries: MerchantEntry[] = entries.map((entry) => ({
    id: entry.id,
    date: entry.date,
    reason: entry.reason?.trim() || unknownLabel,
    spentAmount: roundFt(toHuf(-entry.amount, options?.currency, rates)),
  }));
  // Group in oldest-first order only so the displayed merchant spelling
  // stays the first-seen one; every returned list is newest first.
  const oldestFirst = [...mappedEntries].sort(
    (a, b) => a.date.localeCompare(b.date) || a.id - b.id,
  );
  const chronologicalEntries = [...mappedEntries].sort(
    (a, b) => b.date.localeCompare(a.date) || b.id - a.id,
  );

  const groups = new Map<string, MerchantGroup>();
  for (const entry of oldestFirst) {
    const key = normalizeForMatch(entry.reason);
    const group = groups.get(key) ?? {
      merchant: entry.reason,
      amount: 0,
      sharePercent: null,
      entryCount: 0,
      entries: [],
    };
    group.amount += entry.spentAmount;
    group.entryCount += 1;
    group.entries.push(entry);
    groups.set(key, group);
  }

  const totalSpent = chronologicalEntries.reduce((s, e) => s + e.spentAmount, 0);
  const merchants = [...groups.values()]
    .map((group) => ({
      ...group,
      entries: [...group.entries].sort(
        (a, b) => b.date.localeCompare(a.date) || b.id - a.id,
      ),
      sharePercent: percentOf(group.amount, totalSpent),
    }))
    .sort((a, b) => b.amount - a.amount);

  return { merchants, totalSpent, entryCount: chronologicalEntries.length, chronologicalEntries };
}

// ---------------------------------------------------------------------------
// Late / early payment badge
// ---------------------------------------------------------------------------

export interface PaymentTimingBadge {
  kind: 'late' | 'early' | 'on-time';
  /** paid - due in days: positive = late, negative = early. */
  diffDays: number;
  /** Hungarian label, e.g. "3 nap késéssel", "2 nappal korábban". */
  label: string;
}

/** Null when the item is not paid yet or either date is invalid. */
export function paymentTimingBadge(
  dueDate: string,
  paidDate: string | null | undefined,
): PaymentTimingBadge | null {
  if (!hasSettlementDate(paidDate)) return null;
  const diff = diffDays(dueDate, paidDate as string);
  if (diff === null) return null;
  if (diff > 0) {
    return { kind: 'late', diffDays: diff, label: `${diff} nap késéssel` };
  }
  if (diff < 0) {
    const days = -diff;
    return {
      kind: 'early',
      diffDays: diff,
      label: days === 1 ? '1 nappal korábban' : `${days} nappal korábban`,
    };
  }
  return { kind: 'on-time', diffDays: 0, label: 'Határidőre fizetve' };
}

export const budgetInsights = {
  computePlannedPaidExpected,
  computeStillSpendable,
  computePlannedSurplus,
  computeDailyAllowance,
  isFixedExpense,
  computeFixedVariableSplit,
  computeMonthEndForecast,
  computeLiquidityCalendar,
  computeSubscriptions,
  suggestCategoryFrame,
  suggestCategoryFrames,
  computeMerchantBreakdown,
  paymentTimingBadge,
};
