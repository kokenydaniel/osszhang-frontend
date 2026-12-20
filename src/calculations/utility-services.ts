import { metersCalculations } from '@/calculations/meters';
import type { Meter } from '@/types/meters';
import type {
  UtilityAgentTask,
  UtilityBill,
  UtilityDocumentFields,
  UtilityService,
  UtilityServiceType,
} from '@/types/utilities';

export const UTILITY_SERVICE_TYPES: UtilityServiceType[] = [
  'gas',
  'water',
  'electricity',
  'solar',
  'other',
];

export const UTILITY_SERVICE_LABELS: Record<UtilityServiceType, string> = {
  gas: 'Gáz',
  water: 'Víz',
  electricity: 'Villany',
  solar: 'Napelem / ad-vesz',
  other: 'Egyéb rezsi',
};

export const UTILITY_SERVICE_DEFAULT_UNITS: Record<UtilityServiceType, string> = {
  gas: 'm³',
  water: 'm³',
  electricity: 'kWh',
  solar: 'kWh',
  other: '',
};

/**
 * Best-effort type for a legacy bill/meter that has no service link yet.
 * Only the free-text name/icon/unit the user recorded is read — nothing
 * is assumed about a provider, and an unmatched record stays "other"
 * and visibly unlinked instead of being silently filed somewhere.
 */
export function inferServiceType(text: string | null | undefined): UtilityServiceType {
  const value = (text ?? '').toLowerCase();
  if (/napelem|solar|ad-?vesz|betáplál|termel/.test(value)) return 'solar';
  if (/gáz|gaz\b|flame/.test(value)) return 'gas';
  if (/víz|viz\b|csatorna|szennyvíz|droplet/.test(value)) return 'water';
  if (/villany|áram|aram|elektrom|kwh|zap/.test(value)) return 'electricity';
  return 'other';
}

export function isInternetUtilityName(text: string | null | undefined): boolean {
  return /internet|wi-?fi|szélessáv|szelessav/i.test(text ?? '');
}

export function billServiceType(bill: UtilityBill, services: UtilityService[]): UtilityServiceType {
  const linked = services.find((service) => service.id === bill.serviceId);
  return linked?.serviceType ?? inferServiceType(bill.type);
}

export function meterServiceType(meter: Meter, services: UtilityService[]): UtilityServiceType {
  if (meter.serviceType) return meter.serviceType;
  const linked = services.find(
    (service) => service.id === meter.serviceId || service.meterIds.includes(meter.id),
  );
  return linked?.serviceType ?? inferServiceType(`${meter.name} ${meter.icon} ${meter.unit}`);
}

export interface UtilityServiceGroup {
  /** Stable selection key: service, pending meter, or pending bill identity. */
  key: string;
  service: UtilityService | null;
  serviceType: UtilityServiceType;
  /** Stored property/place label; null means assignment is still needed. */
  propertyLabel: string | null;
  /** Contract/service label inside the property. */
  contractLabel: string;
  label: string;
  meters: Meter[];
  bills: UtilityBill[];
  /** True when nothing links the records to a configured service yet. */
  unlinked: boolean;
}

export interface UtilityGroupingOptions {
  locationGroups?: Array<{ name: string; locations: string[] }>;
  members?: Array<{ id: number; name: string }>;
  /** Stored primary place (meters default location). Legacy bills whose
   *  name carries no other property token are shown under it; their
   *  contract link still needs explicit assignment. */
  defaultPropertyLabel?: string | null;
}

const normalizeIdentity = (value: string | null | undefined): string =>
  (value ?? '').trim().toLocaleLowerCase('hu-HU').replace(/\s+/g, ' ');

export function propertyLabelForMeter(
  meter: Meter,
  locationGroups: UtilityGroupingOptions['locationGroups'] = [],
): string | null {
  const location = (meter.location ?? '').trim();
  if (!location) return null;
  const key = normalizeIdentity(location);
  // A location group that bundles several distinct places (e.g. a home
  // and a holiday home under one heading) must not merge them into one
  // property: the meter's own stored location is the property. Only a
  // group naming exactly this single place may rename it.
  const matched = locationGroups.find((group) => {
    const locations = [...new Set(group.locations.map((item) => normalizeIdentity(item)).filter(Boolean))];
    return locations.length === 1 && locations[0] === key;
  });
  return matched?.name.trim() || location;
}

/**
 * Display property for a legacy bill: an exact stored property token in
 * the bill name wins; otherwise the stored primary place applies. This
 * only labels the group — records are never rewritten or merged, and
 * the contract link still waits for explicit assignment.
 */
