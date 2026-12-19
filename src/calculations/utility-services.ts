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
  /** Stable selection key: `service:<id>` or `legacy:<type>`. */
  key: string;
  service: UtilityService | null;
  serviceType: UtilityServiceType;
  label: string;
  meters: Meter[];
  bills: UtilityBill[];
  /** True when nothing links the records to a configured service yet. */
  unlinked: boolean;
}

/**
 * Group configured services plus legacy unlinked records. Every meter
 * and bill appears exactly once: linked records under their service,
 * the rest under an honest per-type legacy group that offers linking.
 */
export function groupUtilityServices(
  services: UtilityService[],
  meters: Meter[],
  bills: UtilityBill[],
): UtilityServiceGroup[] {
  const groups: UtilityServiceGroup[] = services.map((service) => ({
    key: `service:${service.id}`,
    service,
    serviceType: service.serviceType,
    label: service.propertyLabel
      ? `${service.name} · ${service.propertyLabel}`
      : service.name,
    meters: meters.filter(
      (meter) => meter.serviceId === service.id || service.meterIds.includes(meter.id),
    ),
    bills: bills.filter(
      (bill) => bill.serviceId === service.id || service.billIds.includes(bill.id),
    ),
    unlinked: false,
  }));

  const claimedMeterIds = new Set(groups.flatMap((group) => group.meters.map((m) => m.id)));
  const claimedBillIds = new Set(groups.flatMap((group) => group.bills.map((b) => b.id)));

  for (const serviceType of UTILITY_SERVICE_TYPES) {
    const legacyMeters = meters.filter(
      (meter) => !claimedMeterIds.has(meter.id) && meterServiceType(meter, services) === serviceType,
    );
    const legacyBills = bills.filter(
      (bill) => !claimedBillIds.has(bill.id) && billServiceType(bill, services) === serviceType,
    );
    if (legacyMeters.length === 0 && legacyBills.length === 0) continue;
    groups.push({
      key: `legacy:${serviceType}`,
      service: null,
      serviceType,
      label: UTILITY_SERVICE_LABELS[serviceType],
      meters: legacyMeters,
      bills: legacyBills,
      unlinked: true,
    });
  }
  return groups;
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
        .filter((bill) => billMonthKey(bill) === `${year}-${month}` && bill.consumptionQuantity != null)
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
