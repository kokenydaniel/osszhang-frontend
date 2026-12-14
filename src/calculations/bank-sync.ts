import type { BankConnectionStatus } from '@/types/bank';

/**
 * Pure bank-sync balance math. No I/O, no formatting — display code formats
 * the numbers, the API client fetches them.
 *
 * Rule (mirrors the backend `effective_balance`): the bank balance is used
 * only while the connection is `connected`, a bank balance is known, and the
 * manual override is off. In every other case the manually entered balance
 * wins, so a broken/expired bank link can never silently change the budget.
 */

export type BalanceSource = 'bank' | 'manual';

export interface EffectiveBalanceInput {
  status: BankConnectionStatus | null;
  bankBalance: number | null;
  manualBalance: number;
  manualOverride: boolean;
}

export interface EffectiveBalance {
  amount: number;
  source: BalanceSource;
}

/** True when the bank balance is the one feeding the budget right now. */
export function isBankBalanceInUse(input: EffectiveBalanceInput): boolean {
  return (
    input.status === 'connected' &&
    !input.manualOverride &&
    input.bankBalance !== null &&
    Number.isFinite(input.bankBalance)
  );
}

export function resolveEffectiveBalance(input: EffectiveBalanceInput): EffectiveBalance {
  if (isBankBalanceInUse(input)) {
    return { amount: input.bankBalance as number, source: 'bank' };
  }
  return { amount: input.manualBalance, source: 'manual' };
}

/**
 * Signed reconciliation difference: bank - manual.
 * Positive means the bank shows more than the manual entry (e.g. an income
 * not recorded yet); negative means the manual entry is higher.
 * Null when the bank balance is unknown — there is nothing to reconcile.
 */
export function bankBalanceDifference(
  bankBalance: number | null,
  manualBalance: number,
): number | null {
  if (bankBalance === null || !Number.isFinite(bankBalance)) return null;
  if (!Number.isFinite(manualBalance)) return null;
  return bankBalance - manualBalance;
}
