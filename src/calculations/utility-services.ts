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
 * instead of being silently filed somewhere.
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
  /** Stable selection key: service, meter, or bill identity. */
  key: string;
  service: UtilityService | null;
  serviceType: UtilityServiceType;
  /** Stored property/place label, when one is recorded. */
  propertyLabel: string | null;
  /** Contract/service label inside the property. */
  contractLabel: string;
  label: string;
  meters: Meter[];
  bills: UtilityBill[];
}

export interface UtilityGroupingOptions {
  locationGroups?: Array<{ name: string; locations: string[] }>;
  members?: Array<{ id: number; name: string }>;
  /** Stored primary place (meters default location). Legacy bills whose
   *  name carries no other property token are shown under it. */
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
 * only labels the group — records are never rewritten or merged.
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
 * merged merely because they share an inferred type: each meter without
 * a configured service is separate, and such bills group only by their
 * exact recorded name plus bearer/owner identity. That keeps different
 * properties and a separate person's contract out of each other's
 * consumption, cost, chart and forecast. A group without a configured
 * service is a normal group, not a pending assignment.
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
    };
  });

  const claimedMeterIds = new Set(groups.flatMap((group) => group.meters.map((m) => m.id)));
  const claimedBillIds = new Set(groups.flatMap((group) => group.bills.map((b) => b.id)));

  for (const meter of meters.filter((item) => !claimedMeterIds.has(item.id))) {
    const propertyLabel = propertyLabelForMeter(meter, options.locationGroups);
    groups.push({
      key: `meter:${meter.id}`,
      service: null,
      serviceType: meterServiceType(meter, services),
      propertyLabel,
      contractLabel: meter.name,
      label: propertyLabel ? `${propertyLabel} · ${meter.name}` : meter.name,
      meters: [meter],
      bills: [],
    });
  }

  const knownProperties = [...new Set([
    ...groups.map((group) => group.propertyLabel).filter((label): label is string => Boolean(label)),
    ...(options.defaultPropertyLabel?.trim() ? [options.defaultPropertyLabel.trim()] : []),
  ])];
  const billGroups = new Map<string, UtilityServiceGroup>();
  for (const bill of bills.filter((item) => !claimedBillIds.has(item.id) && !isInternetUtilityName(item.type))) {
    const serviceType = billServiceType(bill, services);
    const owner = billOwnerIdentity(bill, options.members);
    const exactName = bill.type.trim() || UTILITY_SERVICE_LABELS[serviceType];
    const propertyLabel = propertyLabelForBill(exactName, knownProperties, options.defaultPropertyLabel);
    const key = `bills:${serviceType}:${normalizeIdentity(propertyLabel)}:${normalizeIdentity(exactName)}:${owner.key}`;
    const existing = billGroups.get(key);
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
    };
    billGroups.set(key, group);
    groups.push(group);
  }
  return groups;
}

/** Properties/contracts actually present; absent types get no empty tab. */
export function utilityPropertyLabels(groups: UtilityServiceGroup[]): string[] {
  return [...new Set(groups.map((group) => group.propertyLabel ?? 'Hely nélkül'))];
}