export function propertyLabelForBill(
  billName: string,
  knownProperties: string[],
  defaultPropertyLabel?: string | null,
): string | null {
  const name = ` ${normalizeIdentity(billName)} `;
  const tokenMatch = knownProperties
    .filter((property) => property.trim().length > 0)
    .sort((a, b) => b.length - a.length)
    .find((property) => name.includes(` ${normalizeIdentity(property)} `)
      || name.trimStart().startsWith(`${normalizeIdentity(property)} `)
      || name.trimEnd().endsWith(` ${normalizeIdentity(property)}`));
  if (tokenMatch) return tokenMatch.trim();
  return defaultPropertyLabel?.trim() || null;
}

function billOwnerIdentity(bill: UtilityBill, members: UtilityGroupingOptions['members'] = []): {
  key: string;
  label: string | null;
} {
  if (bill.privateOwnerParticipant) {
    return {
      key: `group:${bill.privateOwnerParticipant.id}`,
      label: bill.privateOwnerParticipant.name,
    };
  }
  if (bill.privateOwnerUserId != null) {
    return {
      key: `user:${bill.privateOwnerUserId}`,
      label: members.find((member) => member.id === bill.privateOwnerUserId)?.name ?? null,
    };
  }
  if (bill.splitRule === 'partner-private') return { key: 'side:partner-private', label: null };
  if (bill.splitRule === 'household-private') return { key: 'side:household-private', label: null };
  const participants = (bill.splitParticipants ?? [])
    .map((participant) => 'userId' in participant
      ? `user:${participant.userId}:${participant.percent}`
      : `group:${participant.id}:${participant.percent}`)
    .sort()
    .join(',');
  return { key: participants ? `participants:${participants}` : 'shared-default', label: null };
}

/**
 * Group by configured property + contract only. Legacy records are never
 * merged merely because they share an inferred type: each unlinked meter
 * is separate, and unlinked bills group only by their exact recorded
 * name plus bearer/owner identity. That keeps different properties and
 * a separate person's contract out of each other's consumption, cost,
 * chart and forecast until the user explicitly assigns them.
 */
export function groupUtilityServices(
  services: UtilityService[],
  meters: Meter[],
  bills: UtilityBill[],
  options: UtilityGroupingOptions = {},
): UtilityServiceGroup[] {
  const groups: UtilityServiceGroup[] = services.filter((service) => !isInternetUtilityName(service.name)).map((service) => {
    const propertyLabel = service.propertyLabel?.trim() || null;
    return {
      key: `service:${service.id}`,
      service,
      serviceType: service.serviceType,
      propertyLabel,
      contractLabel: service.name,
      label: propertyLabel ? `${propertyLabel} · ${service.name}` : service.name,
      meters: meters.filter(
        (meter) => meter.serviceId === service.id || service.meterIds.includes(meter.id),
      ),
      bills: bills.filter(
        (bill) => bill.serviceId === service.id || service.billIds.includes(bill.id),
      ),
      unlinked: false,
    };
  });

  const claimedMeterIds = new Set(groups.flatMap((group) => group.meters.map((m) => m.id)));
  const claimedBillIds = new Set(groups.flatMap((group) => group.bills.map((b) => b.id)));

  for (const meter of meters.filter((item) => !claimedMeterIds.has(item.id))) {
    const propertyLabel = propertyLabelForMeter(meter, options.locationGroups);
    groups.push({
      key: `pending-meter:${meter.id}`,
      service: null,
      serviceType: meterServiceType(meter, services),
      propertyLabel,
      contractLabel: meter.name,
      label: propertyLabel ? `${propertyLabel} · ${meter.name}` : meter.name,
      meters: [meter],
      bills: [],
      unlinked: true,
    });
  }

  const knownProperties = [...new Set([
    ...groups.map((group) => group.propertyLabel).filter((label): label is string => Boolean(label)),
    ...(options.defaultPropertyLabel?.trim() ? [options.defaultPropertyLabel.trim()] : []),
  ])];
  const pendingBills = new Map<string, UtilityServiceGroup>();
  for (const bill of bills.filter((item) => !claimedBillIds.has(item.id) && !isInternetUtilityName(item.type))) {
    const serviceType = billServiceType(bill, services);
    const owner = billOwnerIdentity(bill, options.members);
    const exactName = bill.type.trim() || UTILITY_SERVICE_LABELS[serviceType];
    const propertyLabel = propertyLabelForBill(exactName, knownProperties, options.defaultPropertyLabel);
    const key = `pending-bill:${serviceType}:${normalizeIdentity(propertyLabel)}:${normalizeIdentity(exactName)}:${owner.key}`;
    const existing = pendingBills.get(key);
    if (existing) {
      existing.bills.push(bill);
      continue;
    }
    const contractLabel = owner.label && !normalizeIdentity(exactName).includes(normalizeIdentity(owner.label))
      ? `${exactName} · ${owner.label} külön`
      : exactName;
    const group: UtilityServiceGroup = {
      key,
      service: null,
      serviceType,
      propertyLabel,
      contractLabel,
      label: propertyLabel ? `${propertyLabel} · ${contractLabel}` : contractLabel,
      meters: [],
      bills: [bill],
      unlinked: true,
    };
    pendingBills.set(key, group);
    groups.push(group);
  }
  return groups;
}

