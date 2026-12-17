/**
 * Who paid a utility bill, in generic side terms: the household side
 * (the fully shared pot / admin side) or the split partner. Display
 * names always come from the household members, never from the value.
 * Older stored values are mapped onto these on read — see
 * `normalizeUtilityPayer` in calculations/utilities.
 */
export type UtilityPayer = 'household' | 'partner';

/**
 * How a utility bill is borne: shared at the bill's own ratio
 * (`partnerSharePercent`), or privately by one side.
 */
export type UtilitySplitRule = 'shared' | 'household-private' | 'partner-private';

export interface UtilityBill {
  id: number;
  type: string;
  total: number;
  dueDate: string;
  paidDate: string | null;
  paidBy: UtilityPayer | null;
  /** The household member who actually paid, when recorded. */
  paidByUserId: number | null;
  splitRule: UtilitySplitRule;
  /**
   * The split partner's share of a shared bill, in percent (0-100).
   * Snapshotted per bill; legacy bills without it read as 50.
   */
  partnerSharePercent: number;
}

export type UtilitySettlementDirection = 'partner_pays_household' | 'household_pays_partner';

export interface UtilitySettlement {
  id: number;
  year: number;
  month: number;
  amount: number;
  direction: UtilitySettlementDirection;
  settledAt: string;
  transactionId: number | null;
  partnerName: string;
  summary: string;
}

export interface UtilitiesIndex {
  bills: UtilityBill[];
  settlements: UtilitySettlement[];
}

export type UtilitiesIndexResponse = UtilitiesIndex;

export interface CreateUtilityBillPayload {
  type?: string;
  total?: number;
  dueDate?: string;
  paidDate?: string | null;
  paidBy?: UtilityPayer | null;
  paidByUserId?: number | null;
  splitRule?: UtilitySplitRule;
  partnerSharePercent?: number;
}

export type UpdateUtilityBillPayload = Partial<CreateUtilityBillPayload>;

/** A bill as it may arrive from the API, before values are normalized. */
export type RawUtilityBill = Omit<
  UtilityBill,
  'paidBy' | 'splitRule' | 'paidByUserId' | 'partnerSharePercent'
> & {
  paidBy?: string | null;
  splitRule?: string | null;
  paidByUserId?: number | string | null;
  partnerSharePercent?: number | string | null;
};
