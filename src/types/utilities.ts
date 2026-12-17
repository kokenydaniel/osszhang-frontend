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

/**
 * One participant of a multi-person utility split. A participant is
 * either a single household member, or a named group of members who
 * share one pot and take part as one participant (no settlement
 * inside the group). A member belongs to at most one participant,
 * and a partial-role member can only be a standalone person. A
 * participant list always sums to exactly 100 (integer percents).
 */
export interface UtilitySplitPersonParticipant {
  userId: number;
  percent: number;
}

export interface UtilitySplitGroupParticipant {
  /** Stable, client-generated id (kept across renames/member edits). */
  id: string;
  name: string;
  memberUserIds: number[];
  percent: number;
}

export type UtilitySplitParticipant =
  | UtilitySplitPersonParticipant
  | UtilitySplitGroupParticipant;

/** The same participants as stored in household settings (snake_case). */
export type UtilitySplitParticipantSetting =
  | { user_id: number; percent: number }
  | { id: string; name: string; member_user_ids: number[]; percent: number };

/**
 * Snapshot of the group bearing a private bill alone. Stored on the
 * bill, so later group edits never rewrite old months.
 */
export interface UtilityPrivateOwnerParticipant {
  id: string;
  name: string;
  memberUserIds: number[];
}

/** One money transfer that settles (part of) a utility month. */
export interface UtilitySettlementTransfer {
  /** Null when that side is a group participant (see the name). */
  from_user_id: number | null;
  from_name: string;
  to_user_id: number | null;
  to_name: string;
  amount: number;
}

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
  /**
   * Multi-participant split for this bill, when it overrides the
   * household default. Null/absent = household default applies (or
   * the legacy partner ratio when no default is configured).
   */
  splitParticipants?: UtilitySplitParticipant[] | null;
  /**
   * For a private bill, the member who bears it alone, when recorded.
   * Null/absent on a private bill = the legacy side rule decides.
   * When the member belongs to a group participant, the group bears.
   */
  privateOwnerUserId?: number | null;
  /**
   * For a private bill borne by a group participant: the group
   * snapshot. Mutually exclusive with `privateOwnerUserId`.
   */
  privateOwnerParticipant?: UtilityPrivateOwnerParticipant | null;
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
  /** Who gave whom how much when the month was settled (multi split). */
  transfers?: UtilitySettlementTransfer[];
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
  /**
   * Per-bill participant override. Explicit null on update resets the
   * bill to the household default split.
   */
  splitParticipants?: UtilitySplitParticipant[] | null;
  privateOwnerUserId?: number | null;
  privateOwnerParticipant?: UtilityPrivateOwnerParticipant | null;
}

export type UpdateUtilityBillPayload = Partial<CreateUtilityBillPayload>;

/** A bill as it may arrive from the API, before values are normalized. */
export type RawUtilityBill = Omit<
  UtilityBill,
  | 'paidBy'
  | 'splitRule'
  | 'paidByUserId'
  | 'partnerSharePercent'
  | 'splitParticipants'
  | 'privateOwnerUserId'
  | 'privateOwnerParticipant'
> & {
  paidBy?: string | null;
  splitRule?: string | null;
  paidByUserId?: number | string | null;
  partnerSharePercent?: number | string | null;
  splitParticipants?:
    | Array<{
        userId?: number | string | null;
        user_id?: number | string | null;
        id?: string | null;
        name?: string | null;
        memberUserIds?: Array<number | string> | null;
        member_user_ids?: Array<number | string> | null;
        percent?: number | string | null;
      }>
    | null;
  privateOwnerUserId?: number | string | null;
  privateOwnerParticipant?: {
    id?: string | null;
    name?: string | null;
    memberUserIds?: Array<number | string> | null;
    member_user_ids?: Array<number | string> | null;
  } | null;
};
