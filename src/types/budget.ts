import type { SharingRule } from './sharing';

export interface LedgerEntry {
  id: number;
  date: string;
  amount: number;
  reason: string;
}

export interface CashTransaction {
  id: number | string;
  walletId?: number | null;
  type: 'income' | 'expense';
  description: string;
  category: string;
  amount: number;
  encryptedPayload?: string;
  dueDate: string;
  paidDate: string | null;
  currency?: string;
  isBudget?: boolean;
  isReserve?: boolean;
  isSavingsGoal?: boolean;
  savingGoalId?: number;
  subItems?: LedgerEntry[];
  /** Who paid the expense (separate / partly shared pot only). */
  payerUserId?: number | null;
  /**
   * How the expense is borne. Null/absent means the category rule applies
   * (see household sharing settings); fully shared households ignore it.
   */
  sharingRule?: SharingRule | null;
  /** userId -> amount (Ft) that member bears of this expense. */
  bearerShares?: Record<string, number>;
}

export interface BudgetListResponse {
  transactions: CashTransaction[];
  goalRows: CashTransaction[];
}

export function isSavingsGoalTransaction(tx: Pick<CashTransaction, 'id' | 'isSavingsGoal'>): boolean {
  return tx.isSavingsGoal === true || (typeof tx.id === 'string' && tx.id.startsWith('goal-'));
}
