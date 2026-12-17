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

/** The utility-split partner as named in the settlements payload. */
export interface UtilitySplitPartner {
  id: number;
  name: string;
}

/**
 * One month whose utility split is not settled yet. `net_amount > 0`
 * means the partner owes the household; `< 0` the household owes the
 * partner. `partner_owes` / `household_owes` are the gross sides.
 */
export interface UtilitySplitOpenMonth {
  year: number;
  month: number;
  net_amount: number;
  partner_owes: number;
  household_owes: number;
}

/**
 * Open utility ("rezsi") split balance riding along with
 * GET /settlements, separate from the kassza balances: it is settled
 * on the utilities page, never as a kassza settlement (that would
 * double-count). `total_net_amount` follows the same sign rule as a
 * month's `net_amount`.
 */
export interface UtilitySplitSettlement {
  enabled: boolean;
  partner: UtilitySplitPartner | null;
  /** The partner's default share of shared bills, in percent (0-100). */
  partner_share_percent: number;
  open_months: UtilitySplitOpenMonth[];
  total_net_amount: number;
}

/** GET /settlements response body. */
export interface SettlementsResponse {
  balances: SettlementBalance[];
  history: SettlementHistoryEntry[];
  utility_split: UtilitySplitSettlement;
}

/** POST /settlements request body: mark a balance as settled. */
export interface SettlementCreate {
  fromUserId: number;
  toUserId: number;
  amount: number;
}
