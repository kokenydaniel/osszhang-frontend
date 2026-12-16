import { debtsCalculations } from '@/calculations/debts';
import { yearMonthPrefix } from '@/utils/dates';
import type { CashTransaction } from '@/types';
import type {
  CreateDebtPaymentPayload,
  Debt,
  DebtInstallmentPayment,
  DebtPaymentKind,
  UpdateDebtPaymentPayload,
} from '@/types/debts';

function legacyPayments(debt: Debt): DebtInstallmentPayment[] {
  return (debt.paidInstallmentMonths ?? []).map((period) => ({
    kind: 'installment' as const,
    period,
    paidAt: null,
    amount: debt.minimumPayment ?? 0,
    principalAmount: null,
    interestAmount: null,
    feeAmount: null,
    source: 'budget' as const,
  }));
}

/** Legacy rows carry no kind; every pre-existing record is a monthly installment. */
export function paymentKind(payment: DebtInstallmentPayment): DebtPaymentKind {
  return payment.kind === 'extra' && payment.kindExplicit !== false ? 'extra' : 'installment';
}

export function paymentKindLabel(kind: DebtPaymentKind): string {
  return kind === 'extra' ? 'Előtörlesztés' : 'Részlet';
}

/**
 * Every recorded payment (installments and extras), newest period first.
 * The name is kept for the existing callers; kind filtering happens in
 * the helpers below, never by dropping extras here.
 */
export function resolveInstallmentPayments(debt: Debt): DebtInstallmentPayment[] {
  const rows = debt.installmentPayments?.length ? debt.installmentPayments : legacyPayments(debt);
  return [...rows].sort(
    (a, b) =>
      b.period.localeCompare(a.period) ||
      (b.paidAt ?? '').localeCompare(a.paidAt ?? '') ||
      String(a.id ?? '').localeCompare(String(b.id ?? '')),
  );
}

export function findPaymentsForPeriod(
  debt: Debt,
  year: number,
  month: number,
): DebtInstallmentPayment[] {
  const ym = yearMonthPrefix(year, month);
  return resolveInstallmentPayments(debt).filter((p) => p.period === ym);
}

export function findInstallmentPaymentsForPeriod(
  debt: Debt,
  year: number,
  month: number,
): DebtInstallmentPayment[] {
  return findPaymentsForPeriod(debt, year, month).filter(
    (p) => paymentKind(p) === 'installment',
  );
}

/** The one regular installment for a period, if it was already recorded. */
export function findInstallmentPaymentForPeriod(
  debt: Debt,
  year: number,
  month: number,
): DebtInstallmentPayment | null {
  return findInstallmentPaymentsForPeriod(debt, year, month)[0] ?? null;
}

export function isInstallmentPeriodPaid(debt: Debt, year: number, month: number): boolean {
  return findInstallmentPaymentForPeriod(debt, year, month) !== null;
}

/** Periods whose regular installment is settled (extras do not settle a month). */
export function paidInstallmentPeriods(debt: Debt): string[] {
  return [
    ...new Set(
      resolveInstallmentPayments(debt)
        .filter((p) => paymentKind(p) === 'installment')
        .map((p) => p.period),
    ),
  ].sort();
}

export function paidInstallmentMonthsFromPayments(payments: DebtInstallmentPayment[]): string[] {
  return [
    ...new Set(
      payments.filter((p) => paymentKind(p) === 'installment').map((p) => p.period),
    ),
  ].sort();
}

export interface DuplicateInstallmentPeriod {
  period: string;
  payments: DebtInstallmentPayment[];
  warningKey: string;
}

function paymentFingerprint(payment: DebtInstallmentPayment): string {
  if (payment.id) return payment.id;
  const raw = [payment.period, payment.paidAt ?? '', payment.amount, payment.source].join('|');
  let hash = 0;
  for (let i = 0; i < raw.length; i += 1) hash = (hash * 31 + raw.charCodeAt(i)) >>> 0;
  return `legacy-${hash.toString(36)}`;
}

export function duplicateInstallmentWarningKey(
  period: string,
  payments: DebtInstallmentPayment[],
): string {
  return `installment-period:${period}:${payments.map(paymentFingerprint).sort().join(':')}`;
}

export function suspectedDuplicateWarningKey(
  payment: DebtInstallmentPayment,
  transactionId: string | number,
): string {
  return `budget-transaction:${paymentFingerprint(payment)}:${transactionId}`;
}

/**
 * Legacy data can hold two regular installments for the same month (the
 * old budget row plus a debts-page payment). They are only flagged here;
 * nothing is deleted automatically.
 */