/** Properties/contracts actually present; absent types get no empty tab. */
export function utilityPropertyLabels(groups: UtilityServiceGroup[]): string[] {
  return [...new Set(groups.map((group) => group.propertyLabel ?? 'Hozzárendelésre vár'))];
}

export interface UtilityAssignmentSuggestion {
  groupKey: string;
  label: string;
  meterIds: number[];
  billIds: number[];
  reason: string;
}

/**
 * A suggestion is only a proposal for explicit approval. It requires the
 * same type and an exact stored property/name token match; type alone is
 * never enough.
 */
export function suggestUtilityAssignment(
  group: UtilityServiceGroup,
  groups: UtilityServiceGroup[],
): UtilityAssignmentSuggestion | null {
  if (!group.unlinked) return null;
  const propertyMatches = groups.filter(
    (candidate) => candidate.key !== group.key
      && candidate.serviceType === group.serviceType
      && normalizeIdentity(candidate.propertyLabel)
      && normalizeIdentity(candidate.propertyLabel) === normalizeIdentity(group.propertyLabel),
  );
  // Same property + type: a configured service or a meter is the natural
  // contract anchor. Another pending bill group (e.g. an old name
  // variant) is only suggested when it is the sole candidate, so name
  // variants can join the same contract without renaming records.
  const anchored = propertyMatches.filter(
    (candidate) => candidate.service != null || candidate.meters.length > 0,
  );
  const ranked = anchored.length > 0 ? anchored : propertyMatches;
  const candidates = ranked.length > 0 ? ranked : groups.filter((candidate) => {
    if (candidate.key === group.key || candidate.serviceType !== group.serviceType) return false;
    const property = normalizeIdentity(candidate.propertyLabel);
    const groupProperty = normalizeIdentity(group.propertyLabel);
    if (property && groupProperty && property === groupProperty) return true;
    const contract = normalizeIdentity(candidate.contractLabel);
    const own = normalizeIdentity(group.contractLabel);
    if (contract && own && (contract === own || own.includes(contract) || contract.includes(own))) {
      return candidate.service != null || candidate.meters.length > 0;
    }
    return Boolean(property && own.includes(property));
  });
  if (candidates.length !== 1) return null;
  const candidate = candidates[0];
  return {
    groupKey: candidate.key,
    label: candidate.label,
    meterIds: [...new Set([...candidate.meters.map((m) => m.id), ...group.meters.map((m) => m.id)])],
    billIds: [...new Set([...candidate.bills.map((b) => b.id), ...group.bills.map((b) => b.id)])],
    reason: 'Azonos típus és egyező ingatlan- vagy szerződésnév alapján javasoljuk.',
  };
}

/** Split a reading for the instrument display: integer digits + decimals. */
export function splitReadingDigits(value: number | null | undefined): {
  integer: string;
  decimals: string;
} {
  if (value == null || !Number.isFinite(value)) return { integer: '—', decimals: '' };
  const [integer, decimals = ''] = Math.abs(value).toFixed(1).split('.');
  return { integer: `${value < 0 ? '-' : ''}${integer}`, decimals };
}

export interface AnnualUtilityPoint {
  month: number;
  label: string;
  consumption: number | null;
  cost: number | null;
  /** Consumption covers only part of the calendar month. */
  partial: boolean;
  estimated: boolean;
}

const MONTH_SHORT = ['jan.', 'febr.', 'márc.', 'ápr.', 'máj.', 'jún.', 'júl.', 'aug.', 'szept.', 'okt.', 'nov.', 'dec.'];

/**
 * Twelve calendar months for one service: consumption reuses the
 * calendar-month meter allocation (partial months stay marked, never
 * silently completed), cost sums the bills whose period — or, for
 * legacy bills, due date — falls in the month.
 */
