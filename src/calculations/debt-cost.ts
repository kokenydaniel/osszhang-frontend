import type { Debt } from '@/types';

/**
 * True-cost math for debts. Pure: „today” is passed in, nothing is read
 * from the clock or the network, and missing rate/payment data yields
 * an explicit missing-data result instead of an invented number.
 *
 * Formula (shown in the UI): month-by-month amortisation — each month
 * interest = remaining balance × (annual rate / 12), the rest of the
 * monthly payment reduces the balance; the last payment is smaller.
 * This is more honest than months × payment − balance, which charges a
 * full final instalment that is never paid.
 */

export interface AmortisationResult {
  /** Months until the balance reaches zero; null when it never does. */
  months: number | null;
  /** Total interest still to pay; null when it never finishes. */
  totalInterest: number | null;
  /** Smallest monthly payment that covers the first month's interest. */
  minimumViablePayment: number;
  /** Payment does not cover the monthly interest (balance grows). */
  isUnderwater: boolean;
}

const MAX_MONTHS = 1200;

export function simulateAmortisation(
  remaining: number,
  annualRatePercent: number | null | undefined,
  monthlyPayment: number | null | undefined,
): AmortisationResult {
  const balance0 = Math.max(0, Number(remaining) || 0);
  const rate = Math.max(0, Number(annualRatePercent) || 0) / 100 / 12;
  const payment = Math.max(0, Number(monthlyPayment) || 0);
  const minimumViablePayment = rate > 0 ? Math.floor(balance0 * rate) + 1 : 0;

  if (balance0 <= 0) {
    return { months: 0, totalInterest: 0, minimumViablePayment: 0, isUnderwater: false };
  }
  if (payment <= 0 || (rate > 0 && payment <= balance0 * rate)) {
    return { months: null, totalInterest: null, minimumViablePayment, isUnderwater: true };
  }

  let balance = balance0;
  let totalInterest = 0;
  let months = 0;
  while (balance > 0 && months < MAX_MONTHS) {
    const interest = balance * rate;
    totalInterest += interest;
    balance = balance + interest - Math.min(payment, balance + interest);
    months += 1;
  }
  if (balance > 0) {
    return { months: null, totalInterest: null, minimumViablePayment, isUnderwater: true };
  }
  return {
    months,
    totalInterest: Math.round(totalInterest),
    minimumViablePayment,
    isUnderwater: false,
  };
}

function addMonths(isoDate: string, months: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1 + months, d));
  return date.toISOString().slice(0, 10);
}

export type DebtCostStatus =
  | 'paid-off'
  | 'active'
  | 'underwater'
  | 'missing-rate'
  | 'missing-payment';

export interface DebtCost {
  debtId: number;
  name: string;
  remaining: number;
  annualRatePercent: number | null;
  monthlyPayment: number | null;
  status: DebtCostStatus;
  /** Interest still to pay (null when not computable from real data). */
  remainingInterest: number | null;
  /** Remaining balance + remaining interest. */
  totalRemainingCost: number | null;
  months: number | null;
  payoffDate: string | null;
  minimumViablePayment: number | null;
}

export function computeDebtCost(debt: Debt, todayIso: string): DebtCost {
  const remaining = Math.max(0, Number(debt.targetAmount) - Number(debt.paidAmount));
  const annualRatePercent =
    debt.annualInterestRate === null || debt.annualInterestRate === undefined
      ? null
      : Number(debt.annualInterestRate);
  const monthlyPayment =
    debt.minimumPayment === null || debt.minimumPayment === undefined
      ? null
      : Number(debt.minimumPayment);

  const base: DebtCost = {
    debtId: debt.id,
    name: debt.name,
    remaining,
    annualRatePercent,
    monthlyPayment,
    status: 'active',
    remainingInterest: null,
    totalRemainingCost: null,
    months: null,
    payoffDate: null,
    minimumViablePayment: null,
  };

  if (remaining <= 0) {
    return { ...base, status: 'paid-off', remainingInterest: 0, totalRemainingCost: 0, months: 0 };
  }
  if (annualRatePercent === null) return { ...base, status: 'missing-rate' };
  if (monthlyPayment === null || monthlyPayment <= 0) {
    return { ...base, status: 'missing-payment' };
  }

  const sim = simulateAmortisation(remaining, annualRatePercent, monthlyPayment);
  if (sim.isUnderwater || sim.months === null || sim.totalInterest === null) {
    return {
      ...base,
      status: 'underwater',
      minimumViablePayment: sim.minimumViablePayment,
    };
  }
  return {
    ...base,
    status: 'active',
    remainingInterest: sim.totalInterest,
    totalRemainingCost: remaining + sim.totalInterest,
    months: sim.months,
    payoffDate: addMonths(todayIso, sim.months),
    minimumViablePayment: sim.minimumViablePayment,
  };
}

