/**
 * Who paid a utility bill, in generic side terms: the household side
 * (the fully shared pot / admin side) or the split partner. Display
 * names always come from the household members, never from the value.
 * Older stored values are mapped onto these on read — see
 * `normalizeUtilityPayer` in calculations/utilities.
 */
export type UtilityPayer = 'household' | 'partner';

/**
 * How a utility bill is borne: split 50/50, or privately by one side.
 * Older stored values are mapped onto these on read — see
 * `normalizeUtilitySplitRule` in calculations/utilities.
 */
export type UtilitySplitRule = 'shared' | 'household-private' | 'partner-private';

export interface UtilityBill {
  id: number;
  type: string;
  total: number;
  dueDate: string;
  paidDate: string | null;
  paidBy: UtilityPayer | null;
  splitRule: UtilitySplitRule;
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
  splitRule?: UtilitySplitRule;
}

export type UpdateUtilityBillPayload = Partial<CreateUtilityBillPayload>;

/** A bill as it may arrive from the API, before legacy values are normalized. */
export type RawUtilityBill = Omit<UtilityBill, 'paidBy' | 'splitRule'> & {
  paidBy?: string | null;
  splitRule?: string | null;
};
