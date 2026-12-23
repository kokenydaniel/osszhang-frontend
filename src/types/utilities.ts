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
  /** Participant identity when recorded; legacy rows may lack it. */
  from_participant_id?: string | null;
  to_user_id: number | null;
  to_name: string;
  to_participant_id?: string | null;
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
  /** Linked utility service (gas/water/electricity/solar/other), if any. */
  serviceId?: number | null;
  /** Linked meter this bill was settled against, if any. */
  meterId?: number | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  consumptionQuantity?: number | null;
  /** Advance/partial-bill quantity; not a meter reading. */
  advanceQuantity?: number | null;
  consumptionUnit?: string | null;
  importQuantity?: number | null;
  exportQuantity?: number | null;
  productionQuantity?: number | null;
  selfConsumptionQuantity?: number | null;
  tariffName?: string | null;
  settlementMode?: string | null;
  advanceAmount?: number | null;
  baseFee?: number | null;
  discountedLimit?: number | null;
  discountedQuantity?: number | null;
  discountedUnitPrice?: number | null;
  overLimitQuantity?: number | null;
  overLimitUnitPrice?: number | null;
  documentExtractionId?: number | null;
  /** Every linked document extraction, including older hidden links. */
  documentExtractionIds?: number[];
  /** Distinct attached documents; same file linked twice counts once. */
  documentCount?: number;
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
  serviceId?: number | null;
  meterId?: number | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  consumptionQuantity?: number | null;
  /** Advance/partial-bill quantity; not a meter reading. */
  advanceQuantity?: number | null;
  consumptionUnit?: string | null;
  importQuantity?: number | null;
  exportQuantity?: number | null;
  productionQuantity?: number | null;
  selfConsumptionQuantity?: number | null;
  tariffName?: string | null;
  settlementMode?: string | null;
  advanceAmount?: number | null;
  baseFee?: number | null;
  discountedLimit?: number | null;
  discountedQuantity?: number | null;
  discountedUnitPrice?: number | null;
  overLimitQuantity?: number | null;
  overLimitUnitPrice?: number | null;
  documentExtractionId?: number | null;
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

/**
 * Result of merging a likely duplicate into the kept bill: the kept
 * bill (payment/payer/distribution/document/meter preserved, gaps
 * filled from the duplicate), the merge record for undo, and the
 * deleted duplicate's id.
 */
export interface UtilityDuplicateMergeResult {
  bill: UtilityBill;
  mergeId: number | string;
  duplicateId: number;
}

export type UtilityServiceType = 'gas' | 'water' | 'electricity' | 'solar' | 'other';

export interface UtilityService {
  id: number;
  name: string;
  serviceType: UtilityServiceType;
  propertyLabel?: string | null;
  providerName?: string | null;
  contractType?: string | null;
  settlementMode?: string | null;
  tariffName?: string | null;
  unit?: string | null;
  currency?: string | null;
  advanceAmount?: number | null;
  baseFee?: number | null;
  discountedLimit?: number | null;
  discountedUnitPrice?: number | null;
  overLimitUnitPrice?: number | null;
  weatherLocationLabel?: string | null;
  weatherLatitude?: number | null;
  weatherLongitude?: number | null;
  occupants?: number | null;
  meterIds: number[];
  billIds: number[];
  createdAt?: string | null;
  updatedAt?: string | null;
}

export type UtilityServicePayload = Partial<Omit<UtilityService, 'id' | 'createdAt' | 'updatedAt'>> & {
  name: string;
  serviceType: UtilityServiceType;
};

export interface UtilityDocumentUsage {
  used: number;
  limit: number;
  remaining: number;
  model?: string | null;
  configured: boolean;
}

export interface UtilityDocumentFields {
  serviceType?: UtilityServiceType | null;
  providerName?: string | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  total?: number | null;
  dueDate?: string | null;
  consumptionQuantity?: number | null;
  /** Advance/partial-bill quantity; not a meter reading. */
  advanceQuantity?: number | null;
  consumptionUnit?: string | null;
  meterReading?: number | null;
  importQuantity?: number | null;
  exportQuantity?: number | null;
  productionQuantity?: number | null;
  tariffName?: string | null;
  settlementMode?: string | null;
  advanceAmount?: number | null;
  baseFee?: number | null;
  discountedLimit?: number | null;
  discountedQuantity?: number | null;
  discountedUnitPrice?: number | null;
  overLimitQuantity?: number | null;
  overLimitUnitPrice?: number | null;
}

