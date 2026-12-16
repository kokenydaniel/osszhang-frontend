export type DebtInstallmentPaymentSource = 'budget' | 'debt_pay';

/**
 * One recorded debt payment is the single source of truth: the same
 * record shows up on the debts page and as a budget row. `installment`
 * is the regular monthly payment (at most one per period), `extra` is a
 * deliberate prepayment on top of it.
 */
export type DebtPaymentKind = 'installment' | 'extra';

export interface DebtInstallmentPayment {
  /** Backend payment id; absent only on legacy rows the API has not migrated yet. */
  id?: string;
  kind?: DebtPaymentKind;
  /** False on legacy rows whose kind was inferred, not chosen. */
  kindExplicit?: boolean;
  period: string;
  paidAt: string | null;
  amount: number;
  /** How `amount` splits up; the three parts add up to `amount`. */
  principalAmount?: number | null;
  interestAmount?: number | null;
  feeAmount?: number | null;
  source: DebtInstallmentPaymentSource;
  note?: string;
}

export interface CreateDebtPaymentPayload {
  period: string;
  paidAt: string;
  amount: number;
  kind: DebtPaymentKind;
  principalAmount: number;
  interestAmount: number;
  feeAmount: number;
  note?: string;
}

export type UpdateDebtPaymentPayload = Partial<CreateDebtPaymentPayload>;

export interface Debt {
  id: number;
  walletId?: number | null;
  name: string;
  targetAmount: number;
  paidAmount: number;
  annualInterestRate?: number | null;
  minimumPayment?: number | null;
  dueDay?: number | null;
  status: 'Még fizetendő' | 'Van még' | 'Maradt' | 'Lejárt';
  budgetSyncEnabled?: boolean;
  budgetStartYear?: number | null;
  budgetStartMonth?: number | null;
  paidInstallmentMonths?: string[];
  installmentPayments?: DebtInstallmentPayment[];
  /** Exact suspected-duplicate warnings the user confirmed are correct. */
  dismissedDuplicateWarnings?: string[];
  attachmentCount?: number;
}

export interface CreateDebtPayload {
  name: string;
  targetAmount: number;
  paidAmount: number;
  annualInterestRate?: number | null;
  minimumPayment?: number | null;
  dueDay?: number | null;
  status: 'Még fizetendő' | 'Van még' | 'Maradt' | 'Lejárt';
  walletId?: number | null;
  budgetSyncEnabled?: boolean;
  budgetStartYear?: number | null;
  budgetStartMonth?: number | null;
}

export type UpdateDebtPayload = Partial<CreateDebtPayload>;