export interface TotalDebtCost {
  costs: DebtCost[];
  totalRemaining: number;
  /** Interest summed over computable debts only. */
  totalRemainingInterest: number;
  totalRemainingCost: number;
  /** Debts excluded from the interest total, with the reason in status. */
  excluded: DebtCost[];
  underwater: DebtCost[];
}

export function computeTotalDebtCost(debts: readonly Debt[], todayIso: string): TotalDebtCost {
  const costs = debts.map((debt) => computeDebtCost(debt, todayIso));
  const computable = costs.filter((c) => c.remainingInterest !== null);
  return {
    costs,
    totalRemaining: costs.reduce((sum, c) => sum + c.remaining, 0),
    totalRemainingInterest: computable.reduce(
      (sum, c) => sum + (c.remainingInterest ?? 0),
      0,
    ),
    totalRemainingCost: computable.reduce((sum, c) => sum + (c.totalRemainingCost ?? 0), 0),
    excluded: costs.filter(
      (c) => c.status === 'missing-rate' || c.status === 'missing-payment',
    ),
    underwater: costs.filter((c) => c.status === 'underwater'),
  };
}

export interface ExtraPaymentSimulation {
  extraMonthly: number;
  baseMonths: number | null;
  newMonths: number;
  newPayoffDate: string;
  /** Null when the base payment never finishes (nothing to compare). */
  monthsSaved: number | null;
  interestSaved: number | null;
  baseUnderwater: boolean;
}

/**
 * What an extra monthly payment buys on one debt. Null when the debt
 * lacks rate/payment data or the extra amount is not positive; when the
 * current payment is underwater but the raised one is viable, the new
 * finish is shown and the savings stay null (no fake comparison).
 */
export function simulateExtraPayment(
  debt: Debt,
  extraMonthly: number,
  todayIso: string,
): ExtraPaymentSimulation | null {
  const cost = computeDebtCost(debt, todayIso);
  if (cost.status === 'paid-off' || cost.status === 'missing-rate') return null;
  if (cost.monthlyPayment === null || cost.annualRatePercent === null) return null;
  const extra = Math.max(0, Number(extraMonthly) || 0);
  if (extra <= 0) return null;

  const accelerated = simulateAmortisation(
    cost.remaining,
    cost.annualRatePercent,
    cost.monthlyPayment + extra,
  );
  if (accelerated.months === null || accelerated.totalInterest === null) return null;

  const baseUnderwater = cost.status === 'underwater';
  return {
    extraMonthly: extra,
    baseMonths: cost.months,
    newMonths: accelerated.months,
    newPayoffDate: addMonths(todayIso, accelerated.months),
    monthsSaved:
      cost.months === null ? null : Math.max(0, cost.months - accelerated.months),
    interestSaved:
      cost.remainingInterest === null
        ? null
        : Math.max(0, cost.remainingInterest - accelerated.totalInterest),
    baseUnderwater,
  };
}

export type DebtStatusBadgeKind = 'paid' | 'overdue' | 'pending';

export interface DebtStatusBadge {
  kind: DebtStatusBadgeKind;
  label: string;
}

/**
 * Compact status for a debt row, from real data only: paid off, this
 * month's instalment recorded, due day passed without a recorded
 * instalment, or simply still payable. `paidPeriods` are YYYY-MM
 * strings from the debt's instalment history.
 */
export function debtStatusBadge(
  debt: Debt,
  todayIso: string,
  paidPeriods: readonly string[],
): DebtStatusBadge {
  const remaining = Math.max(0, Number(debt.targetAmount) - Number(debt.paidAmount));
  if (remaining <= 0) return { kind: 'paid', label: 'Kifizetve' };

  const currentPeriod = todayIso.slice(0, 7);
  if (paidPeriods.includes(currentPeriod)) {
    return { kind: 'paid', label: 'Ebben a hónapban fizetve' };
  }
  const dueDay = debt.dueDay ? Number(debt.dueDay) : null;
  const todayDay = Number(todayIso.slice(8, 10));
  if (dueDay !== null && dueDay > 0 && todayDay > dueDay) {
    return { kind: 'overdue', label: `Lejárt: hó ${dueDay}.` };
  }
  return { kind: 'pending', label: dueDay ? `Esedékes: hó ${dueDay}.` : 'Fizetendő' };
}