export function buildAnnualUtilitySeries(
  meters: Meter[],
  bills: UtilityBill[],
  year: number,
): AnnualUtilityPoint[] {
  return Array.from({ length: 12 }, (_, index) => {
    const month = index + 1;
    let consumption: number | null = null;
    let partial = false;
    let estimated = false;
    for (const meter of meters) {
      const monthly = metersCalculations.buildMonthlyConsumption(meter, year, month);
      if (monthly.consumption != null) {
        consumption = (consumption ?? 0) + monthly.consumption;
        partial = partial || monthly.isPartial;
        estimated = estimated || monthly.isEstimated;
      }
    }
    // Bill-recorded consumption fills months with no meter coverage.
    if (consumption == null) {
      const recorded = bills
        .filter((bill) => billMonthKey(bill) === `${year}-${month}` && bill.settlementMode !== 'advance' && bill.consumptionQuantity != null)
        .reduce((sum, bill) => sum + (bill.consumptionQuantity ?? 0), 0);
      consumption = recorded > 0 ? recorded : null;
    }
    const monthBills = bills.filter((bill) => billMonthKey(bill) === `${year}-${month}`);
    return {
      month,
      label: MONTH_SHORT[index],
      consumption,
      cost: monthBills.length > 0 ? monthBills.reduce((sum, bill) => sum + bill.total, 0) : null,
      partial,
      estimated,
    };
  });
}

function billMonthKey(bill: UtilityBill): string {
  const date = (bill.periodEnd ?? bill.dueDate ?? '').slice(0, 10);
  const [year, month] = date.split('-').map(Number);
  return year && month ? `${year}-${month}` : '';
}

/** Latest bill for a service group, newest due date first. */
export function latestBill(bills: UtilityBill[]): UtilityBill | null {
  return [...bills].sort((a, b) => b.dueDate.localeCompare(a.dueDate) || b.id - a.id)[0] ?? null;
}

/** Bills newest first for the collapsed history list. */
export function sortBillsNewestFirst(bills: UtilityBill[]): UtilityBill[] {
  return [...bills].sort((a, b) => b.dueDate.localeCompare(a.dueDate) || b.id - a.id);
}

export type DocumentFieldKey = keyof UtilityDocumentFields;

/** A field needs the user's eye when flagged or below the confidence bar. */
export function isUncertainDocumentField(
  key: DocumentFieldKey,
  confidence: Partial<Record<DocumentFieldKey, number>>,
  uncertainFields: string[],
): boolean {
  if (uncertainFields.includes(key)) return true;
  const value = confidence[key];
  return value != null && value < 0.8;
}

/** Next local status after an agent decision, for optimistic rendering. */
export function agentTaskStatusAfter(
  action: 'approve' | 'dismiss' | 'snooze' | 'undo',
): UtilityAgentTask['status'] {
  switch (action) {
    case 'approve':
      return 'approved';
    case 'dismiss':
      return 'dismissed';
    case 'snooze':
      return 'snoozed';
    case 'undo':
      return 'pending';
  }
}

/** Quota bar meaning: green inside, orange near, red only over the limit. */
export function quotaTone(used: number, limit: number): 'ok' | 'near' | 'over' {
  if (limit <= 0) return 'ok';
  const ratio = used / limit;
  if (ratio > 1) return 'over';
  if (ratio >= 0.8) return 'near';
  return 'ok';
}

export type ReadingStatus = 'recorded' | 'due' | 'stale';

/**
 * A reading is only "due" when a stored reminder schedule exists and
 * its day has arrived. Without a schedule the state is neutral —
 * no alarm for a meter nobody agreed to read monthly.
 */
export function readingStatus(input: {
  hasCurrentMonthReading: boolean;
  reminderDay: number;
  todayDay: number;
}): ReadingStatus {
  if (input.hasCurrentMonthReading) return 'recorded';
  if (input.reminderDay > 0 && input.todayDay >= input.reminderDay) return 'due';
  return 'stale';
}

const MONTH_NAMES_HU = [
  'januári', 'februári', 'márciusi', 'áprilisi', 'májusi', 'júniusi',
  'júliusi', 'augusztusi', 'szeptemberi', 'októberi', 'novemberi', 'decemberi',
];

/** "2026. decemberi fogyasztás" instead of "2026. 12. havi fogyasztás". */
export function monthConsumptionLabel(year: number, month: number): string {
  return `${year}. ${MONTH_NAMES_HU[month - 1] ?? `${month}.`} fogyasztás`;
}
