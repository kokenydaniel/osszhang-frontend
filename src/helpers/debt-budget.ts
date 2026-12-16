import { toDayjs, yearMonthPrefix } from '@/utils/dates';
import { matchPaymentCategory } from '@/settings/debts';
import {
  findPaymentsForPeriod,
  paymentKind,
} from '@/helpers/debt-installment-payments';
import type { CashTransaction } from '@/types';
import type { Debt } from '@/types/debts';

export const DEBT_BUDGET_ID_PREFIX = 'debt-installment-';
export const DEBT_PAYMENT_ID_PREFIX = 'debt-payment-';

export function debtInstallmentId(debtId: number, year: number, month: number): string {
  return `${DEBT_BUDGET_ID_PREFIX}${debtId}-${year}-${month}`;
}

export function debtPaymentId(debtId: number, paymentId: string): string {
  return `${DEBT_PAYMENT_ID_PREFIX}${debtId}-${paymentId}`;
}

/**
 * Legacy installment row id. A second (duplicate) installment for the
 * same period carries its payment id as a suffix so the two rows stay
 * distinguishable; the first one keeps the plain legacy id.
 */
export function parseDebtInstallmentId(
  id: string | number,
): { debtId: number; year: number; month: number; paymentId: string | null } | null {
  if (typeof id !== 'string' || !id.startsWith(DEBT_BUDGET_ID_PREFIX)) return null;
  const rest = id.slice(DEBT_BUDGET_ID_PREFIX.length);
  const match = rest.match(/^(\d+)-(\d{4})-(\d{1,2})(?:-(.+))?$/);
  if (!match) return null;
  return {
    debtId: Number(match[1]),
    year: Number(match[2]),
    month: Number(match[3]),
    paymentId: match[4] ?? null,
  };
}

export function parseDebtPaymentId(
  id: string | number,
): { debtId: number; paymentId: string } | null {
  if (typeof id !== 'string' || !id.startsWith(DEBT_PAYMENT_ID_PREFIX)) return null;
  const rest = id.slice(DEBT_PAYMENT_ID_PREFIX.length);
  const match = rest.match(/^(\d+)-(.+)$/);
  if (!match) return null;
  return { debtId: Number(match[1]), paymentId: match[2] };
}

export function isDebtInstallmentTransaction(tx: Pick<CashTransaction, 'id'>): boolean {
  return typeof tx.id === 'string' && tx.id.startsWith(DEBT_BUDGET_ID_PREFIX);
}

export function isDebtPaymentTransaction(tx: Pick<CashTransaction, 'id'>): boolean {
  return typeof tx.id === 'string' && tx.id.startsWith(DEBT_PAYMENT_ID_PREFIX);
}

/** Any synthetic budget row that is one recorded (or planned) debt payment. */
export function isDebtBudgetTransaction(tx: Pick<CashTransaction, 'id'>): boolean {
  return isDebtInstallmentTransaction(tx) || isDebtPaymentTransaction(tx);
}

function installmentDueDate(debt: Debt, year: number, month: number): string {
  const day = Math.min(Math.max(debt.dueDay ?? 1, 1), 28);
  return `${yearMonthPrefix(year, month)}-${String(day).padStart(2, '0')}`;
}

function monthIndex(year: number, month: number): number {
  return year * 12 + month;
}

/**
 * Budget rows for one month, one row per recorded payment:
 * - actual installment/extra payments of the period, at their real
 *   amount and payment date, even when the debt is fully repaid or
 *   budget sync is off (the money really left the account);
 * - plus the planned installment only while sync is on, the debt still
 *   has a balance, and no installment was recorded for the period yet.
 * An extra prepayment never replaces the planned installment.
 */
export function buildDebtBudgetExpenses(
  debts: Debt[],
  year: number,
  month: number,
  categories: string[],
  categoryPattern: string,
): CashTransaction[] {
  const target = monthIndex(year, month);
  const category = matchPaymentCategory(categories, categoryPattern);
  const rows: CashTransaction[] = [];

  for (const debt of debts) {
    const payments = findPaymentsForPeriod(debt, year, month);
    const installments = payments.filter((p) => paymentKind(p) === 'installment');
    const dueDate = installmentDueDate(debt, year, month);

    installments.forEach((payment, index) => {
      const amount = Math.abs(Number(payment.amount) || 0);
      if (amount <= 0) return;
      rows.push({
        id:
          index === 0
            ? debtInstallmentId(debt.id, year, month)
            : `${debtInstallmentId(debt.id, year, month)}-${payment.id ?? index}`,
        walletId: debt.walletId ?? null,
        type: 'expense',
        description: `${debt.name} — havi részlet`,
        category,
        amount,
        dueDate,
        paidDate: payment.paidAt?.slice(0, 10) || dueDate,
        isBudget: false,
        isReserve: false,
      });
    });

    for (const payment of payments) {
      if (paymentKind(payment) !== 'extra') continue;
      const amount = Math.abs(Number(payment.amount) || 0);
      if (amount <= 0 || payment.id == null) continue;
      const paidDate = payment.paidAt?.slice(0, 10) || dueDate;
      rows.push({
        id: debtPaymentId(debt.id, payment.id),
        walletId: debt.walletId ?? null,
        type: 'expense',
        description: `${debt.name} — előtörlesztés`,
        category,
        amount,
        dueDate: paidDate,
        paidDate,
        isBudget: false,
        isReserve: false,
      });
    }

    const planned =
      installments.length === 0 &&
      !!debt.budgetSyncEnabled &&
      !!debt.minimumPayment &&
      debt.minimumPayment > 0 &&
      !!debt.budgetStartYear &&
      !!debt.budgetStartMonth &&
      monthIndex(debt.budgetStartYear, debt.budgetStartMonth) <= target &&
      debt.targetAmount - debt.paidAmount > 0;

    if (planned) {
      rows.push({
        id: debtInstallmentId(debt.id, year, month),
        walletId: debt.walletId ?? null,
        type: 'expense',
        description: `${debt.name} — havi részlet`,
        category,
        amount: debt.minimumPayment ?? 0,
        dueDate,
        paidDate: null,
        isBudget: false,
        isReserve: false,
      });
    }
  }

  return rows;
}

export function isUpcomingWithinDays(dueDate: string, referenceDate: string, days = 3): boolean {
  const due = toDayjs(dueDate).startOf('day');
  const ref = toDayjs(referenceDate).startOf('day');
  const end = ref.add(days, 'day');
  return !due.isBefore(ref, 'day') && !due.isAfter(end, 'day');
}

export function isOverdueUnpaid(
  item: { dueDate: string; paidDate?: string | null },
  referenceDate: string,
): boolean {
  if (item.paidDate) return false;
  return toDayjs(item.dueDate).startOf('day').isBefore(toDayjs(referenceDate).startOf('day'), 'day');
}
