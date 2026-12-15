import type { HouseholdUserRole } from './auth';

/**
 * Household pot ("kassza") sharing.
 *
 * - fully_shared: one common pot, everything is shared; no per-item choice.
 * - separate: separate pots; every expense says who paid and who bears it.
 * - partial: partly common; members put in a fixed monthly
 *   contribution and shared costs are split by the chosen rule.
 */
export type SharingMode = 'fully_shared' | 'separate' | 'partial';

/**
 * How one expense is borne by the members:
 * - equal: fele-fele (split equally)
 * - income: jövedelemarányos (in proportion to member incomes)
 * - fixed: in proportion to the fixed monthly contributions
 * - own: saját (only the payer bears it)
 */
export type SharingRule = 'equal' | 'income' | 'fixed' | 'own';

/** A member as returned by GET /household/sharing. */
export interface SharingMember {
  id: number;
  name: string;
  role: HouseholdUserRole | string;
}

/** GET /household/sharing response body. */
export interface HouseholdSharing {
  mode: SharingMode;
  /** Category name -> rule applied to expenses in that category. */
  category_rules: Record<string, SharingRule>;
  /** userId -> monthly income (Ft), used by the income rule. */
  member_incomes: Record<string, number>;
  /** userId -> fixed monthly contribution (Ft). */
  fixed_contributions: Record<string, number>;
  members: SharingMember[];
}

/** PUT /household/sharing request body (members are read-only). */
export interface HouseholdSharingUpdate {
  mode: SharingMode;
  category_rules: Record<string, SharingRule>;
  member_incomes: Record<string, number>;
  fixed_contributions: Record<string, number>;
}

/** One open debt between two members: from owes to. */
export interface SettlementBalance {
  from_user_id: number;
  from_name: string;
  to_user_id: number;
  to_name: string;
  amount: number;
}

/** One already settled payment. */
export interface SettlementHistoryEntry {
  id: number;
  from_name: string;
  to_name: string;
  amount: number;
  note?: string | null;
  created_at: string;
}

/** GET /settlements response body. */
export interface SettlementsResponse {
  balances: SettlementBalance[];
  history: SettlementHistoryEntry[];
}

/** POST /settlements request body: mark a balance as settled. */
export interface SettlementCreate {
  fromUserId: number;
  toUserId: number;
  amount: number;
}