/** Accent-insensitive identity for selector search ("gaz" finds "Gáz"). */
const normalizeSearchText = (value: string | null | undefined): string =>
  normalizeIdentity(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const isLegacyBillGroup = (group: UtilityServiceGroup): boolean =>
  group.service == null && group.meters.length === 0;

const sameDetailDisplay = (a: UtilityServiceGroup, b: UtilityServiceGroup): boolean =>
  a.serviceType === b.serviceType
  && normalizeIdentity(a.propertyLabel) === normalizeIdentity(b.propertyLabel)
  && normalizeIdentity(a.contractLabel) === normalizeIdentity(b.contractLabel);

const detailGroupsOverlapOrOneEmpty = (
  a: UtilityServiceGroup,
  b: UtilityServiceGroup,
): boolean => {
  const aEmpty = a.meters.length === 0 && a.bills.length === 0;
  const bEmpty = b.meters.length === 0 && b.bills.length === 0;
  if (aEmpty || bEmpty) return true;
  const aMeterIds = new Set(a.meters.map((meter) => meter.id));
  const aBillIds = new Set(a.bills.map((bill) => bill.id));
  return b.meters.some((meter) => aMeterIds.has(meter.id))
    || b.bills.some((bill) => aBillIds.has(bill.id));
};

function mergeDetailDisplay(
  target: UtilityServiceGroup,
  source: UtilityServiceGroup,
): UtilityServiceGroup {
  const meters = [...target.meters];
  for (const meter of source.meters) {
    if (!meters.some((item) => item.id === meter.id)) meters.push(meter);
  }
  const bills = [...target.bills];
  for (const bill of source.bills) {
    if (!bills.some((item) => item.id === bill.id)) bills.push(bill);
  }
  // The configured contract stays the representative (agent + editor
  // key off it); a bare meter group only lends its meter/bills.
  const representative = target.service ? target : source.service ? source : target;
  return { ...representative, meters, bills };
}

/**
 * Groups for the Részletek selector: only real configured
 * services/contracts and real meters. Legacy bill-name groups (every
 * exact name variant, typo or negative credit as its own "contract")
 * never appear here — those bills stay ordinary rows on the Rezsi
 * tételek tab, labelled from the full grouping.
 *
 * A bill the user explicitly attached to a meter (meterId) belongs to
 * that meter's detail group — or to the configured contract holding
 * the meter — even when it has no service link. Bills are never
 * pulled in by name similarity, so a separate person's contract stays
 * out of another contract's detail, chart and forecast.
 *
 * Identical configured displays (same property + name + type, with
 * overlapping meter/bill ids or one side empty) merge into one entry
 * with the union of display meters/bills; disjoint contracts that
 * merely share a name stay separate.
 */
export function detailUtilityServiceGroups(
  groups: UtilityServiceGroup[],
): UtilityServiceGroup[] {
  const candidates = groups
    .filter((group) => !isLegacyBillGroup(group))
    .map((group) => ({ ...group, meters: [...group.meters], bills: [...group.bills] }));

  // Claim meter-attached bills from the legacy groups for the detail
  // group holding that meter. First holder wins, so a bill is never
  // counted under two contracts.
  const claimedBillIds = new Set(candidates.flatMap((group) => group.bills.map((bill) => bill.id)));
  for (const legacy of groups.filter(isLegacyBillGroup)) {
    for (const bill of legacy.bills) {
      if (bill.meterId == null || claimedBillIds.has(bill.id)) continue;
      const holder = candidates.find((group) =>
        group.meters.some((meter) => meter.id === bill.meterId));
      if (holder) {
        holder.bills.push(bill);
        claimedBillIds.add(bill.id);
      }
    }
  }

  const deduped: UtilityServiceGroup[] = [];
  for (const candidate of candidates) {
    const index = deduped.findIndex(
      (group) => sameDetailDisplay(group, candidate)
        && detailGroupsOverlapOrOneEmpty(group, candidate),
    );
    if (index >= 0) deduped[index] = mergeDetailDisplay(deduped[index], candidate);
    else deduped.push(candidate);
  }
  return deduped;
}

/** Detail groups bucketed by property, first-seen order, for <optgroup>. */
export function detailGroupsByProperty(
  groups: UtilityServiceGroup[],
): Array<{ propertyLabel: string; groups: UtilityServiceGroup[] }> {
  const buckets: Array<{ propertyLabel: string; groups: UtilityServiceGroup[] }> = [];
  for (const group of groups) {
    const propertyLabel = group.propertyLabel?.trim() || 'Hely nélkül';
    const bucket = buckets.find((item) => item.propertyLabel === propertyLabel);
    if (bucket) bucket.groups.push(group);
    else buckets.push({ propertyLabel, groups: [group] });
  }
  return buckets;
}

/** Selector search over property, contract and type, accent-insensitive. */
export function filterDetailGroups(
  groups: UtilityServiceGroup[],
  query: string,
): UtilityServiceGroup[] {
  const needle = normalizeSearchText(query);
  if (!needle) return groups;
  return groups.filter((group) =>
    normalizeSearchText(
      `${group.propertyLabel ?? ''} ${group.contractLabel} ${group.label} ${UTILITY_SERVICE_LABELS[group.serviceType]}`,
    ).includes(needle));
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