export function duplicateInstallmentPeriods(debt: Debt): DuplicateInstallmentPeriod[] {
  const byPeriod = new Map<string, DebtInstallmentPayment[]>();
  for (const payment of resolveInstallmentPayments(debt)) {
    if (paymentKind(payment) !== 'installment') continue;
    const rows = byPeriod.get(payment.period) ?? [];
    rows.push(payment);
    byPeriod.set(payment.period, rows);
  }
  const dismissed = new Set(debt.dismissedDuplicateWarnings ?? []);
  return [...byPeriod.entries()]
    .filter(([, payments]) => payments.length > 1)
    .map(([period, payments]) => ({
      period,
      payments,
      warningKey: duplicateInstallmentWarningKey(period, payments),
    }))
    .filter((row) => !dismissed.has(row.warningKey))
    .sort((a, b) => b.period.localeCompare(a.period));
}

export interface SuspectedDuplicateDebtPayment {
  debtId: number;
  debtName: string;
  payment: DebtInstallmentPayment;
  transaction: CashTransaction;
  period: string;
  warningKey: string;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function isRealBudgetExpense(tx: CashTransaction): boolean {
  if (typeof tx.id === 'string' && !/^\d+$/.test(tx.id)) return false;
  return tx.type === 'expense' && !tx.isReserve && !tx.isBudget && !!tx.paidDate;
}

/**
 * A separate real budget expense that looks like the same money as a
 * recorded debt payment (same debt named in the description, same
 * amount, same month) — the leftover of the old "also record it in the
 * budget" flow. Flagged for a human decision only; each real expense
 * can be suspected against at most one payment.
 */
export function findSuspectedDuplicateDebtPayments(
  debt: Debt,
  transactions: CashTransaction[],
): SuspectedDuplicateDebtPayment[] {
  const debtName = normalizeText(debt.name);
  const candidates = transactions.filter(isRealBudgetExpense);
  const usedTransactionIds = new Set<string>();
  const suspected: SuspectedDuplicateDebtPayment[] = [];

  for (const payment of resolveInstallmentPayments(debt)) {
    const amount = Math.abs(Number(payment.amount) || 0);
    if (amount <= 0) continue;
    const paymentMonths = new Set(
      [payment.period, payment.paidAt?.slice(0, 7)].filter(Boolean) as string[],
    );
    const note = payment.note ? normalizeText(payment.note) : '';

    const match = candidates.find((tx) => {
      if (usedTransactionIds.has(String(tx.id))) return false;
      if (Math.abs(Math.abs(Number(tx.amount) || 0) - amount) > 1) return false;
      const txMonth = (tx.paidDate ?? tx.dueDate ?? '').slice(0, 7);
      const dueMonth = (tx.dueDate ?? '').slice(0, 7);
      if (!paymentMonths.has(txMonth) && !paymentMonths.has(dueMonth)) return false;
      const description = normalizeText(tx.description ?? '');
      return (
        (debtName.length > 0 && description.includes(debtName)) ||
        (note.length > 2 && description.includes(note))
      );
    });

    if (match) {
      usedTransactionIds.add(String(match.id));
      const warningKey = suspectedDuplicateWarningKey(payment, match.id);
      if (!(debt.dismissedDuplicateWarnings ?? []).includes(warningKey)) {
        suspected.push({
          debtId: debt.id,
          debtName: debt.name,
          payment,
          transaction: match,
          period: payment.period,
          warningKey,
        });
      }
    }
  }

  return suspected;
}

export interface DebtPaymentBreakdown {
  principalAmount: number;
  interestAmount: number;
  feeAmount: number;
}

/**
 * Editable starting split for a payment. An extra prepayment is all
 * principal; a regular installment first covers one month of interest
 * on the remaining balance (remaining × annual rate / 12, never more
 * than the payment itself), the rest is principal.
 */
export function estimateDebtPaymentBreakdown(
  debt: Pick<Debt, 'targetAmount' | 'paidAmount' | 'annualInterestRate'>,
  amount: number,
  kind: DebtPaymentKind,
  options?: { remainingBefore?: number },
): DebtPaymentBreakdown {
  const total = Math.max(0, Number(amount) || 0);
  if (kind === 'extra' || total <= 0) {
    return { principalAmount: total, interestAmount: 0, feeAmount: 0 };
  }
  const remaining = Math.max(
    0,
    options?.remainingBefore ?? debtsCalculations.remaining(debt),
  );
  const rate = Math.max(0, Number(debt.annualInterestRate) || 0);
  const interestAmount = Math.min(total, Math.round((remaining * rate) / 100 / 12));
  return {
    principalAmount: total - interestAmount,
    interestAmount,
    feeAmount: 0,
  };
}

export function buildCreateDebtPaymentPayload(params: {
  debt: Debt;
  year: number;
  month: number;
  paidAt: string;
  amount: number;
  kind: DebtPaymentKind;
  breakdown?: DebtPaymentBreakdown;
  note?: string;
}): CreateDebtPaymentPayload {
  const breakdown =
    params.breakdown ??
    estimateDebtPaymentBreakdown(params.debt, params.amount, params.kind);
  return {
    period: yearMonthPrefix(params.year, params.month),
    paidAt: params.paidAt,
    amount: params.amount,
    kind: params.kind,
    principalAmount: breakdown.principalAmount,
    interestAmount: breakdown.interestAmount,
    feeAmount: breakdown.feeAmount,
    ...(params.note?.trim() ? { note: params.note.trim() } : {}),
  };
}

/**
 * Full payload for a PATCH that only moves the payment date (budget /
 * dashboard "paid on" actions): every other field is resent unchanged
 * so the record stays exactly the same payment.
 */
export function buildUpdatePaymentPaidAtPayload(
  debt: Debt,
  payment: DebtInstallmentPayment,
  paidAt: string,
): UpdateDebtPaymentPayload {
  const hasBreakdown =
    payment.principalAmount != null ||
    payment.interestAmount != null ||
    payment.feeAmount != null;
  const breakdown = hasBreakdown
    ? {
        principalAmount: Number(payment.principalAmount) || 0,
        interestAmount: Number(payment.interestAmount) || 0,
        feeAmount: Number(payment.feeAmount) || 0,
      }
    : estimateDebtPaymentBreakdown(debt, payment.amount, paymentKind(payment), {
        // The balance before this payment: current remaining plus the
        // principal this payment already took off it.
        remainingBefore:
          debtsCalculations.remaining(debt) + Math.abs(Number(payment.amount) || 0),
      });
  return {
    period: payment.period,
    paidAt,
    amount: payment.amount,
    kind: paymentKind(payment),
    ...breakdown,
    ...(payment.note?.trim() ? { note: payment.note.trim() } : {}),
  };
}

export interface NextDebtDue {
  debtId: number;
  debtName: string;
  dueDate: string;
  amount: number;
  overdue: boolean;
}

/**
 * The closest unpaid regular installment across active debts. A debt
 * whose current month is already settled is due next month; one whose
 * due day passed unpaid stays due (overdue) this month.
 */
export function findNextDebtDue(debts: Debt[], todayIso: string): NextDebtDue | null {
  const [todayYear, todayMonth, todayDay] = todayIso.slice(0, 10).split('-').map(Number);
  if (!todayYear || !todayMonth || !todayDay) return null;

  const candidates: NextDebtDue[] = [];
  for (const debt of debts) {
    if (debtsCalculations.remaining(debt) <= 0) continue;
    if (!debt.dueDay || !debt.minimumPayment || debt.minimumPayment <= 0) continue;
    const dueDay = Math.min(Math.max(debt.dueDay, 1), 28);

    let year = todayYear;
    let month = todayMonth;
    if (isInstallmentPeriodPaid(debt, year, month)) {
      month += 1;
      if (month > 12) {
        month = 1;
        year += 1;
      }
    }
    const dueDate = `${yearMonthPrefix(year, month)}-${String(dueDay).padStart(2, '0')}`;
    candidates.push({
      debtId: debt.id,
      debtName: debt.name,
      dueDate,
      amount: debt.minimumPayment,
      overdue: dueDate < todayIso.slice(0, 10),
    });
  }

  return (
    candidates.sort(
      (a, b) => a.dueDate.localeCompare(b.dueDate) || a.debtName.localeCompare(b.debtName, 'hu'),
    )[0] ?? null
  );
}

export function resolveLastInstallmentPaidAt(debt: Debt): string | null {
  const dated = resolveInstallmentPayments(debt).filter((p) => p.paidAt);
  if (dated.length === 0) return null;
  return dated.sort((a, b) => (b.paidAt ?? '').localeCompare(a.paidAt ?? ''))[0]?.paidAt ?? null;
}

export function formatInstallmentPeriodLabel(period: string): string {
  const [year, month] = period.split('-');
  if (!year || !month) return period;
  const labels = [
    'január',
    'február',
    'március',
    'április',
    'május',
    'június',
    'július',
    'augusztus',
    'szeptember',
    'október',
    'november',
    'december',
  ];
  const idx = Number(month) - 1;
  return `${year}. ${labels[idx] ?? month}`;
}

export function installmentPaymentSourceLabel(source: DebtInstallmentPayment['source']): string {
  return source === 'debt_pay' ? 'Tartozások' : 'Költségvetés';
}

export function listMissedInstallmentPeriods(
  debt: Debt,
  throughYear: number,
  throughMonth: number,
): string[] {
  if (!debt.budgetSyncEnabled || !debt.budgetStartYear || !debt.budgetStartMonth) {
    return [];
  }

  const start = debt.budgetStartYear * 12 + debt.budgetStartMonth;
  const end = throughYear * 12 + throughMonth;
  const paid = new Set(paidInstallmentPeriods(debt));
  const missed: string[] = [];

  for (let i = start; i <= end; i++) {
    const year = Math.floor((i - 1) / 12);
    const month = ((i - 1) % 12) + 1;
    const ym = yearMonthPrefix(year, month);
    if (!paid.has(ym)) missed.push(ym);
  }

  return missed.sort();
}