export interface UtilityDocumentExtraction {
  extractionId: number;
  fields: UtilityDocumentFields;
  confidence: Partial<Record<keyof UtilityDocumentFields, number>>;
  uncertainFields: string[];
  usage: UtilityDocumentUsage;
  cached?: boolean;
  alreadyLinked?: boolean;
  linkedUtilityId?: number | null;
}

export interface UtilityDocumentLinkResult {
  extractionId: number;
  utilityId: number;
  alreadyLinked?: boolean;
  undoAvailable?: boolean;
  bill?: UtilityBill;
}

export interface UtilityAgentForecast {
  status: string;
  expectedAmount?: number | null;
  lowAmount?: number | null;
  highAmount?: number | null;
  expectedConsumption?: number | null;
  unit?: string | null;
  formula?: string | null;
  confidence?: number | null;
  inputs?: Record<string, unknown> | unknown[] | null;
}

export interface UtilityAgentWeather {
  status: string;
  source?: string | null;
  checkedAt?: string | null;
  locationLabel?: string | null;
  heatingDegreeDays?: number | null;
  previousHeatingDegreeDays?: number | null;
  weatherAdjustedChangePercent?: number | null;
  note?: string | null;
}

export interface UtilityAgentQuota {
  limit?: number | null;
  used?: number | null;
  remaining?: number | null;
  unit?: string | null;
  exhaustionDate?: string | null;
  status?: string | null;
}

export interface UtilityAgentAnomaly {
  id?: string | number;
  title?: string;
  summary?: string;
  severity?: string;
  [key: string]: unknown;
}

export interface UtilityAgentServiceOverview {
  serviceId: number | null;
  serviceType?: UtilityServiceType | null;
  linkedBillCount: number;
  forecast: UtilityAgentForecast | null;
  weather: UtilityAgentWeather | null;
  quota: UtilityAgentQuota | null;
  anomalies: UtilityAgentAnomaly[];
}

export interface UtilityTariffReference {
  id: number | string;
  country?: string | null;
  serviceType?: UtilityServiceType | null;
  providerName?: string | null;
  contractType?: string | null;
  tariffName?: string | null;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  status?: string | null;
  sourceName?: string | null;
  sourceUrl?: string | null;
  lastCheckedAt?: string | null;
  values?: Record<string, unknown> | null;
}

export type UtilityAgentTaskStatus = 'pending' | 'approved' | 'dismissed' | 'snoozed' | string;

export interface UtilityAgentTask {
  id: number | string;
  type: string;
  serviceId?: number | null;
  title: string;
  summary?: string | null;
  financialImpact?: number | null;
  confidence?: number | null;
  source?: string | null;
  sourceDate?: string | null;
  status: UtilityAgentTaskStatus;
  preparedAction?: {
    kind?: string | null;
    label?: string | null;
    payload?: Record<string, unknown> | null;
  } | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface UtilityAgentOverview {
  generatedAt?: string | null;
  services: UtilityAgentServiceOverview[];
  tariffs: UtilityTariffReference[];
  tasks: UtilityAgentTask[];
  usage: UtilityDocumentUsage;
}


export interface MonthlyWeatherSummary {
  meanTemperature: number | null;
  maxTemperature: number | null;
  heatDays: number | null;
  heatingDegreeDays: number | null;
  days: number;
  daysInMonth: number;
  isPartial: boolean;
}

export interface MonthlyWeather {
  status: 'ok' | 'stale' | 'missing_location' | 'unavailable' | string;
  source: string | null;
  checkedAt: string | null;
  locationLabel: string | null;
  year: number;
  propertyLabel: string | null;
  locationConfigured: boolean;
  locationAmbiguous: boolean;
  note: string;
  months: Array<{
    month: number;
    current: MonthlyWeatherSummary | null;
    previous: MonthlyWeatherSummary | null;
  }>;
}

export interface WeatherLocationResult {
  label: string;
  latitude: number;
  longitude: number;
}
