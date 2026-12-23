import type { Meter, MeterReading } from '@/types';
import type { CreateMeterPayload, CreateReadingPayload, MeterServiceType } from '@/types/meters';
import { compareDates, toDayjs } from '@/utils/dates';
import { Droplets, Flame, Gauge, Zap, type LucideIcon } from 'lucide-react';

export type MeterChartPoint = {
  monthName: string;
  idei: number | null;
  tavalyi: number | null;
  ideiPartial: boolean;
  tavalyiPartial: boolean;
  ideiCoveredDays: number;
  tavalyiCoveredDays: number;
  daysInMonth: number;
  ideiEstimated: boolean;
  tavalyiEstimated: boolean;
  ideiProvisional: boolean;
  tavalyiProvisional: boolean;
};

export type MonthlyConsumptionStatus = 'complete' | 'partial' | 'estimated' | 'no-data' | 'invalid';
export type MonthlyAllocationMethod =
  | 'actual-linear'
  | 'estimated-shape'
  | 'estimated-provisional'
  | 'mixed'
  | 'none';

export interface MonthlyConsumption {
  year: number;
  month: number;
  /** Calendar-month consumption allocated by days; null when no valid interval covers the month. */
  consumption: number | null;
  coveredDays: number;
  invalidDays: number;
  daysInMonth: number;
  coverage: number;
  isComplete: boolean;
  isPartial: boolean;
  hasInvalidInterval: boolean;
  /** True when an AI-estimated pattern shaped or provisionally supplied the value. */
  isEstimated: boolean;
  /** True only for the trailing period after the latest actual reading. */
  isProvisional: boolean;
  allocationMethod: MonthlyAllocationMethod;
  status: MonthlyConsumptionStatus;
}

export interface ReadingInterval {
  kind: 'interval' | 'first' | 'estimated' | 'reset' | 'invalid';
  previous: MeterReading | null;
  days: number | null;
  consumption: number | null;
  dailyAverage: number | null;
}

export type GapMonth = {
  year: number;
  month: number;
  prev: MeterReading;
  next: MeterReading;
};

export interface MeterFormFields {
  name: string;
  unit: string;
  location: string;
}

export interface ReadingFormFields {
  meterId: number;
  date: string;
  value: string;
  isReset: boolean;
  isOfficial: boolean;
}

export type MeterMeta = {
  Icon: LucideIcon;
  iconBg: string;
  surface: string;
  bar: string;
  accent: string;
};

const MONTH_NAMES = ['Jan', 'Feb', 'Már', 'Ápr', 'Máj', 'Jún', 'Júl', 'Aug', 'Szep', 'Okt', 'Nov', 'Dec'];
const MONTH_NAMES_FULL = [
  'január', 'február', 'március', 'április', 'május', 'június',
  'július', 'augusztus', 'szeptember', 'október', 'november', 'december',
];


type ShapePoint = { time: number; value: number };

function dedupeShapePoints(points: ShapePoint[]): ShapePoint[] | null {
  const sorted = [...points].sort((a, b) => a.time - b.time);
  const result: ShapePoint[] = [];
  for (const point of sorted) {
    if (!Number.isFinite(point.value)) return null;
    const last = result.at(-1);
    if (last && last.time === point.time) {
      if (last.value !== point.value) return null;
      continue;
    }
    if (last && point.value < last.value) return null;
    result.push(point);
  }
  return result;
}

function shapeValueAt(points: ShapePoint[], time: number): number {
  if (time <= points[0].time) return points[0].value;
  for (let i = 1; i < points.length; i++) {
    if (time <= points[i].time) {
      const prev = points[i - 1];
      const next = points[i];
      const span = next.time - prev.time;
      return span <= 0 ? next.value : prev.value + ((next.value - prev.value) * (time - prev.time)) / span;
    }
  }
  const prev = points[points.length - 2];
  const last = points[points.length - 1];
  const span = last.time - prev.time;
  const slope = span > 0 ? (last.value - prev.value) / span : 0;
  return last.value + slope * (time - last.time);
}

export const metersCalculations = {
  isAnchorReading(r: MeterReading): boolean {
    return !r.is_estimated;
  },

  sortReadingsByDate(readings: MeterReading[]): MeterReading[] {
    return [...readings].sort((a, b) => compareDates(a.date, b.date) || a.id - b.id);
  },

  /**
   * Allocate consumption to calendar months.
   *
   * Actual (own/official) readings are the only anchors and determine the
   * exact total between two anchors. A reading date is a point in time and
   * an interval is [previousDate, nextDate).
   *
   * AI-estimated readings inside an actual-to-actual gap are used only as a
   * relative seasonal shape: their cumulative pattern is normalized so the
   * allocated months still sum to the actual interval difference. They never
   * change an endpoint or the total. A missing, zero, non-monotonic or
   * otherwise inconsistent pattern falls back to day-proportional linear
   * allocation.
   *
   * Estimated readings after the latest actual reading may provide a
   * provisional trailing value. It is marked estimated/provisional and is
   * naturally superseded when a later actual reading turns that period into
   * an actual-to-actual interval.
   *
   * A reset reading starts a new segment, so no consumption is allocated
   * across it. Negative or same-day non-zero actual changes are invalid and
   * contribute no invented consumption. Months with no valid coverage return
   * consumption=null rather than 0; a covered zero interval returns 0.
   */
  buildMonthlyConsumption(meter: Meter, year: number, month: number): MonthlyConsumption {
    const monthStart = toDayjs(`${year}-${String(month).padStart(2, '0')}-01`).startOf('day');
    const monthEnd = monthStart.add(1, 'month');
    const daysInMonth = monthEnd.diff(monthStart, 'day');
    const sorted = metersCalculations.sortReadingsByDate(meter.readings);
    const anchors = sorted.filter(metersCalculations.isAnchorReading);
    const estimates = sorted.filter((r) => r.is_estimated);

    let allocated = 0;
    let coveredDays = 0;
    let invalidDays = 0;
    let hasValidInterval = false;
    let hasInvalidInterval = false;
    let usedLinear = false;
    let usedEstimatedShape = false;
    let usedProvisional = false;

    const overlap = (start: ReturnType<typeof toDayjs>, end: ReturnType<typeof toDayjs>) => {
      const overlapStart = start.isAfter(monthStart) ? start : monthStart;
      const overlapEnd = end.isBefore(monthEnd) ? end : monthEnd;
      return {
        start: overlapStart,
        end: overlapEnd,
        days: Math.max(0, overlapEnd.diff(overlapStart, 'day')),
      };
    };

    for (let i = 1; i < anchors.length; i++) {
      const previous = anchors[i - 1];
      const current = anchors[i];
      if (current.is_reset) continue;

      const start = toDayjs(previous.date).startOf('day');
      const end = toDayjs(current.date).startOf('day');
      const intervalDays = end.diff(start, 'day');
      const diff = current.value - previous.value;
      const monthOverlap = overlap(start, end);

      if (intervalDays <= 0 || diff < 0) {
        if (diff !== 0) {
          const touchesMonth =
            monthOverlap.days > 0 ||
            (intervalDays === 0 && !start.isBefore(monthStart) && start.isBefore(monthEnd));
          if (touchesMonth) {
            hasInvalidInterval = true;
            invalidDays += monthOverlap.days;
          }
        }
        continue;
      }
      if (monthOverlap.days <= 0) continue;

      hasValidInterval = true;
      coveredDays += monthOverlap.days;

      if (diff === 0) {
        usedLinear = true;
        continue;
      }

      const gapEstimates = estimates.filter((r) => {
        const date = toDayjs(r.date).startOf('day');
        return date.isAfter(start) && date.isBefore(end);
      });
      let shapeAllocated: number | null = null;
      if (gapEstimates.length >= 2) {
        const points = dedupeShapePoints([
          { time: start.valueOf(), value: previous.value },
          ...gapEstimates.map((r) => ({
            time: toDayjs(r.date).startOf('day').valueOf(),
            value: r.value,
          })),
        ]);
        if (points && points.length >= 3) {
          const shapeTotal = shapeValueAt(points, end.valueOf()) - previous.value;
          const shapeMonth =
            shapeValueAt(points, monthOverlap.end.valueOf()) -
            shapeValueAt(points, monthOverlap.start.valueOf());
          if (shapeTotal > 0 && shapeMonth >= 0) {
            shapeAllocated = diff * (shapeMonth / shapeTotal);
          }
        }
      }

      if (shapeAllocated !== null && Number.isFinite(shapeAllocated) && shapeAllocated >= 0) {
        allocated += shapeAllocated;
        usedEstimatedShape = true;
      } else {
        allocated += diff * (monthOverlap.days / intervalDays);
        usedLinear = true;
      }
    }

    // Provisional trailing estimates after the latest actual anchor. These
    // are not normalized to a future actual total because none exists yet.
    const latestAnchor = anchors.at(-1);
    if (latestAnchor) {
      const start = toDayjs(latestAnchor.date).startOf('day');
      const trailing = estimates.filter((r) => toDayjs(r.date).startOf('day').isAfter(start));
      if (trailing.length > 0) {
        const points = dedupeShapePoints([
          { time: start.valueOf(), value: latestAnchor.value },
          ...trailing.map((r) => ({
            time: toDayjs(r.date).startOf('day').valueOf(),
            value: r.value,
          })),
        ]);
        const lastEstimateDate = toDayjs(trailing[trailing.length - 1].date).startOf('day');
        const monthOverlap = overlap(start, lastEstimateDate);
        if (monthOverlap.days > 0) {
          if (points && points.length >= 2) {
            const provisional =
              shapeValueAt(points, monthOverlap.end.valueOf()) -
              shapeValueAt(points, monthOverlap.start.valueOf());
            if (provisional >= 0 && Number.isFinite(provisional)) {
              allocated += provisional;
              coveredDays += monthOverlap.days;
              hasValidInterval = true;
              usedProvisional = true;
            } else {
              hasInvalidInterval = true;
              invalidDays += monthOverlap.days;
            }
          } else {
            hasInvalidInterval = true;
            invalidDays += monthOverlap.days;
          }
        }
      }
    }

    coveredDays = Math.min(daysInMonth, coveredDays);
    invalidDays = Math.min(daysInMonth, invalidDays);
    const isEstimated = usedEstimatedShape || usedProvisional;
    const isComplete = coveredDays === daysInMonth && !hasInvalidInterval && !usedProvisional;
    const isPartial = hasValidInterval && !isComplete;
    const status: MonthlyConsumptionStatus = isComplete
      ? 'complete'
      : usedProvisional && hasValidInterval
        ? 'estimated'
        : hasValidInterval
          ? 'partial'
          : hasInvalidInterval
            ? 'invalid'
            : 'no-data';
    const methodCount = [usedLinear, usedEstimatedShape, usedProvisional].filter(Boolean).length;
    const allocationMethod: MonthlyAllocationMethod =
      methodCount > 1
        ? 'mixed'
        : usedProvisional
          ? 'estimated-provisional'
          : usedEstimatedShape
            ? 'estimated-shape'
            : usedLinear
              ? 'actual-linear'
              : 'none';

    return {
      year,
      month,
      consumption: hasValidInterval ? Math.round(allocated * 10) / 10 : null,
      coveredDays,
      invalidDays,
      daysInMonth,
      coverage: daysInMonth > 0 ? coveredDays / daysInMonth : 0,
      isComplete,
      isPartial,
      hasInvalidInterval,
      isEstimated,
      isProvisional: usedProvisional,
      allocationMethod,
      status,
    };
  },

  buildMonthlyConsumptionSeries(meter: Meter, year: number): MonthlyConsumption[] {
    return Array.from({ length: 12 }, (_, index) =>
      metersCalculations.buildMonthlyConsumption(meter, year, index + 1),
    );
  },

  /** Interval ending at a reading, measured from the previous actual reading. */
  buildReadingInterval(meter: Meter, reading: MeterReading): ReadingInterval {
    if (reading.is_estimated) {
      return { kind: 'estimated', previous: null, days: null, consumption: null, dailyAverage: null };
    }
    if (reading.is_reset) {
      return { kind: 'reset', previous: null, days: null, consumption: null, dailyAverage: null };
    }

    const anchors = metersCalculations
      .sortReadingsByDate(meter.readings)
      .filter(metersCalculations.isAnchorReading);
    const index = anchors.findIndex((r) => r.id === reading.id);
    if (index <= 0) {
      return { kind: 'first', previous: null, days: null, consumption: null, dailyAverage: null };
    }

    const previous = anchors[index - 1];
    const days = toDayjs(reading.date).startOf('day').diff(toDayjs(previous.date).startOf('day'), 'day');
    const consumption = reading.value - previous.value;
    if (days <= 0 || consumption < 0) {
      return {
        kind: consumption === 0 && days === 0 ? 'interval' : 'invalid',
        previous,
        days,
        consumption: consumption === 0 && days === 0 ? 0 : null,
        dailyAverage: null,
      };
    }
    return {
      kind: 'interval',
      previous,
      days,
      consumption: Math.round(consumption * 10) / 10,
      dailyAverage: Math.round((consumption / days) * 100) / 100,
    };
  },

  monthKey(year: number, month: number): string {
    return `${year}-${String(month).padStart(2, '0')}`;
  },

  targetDateForMonth(year: number, month: number): string {
    return `${year}-${String(month).padStart(2, '0')}-15`;
  },

  bracketAnchorReadings(
    sorted: MeterReading[],
    targetDate: string,
  ): { previous: MeterReading | null; next: MeterReading | null } {
    const target = toDayjs(targetDate);
    const anchors = sorted.filter(metersCalculations.isAnchorReading);
    const previous = anchors.filter((r) => toDayjs(r.date).isBefore(target, 'day')).at(-1) ?? null;
    const next = anchors.find((r) => toDayjs(r.date).isAfter(target, 'day')) ?? null;
    return { previous, next };
  },

  interpolateMeterValue(
    prev: { date: string; value: number },
    next: { date: string; value: number },
    targetDate: string,
  ): number {
    const prevMs = toDayjs(prev.date).valueOf();
    const nextMs = toDayjs(next.date).valueOf();
    const targetMs = toDayjs(targetDate).valueOf();
    if (nextMs <= prevMs) return Math.round(prev.value);
    const t = Math.min(1, Math.max(0, (targetMs - prevMs) / (nextMs - prevMs)));
    return Math.round(prev.value + (next.value - prev.value) * t);
  },

  canInterpolateBetween(
    prev: { date: string; value: number },
    next: { date: string; value: number },
  ): boolean {
    return toDayjs(next.date).isAfter(toDayjs(prev.date), 'day') && next.value >= prev.value;
  },

  seasonalConsumptionEstimate(
    historical: Array<{ month: number; consumption: number }>,
    targetMonth: number,
    prevYearSameMonth: number | null,
  ): number {
    const sameMonth = historical.filter((r) => r.month === targetMonth).map((r) => r.consumption);
    if (sameMonth.length > 0) {
      return Math.round(sameMonth.reduce((s, c) => s + c, 0) / sameMonth.length);
    }
    const lastSix = historical.slice(-6).map((r) => r.consumption);
    if (lastSix.length > 0) {
      const weights = lastSix.map((_, i) => i + 1);
      const weightedSum = lastSix.reduce((s, c, i) => s + c * weights[i], 0);
      const totalWeight = weights.reduce((s, w) => s + w, 0);
      return Math.round(weightedSum / totalWeight);
    }
    if (prevYearSameMonth !== null) return Math.round(prevYearSameMonth);
    return 1;
  },

  /**
   * Parse the AI's consumption answer in Hungarian number format:
   * "1 200,5" is 1200.5 (not 12005), "1.200" is 1200, "kb. 250 kWh" is 250.
   * Anything ambiguous is rejected (null -> seasonal fallback): a range
   * ("200–250"), several separate numbers ("2025-ben 250"), a negative
   * value, or no number at all. The old digit-stripping turned
   * "200–250" into 200250.
   */
  parseAiConsumption(answer: string): number | null {
    if (!answer) return null;
    const text = answer.replace(/\u00a0/g, ' ').trim();
    if (/[-–—]\s*\d/.test(text.replace(/^[-–—]/, '')) && /\d\s*[-–—]\s*\d/.test(text)) {
      return null;
    }
    // One number token: thousand groups separated by space/dot, optional
    // decimal part after a comma (or a dot that is not a thousand group).
    const tokenPattern =
      /-?\d{1,3}(?:[ .]\d{3})+(?:,\d+)?|-?\d+(?:,\d+)?|-?\d+\.\d{1,2}(?!\d)/g;
    const tokens = text.match(tokenPattern) ?? [];
    if (tokens.length !== 1) return null;
    const token = tokens[0];
    let normalized: string;
    if (token.includes(',')) {
      normalized = token.replace(/[ .]/g, '').replace(',', '.');
    } else if (/^-?\d{1,3}(?:\.\d{3})+$/.test(token)) {
      normalized = token.replace(/\./g, '');
    } else {
      normalized = token.replace(/ /g, '');
    }
    const value = Number(normalized);
    if (!Number.isFinite(value) || value <= 0) return null;
    return Math.round(value);
  },

  /**
   * Plausibility guard for an AI estimate against the meter's own history:
   * at most ~3x the largest known monthly consumption (winter gas spikes
   * included), and never an absurd absolute value when there is no
   * history. Implausible estimates fall back to the seasonal estimate.
   */
  isPlausibleAiConsumption(
    value: number,
    historical: Array<{ consumption: number }>,
    prevYearSameMonth: number | null,
  ): boolean {
    if (!Number.isFinite(value) || value <= 0) return false;
    const known = historical
      .map((r) => r.consumption)
      .filter((c) => Number.isFinite(c) && c > 0);
    if (prevYearSameMonth !== null && prevYearSameMonth > 0) known.push(prevYearSameMonth);
    if (known.length === 0) return value <= 20000;
    const maxKnown = Math.max(...known);
    return value <= Math.max(maxKnown * 3, maxKnown + 100);
  },

  listMissingMonthsInGap(
    prev: { year: number; month: number },
    next: { year: number; month: number },
    existingKeys: Set<string>,
  ): Array<{ year: number; month: number }> {
    const missing: Array<{ year: number; month: number }> = [];
    let y = prev.year;
    let m = prev.month + 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    while (y < next.year || (y === next.year && m < next.month)) {
      const key = metersCalculations.monthKey(y, m);
      if (!existingKeys.has(key)) missing.push({ year: y, month: m });
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
    }
    return missing;
  },

  listAllGapMonthsBetweenAnchors(sorted: MeterReading[]): GapMonth[] {
    const anchors = sorted.filter(metersCalculations.isAnchorReading);
    const existingKeys = new Set(sorted.map((r) => metersCalculations.monthKey(r.year, r.month)));
    const result: GapMonth[] = [];

    for (let i = 0; i < anchors.length - 1; i++) {
      const left = anchors[i];
      const right = anchors[i + 1];
      const missing = metersCalculations.listMissingMonthsInGap(left, right, existingKeys);
      for (const slot of missing) {
        result.push({ ...slot, prev: left, next: right });
        existingKeys.add(metersCalculations.monthKey(slot.year, slot.month));
      }
    }
    return result;
  },

  hasReadingForMonth(readings: MeterReading[], year: number, month: number): boolean {
    return readings.some((r) => r.year === year && r.month === month);
  },

  getImmediatePrevReading(sorted: MeterReading[], targetDate: string): MeterReading | null {
    return sorted.filter((r) => toDayjs(r.date).isBefore(toDayjs(targetDate), 'day')).at(-1) ?? null;
  },

  buildInterpolationReading(
    prev: MeterReading,
    next: MeterReading,
    year: number,
    month: number,
  ): CreateReadingPayload {
    const targetDateStr = metersCalculations.targetDateForMonth(year, month);
    return {
      date: targetDateStr,
      month,
      year,
      value: metersCalculations.interpolateMeterValue(prev, next, targetDateStr),
      is_reset: false,
      is_estimated: true,
    };
  },

  buildConsumptionEstimatePrompt(
    meter: Pick<Meter, 'name' | 'unit'>,
    year: number,
    month: number,
    prevYearSameMonth: number | null,
    historicalReadings: Array<{ month: number; consumption: number }>,
  ): string {
    const monthSeries = historicalReadings.map((r) => `${r.month}. hónap: ${r.consumption}`).join(', ');
    return `Becsüld meg egy közműóra (${meter.name}) havi fogyasztását (kWh vagy ${meter.unit}, különbség az előző és jelen állás között).
Célhónap: ${year}-${String(month).padStart(2, '0')}
Múlt év azonos hónapja: ${prevYearSameMonth !== null ? prevYearSameMonth : 'nincs'}
Korábbi naptári havi fogyasztások (valódi leolvasásokból időarányosan felosztva): ${monthSeries || 'nincs'}

Válasz: egyetlen egész szám, semmi más.`;
  },

  computeEstimatedReadingValue(immediatePrev: MeterReading, estimatedConsumption: number): number {
    return immediatePrev.value + Math.max(1, estimatedConsumption);
  },

  getPreviousYearConsumption(meter: Meter, month: number, year: number): number | null {
    const previous = metersCalculations.buildMonthlyConsumption(meter, year - 1, month);
    return previous.isComplete ? previous.consumption : null;
  },

  buildHistoricalReadings(
    meter: Meter,
    targetDate: string,
  ): Array<{ year: number; month: number; consumption: number }> {
    const target = toDayjs(targetDate).startOf('day');
    const anchors = metersCalculations
      .sortReadingsByDate(meter.readings)
      .filter(metersCalculations.isAnchorReading);
    if (anchors.length < 2) return [];

    const first = toDayjs(anchors[0].date).startOf('day');
    const result: Array<{ year: number; month: number; consumption: number }> = [];
    let cursor = first.startOf('month');
    while (cursor.isBefore(target, 'day')) {
      const year = cursor.year();
      const month = cursor.month() + 1;
      const monthly = metersCalculations.buildMonthlyConsumption(meter, year, month);
      if (monthly.isComplete && monthly.consumption !== null) {
        result.push({ year, month, consumption: monthly.consumption });
      }
      cursor = cursor.add(1, 'month');
    }
    return result;
  },

  buildMeterPayload(fields: MeterFormFields): CreateMeterPayload {
    return {
      name: fields.name,
      unit: fields.unit,
      location: fields.location,
    };
  },

  buildReadingPayload(fields: ReadingFormFields): CreateReadingPayload {
    return {
      date: fields.date,
      month: toDayjs(fields.date).month() + 1,
      year: toDayjs(fields.date).year(),
      value: Number(fields.value),
      is_reset: fields.isReset,
      is_official: fields.isOfficial,
      is_estimated: false,
    };
  },

  buildChartData(meter: Meter, selectedYear: number): MeterChartPoint[] {
    const current = metersCalculations.buildMonthlyConsumptionSeries(meter, selectedYear);
    const previous = metersCalculations.buildMonthlyConsumptionSeries(meter, selectedYear - 1);
    return current.map((point, index) => ({
      monthName: MONTH_NAMES[index],
      idei: point.consumption,
      tavalyi: previous[index].consumption,
      ideiPartial: point.isPartial,
      tavalyiPartial: previous[index].isPartial,
      ideiCoveredDays: point.coveredDays,
      tavalyiCoveredDays: previous[index].coveredDays,
      daysInMonth: point.daysInMonth,
      ideiEstimated: point.isEstimated,
      tavalyiEstimated: previous[index].isEstimated,
      ideiProvisional: point.isProvisional,
      tavalyiProvisional: previous[index].isProvisional,
    }));
  },

  buildYearTotals(meter: Meter, selectedYear: number) {
    const summarize = (year: number) => {
      const months = metersCalculations.buildMonthlyConsumptionSeries(meter, year);
      return {
        total: Math.round(months.reduce((sum, m) => sum + (m.consumption ?? 0), 0) * 10) / 10,
        coveredDays: months.reduce((sum, m) => sum + m.coveredDays, 0),
        completeMonths: months.filter((m) => m.isComplete).length,
        // Partial months ARE included in total above; name them so the
        // label can say so instead of implying complete months only.
        partialMonthNames: months
          .filter((m) => m.isPartial && m.consumption !== null)
          .map((m) => MONTH_NAMES_FULL[m.month - 1]),
        isComplete: months.every((m) => m.isComplete),
        hasData: months.some((m) => m.consumption !== null),
      };
    };
    const current = summarize(selectedYear);
    const previous = summarize(selectedYear - 1);
    const trend =
      current.isComplete && previous.isComplete && previous.total > 0
        ? ((current.total - previous.total) / previous.total) * 100
        : null;
    return {
      yearTotal: current.total,
      prevYearTotal: previous.total,
      trend,
      yearCoveredDays: current.coveredDays,
      prevYearCoveredDays: previous.coveredDays,
      yearCompleteMonths: current.completeMonths,
      prevYearCompleteMonths: previous.completeMonths,
      yearPartialMonthNames: current.partialMonthNames,
      prevYearPartialMonthNames: previous.partialMonthNames,
      isYearComplete: current.isComplete,
      isPrevYearComplete: previous.isComplete,
      hasYearData: current.hasData,
      hasPrevYearData: previous.hasData,
    };
  },

  buildConsumptionSinceOfficial(meter: Meter) {
    const sortedAllReadings = meter.readings
      .filter(metersCalculations.isAnchorReading)
      .sort((a, b) => compareDates(b.date, a.date));
    const latestReading = sortedAllReadings[0];
    const sortedOfficialReadings = [...meter.readings]
      .filter((r) => r.is_official && metersCalculations.isAnchorReading(r))
      .sort((a, b) => compareDates(b.date, a.date));
    const latestOfficialReading = sortedOfficialReadings[0];
    const consumptionSinceOfficial =
      latestReading && latestOfficialReading
        ? latestReading.value - latestOfficialReading.value
        : null;
    return { latestReading, latestOfficialReading, consumptionSinceOfficial };
  },

  buildNextOfficialPrediction(meter: Meter) {
    const sortedAllReadings = meter.readings
      .filter(metersCalculations.isAnchorReading)
      .sort((a, b) => compareDates(b.date, a.date));
    const latestReading = sortedAllReadings[0];
    const officialReadings = sortedAllReadings.filter((r) => r.is_official);
    
    if (officialReadings.length < 1 || !latestReading) return null;
    
    const latestOfficial = officialReadings[0];
    if (latestReading.id === latestOfficial.id) return null;
    
    const elapsedDays = toDayjs(latestReading.date).diff(toDayjs(latestOfficial.date), 'day');
    if (elapsedDays <= 0) return null;
    
    const currentConsumption = latestReading.value - latestOfficial.value;
    let predictedConsumption: number | null = null;
    
    if (officialReadings.length >= 2) {
      const prevOfficial = officialReadings[1];
      const prevTotalConsumption = latestOfficial.value - prevOfficial.value;
      
      if (prevTotalConsumption > 0) {
        const targetPrevDate = toDayjs(prevOfficial.date).add(elapsedDays, 'day').format('YYYY-MM-DD');
        
        const readingsInPrevPeriod = sortedAllReadings.filter(r => 
          toDayjs(r.date).isAfter(toDayjs(prevOfficial.date).subtract(1, 'day')) && 
          toDayjs(r.date).isBefore(toDayjs(latestOfficial.date).add(1, 'day'))
        ).sort((a, b) => compareDates(a.date, b.date));
        
        let prevPoint = readingsInPrevPeriod[0];
        let nextPoint = readingsInPrevPeriod[readingsInPrevPeriod.length - 1];
        
        for (let i = 0; i < readingsInPrevPeriod.length - 1; i++) {
          if (compareDates(readingsInPrevPeriod[i].date, targetPrevDate) <= 0 && 
              compareDates(readingsInPrevPeriod[i+1].date, targetPrevDate) >= 0) {
            prevPoint = readingsInPrevPeriod[i];
            nextPoint = readingsInPrevPeriod[i+1];
            break;
          }
        }
        
        if (prevPoint && nextPoint && prevPoint.id !== nextPoint.id) {
          const interpolatedValue = metersCalculations.interpolateMeterValue(
            { date: prevPoint.date, value: prevPoint.value },
            { date: nextPoint.date, value: nextPoint.value },
            targetPrevDate
          );
          
          const consumptionAtThatTime = interpolatedValue - prevOfficial.value;
          const percentage = consumptionAtThatTime / prevTotalConsumption;
          
          if (percentage > 0.05 && percentage <= 1) { // Require at least 5% progression to avoid crazy multipliers
            predictedConsumption = currentConsumption / percentage;
          }
        }
      }
    }
    
    if (predictedConsumption === null) {
      predictedConsumption = (currentConsumption / Math.max(1, elapsedDays)) * 365;
    }
    
    let trend: number | null = null;
    if (officialReadings.length >= 2) {
      const prevPeriodConsumption = latestOfficial.value - officialReadings[1].value;
      if (prevPeriodConsumption > 0) {
        trend = ((predictedConsumption - prevPeriodConsumption) / prevPeriodConsumption) * 100;
      }
    }
    
    return {
      predictedConsumption: Math.round(predictedConsumption),
      trend,
    };
  },

  computeQuickReadingDiff(latestValue: number, inputValue: number): number {
    return inputValue - latestValue;
  },

  buildOfficialPeriodsComparison(meter: Meter) {
    const officialReadings = [...meter.readings]
      .filter((r) => r.is_official && metersCalculations.isAnchorReading(r))
      .sort((a, b) => compareDates(b.date, a.date));
      
    if (officialReadings.length < 2) return null;
    
    const r0 = officialReadings[0];
    const r1 = officialReadings[1];
    const currentPeriod = {
      end: r0,
      start: r1,
      consumption: r0.value - r1.value,
      days: toDayjs(r0.date).diff(toDayjs(r1.date), 'day')
    };
    
    let previousPeriod = null;
    let trend = null;
    
    if (officialReadings.length >= 3) {
      const r2 = officialReadings[2];
      previousPeriod = {
        end: r1,
        start: r2,
        consumption: r1.value - r2.value,
        days: toDayjs(r1.date).diff(toDayjs(r2.date), 'day')
      };
      
      if (previousPeriod.consumption > 0) {
        trend = ((currentPeriod.consumption - previousPeriod.consumption) / previousPeriod.consumption) * 100;
      }
    }
    
    return { currentPeriod, previousPeriod, trend };
  },

  groupByLocation(meters: Meter[]): Record<string, Meter[]> {
    return meters.reduce(
      (acc, meter) => {
        if (!acc[meter.location]) acc[meter.location] = [];
        acc[meter.location].push(meter);
        return acc;
      },
      {} as Record<string, Meter[]>
    );
  },

  groupByLocationGroups(
    meters: Meter[],
    groups: Array<{ name: string; locations: string[] }>,
  ): Record<string, Meter[]> {
    if (!groups.length) {
      return this.groupByLocation(meters);
    }

    const acc: Record<string, Meter[]> = {};
    const normalize = (s: string) => s.trim().toLowerCase();

    for (const meter of meters) {
      const loc = (meter.location ?? '').trim();
      const locKey = normalize(loc);
      // A group bundling several distinct places must not merge them
      // under one heading: each stored location is its own property.
      // Only a group naming exactly this single place may rename it.
      const matched = groups.find((g) => {
        const locations = [...new Set(g.locations.map((l) => normalize(l)).filter(Boolean))];
        return locations.length === 1 && locations[0] === locKey;
      });
      const key = matched?.name.trim() || loc || 'Nincs helyszín';
      if (!acc[key]) acc[key] = [];
      acc[key].push(meter);
    }

    return acc;
  },

  locationOptionsFromGroups(
    groups: Array<{ name: string; locations: string[] }>,
    defaultLocation: string,
  ): string[] {
    const out = new Set<string>();
    const def = defaultLocation.trim();
    if (def) out.add(def);
    for (const g of groups) {
      const name = g.name.trim();
      if (name) out.add(name);
      for (const loc of g.locations) {
        const l = loc.trim();
        if (l) out.add(l);
      }
    }
    return [...out];
  },

  getMeterMeta(name: string): MeterMeta {
    if (name.includes('Villany')) {
      return {
        Icon: Zap,
        iconBg: 'bg-[#E8890C] text-white',
        surface: 'from-amber-50/70 via-amber-50/20',
        bar: 'bg-[#E8890C]',
        accent: 'oklch(0.72 0.16 60)',
      };
    }
    if (name.includes('Víz')) {
      return {
        Icon: Droplets,
        iconBg: 'bg-[#1673C4] text-white',
        surface: 'from-sky-50/70 via-sky-50/20',
        bar: 'bg-[#1673C4]',
        accent: 'oklch(0.62 0.16 200)',
      };
    }
    if (name.includes('Gáz')) {
      return {
        Icon: Flame,
        iconBg: 'bg-[#DE3B4B] text-white',
        surface: 'from-rose-50/70 via-rose-50/20',
        bar: 'bg-[#DE3B4B]',
        accent: 'oklch(0.62 0.22 25)',
      };
    }
    return {
      Icon: Gauge,
      iconBg: 'bg-[#0B3D6E] text-white',
      surface: 'from-primary/8 via-primary/2',
      bar: 'bg-[#1673C4]',
      accent: '#1673C4',
    };
  },

  /**
   * Service type for weather rows. The backend resolves stored and
   * linked-contract types; legacy meters may still arrive without
   * one, and without a type the gas weather correction and the
   * electricity hottest-day/heat-day figures would silently vanish.
   * Inference only fills a missing type and never overrides one.
   */
  resolveMeterServiceType(meter: Pick<Meter, 'name' | 'unit' | 'serviceType' | 'meterRole'>): MeterServiceType | null {
    if (meter.serviceType) return meter.serviceType;
    const name = meter.name.toLowerCase();
    const unit = meter.unit.trim().toLowerCase();
    if (meter.meterRole === 'export' || meter.meterRole === 'production' || name.includes('napelem') || name.includes('solar')) {
      return 'solar';
    }
    if (name.includes('gáz') || name.includes('gaz')) return 'gas';
    if (name.includes('villany') || name.includes('áram') || name.includes('aram') || unit === 'kwh') {
      return 'electricity';
    }
    if (name.includes('víz') || name.includes('viz')) return 'water';
    return null;
  },

  /**
   * Weather-adjusted gas comparison from local heating degree days:
   * expected = previous consumption × this year's HDD / last year's
   * HDD. Returns null when any input is missing or non-positive, so
   * the UI never shows a corrected verdict it cannot support.
   */
  weatherAdjustedComparison(input: {
    consumption: number | null | undefined;
    previousConsumption: number | null | undefined;
    heatingDegreeDays: number | null | undefined;
    previousHeatingDegreeDays: number | null | undefined;
  }): { expected: number; changePercent: number } | null {
    const { consumption, previousConsumption, heatingDegreeDays, previousHeatingDegreeDays } = input;
    if (
      consumption == null ||
      previousConsumption == null ||
      heatingDegreeDays == null ||
      previousHeatingDegreeDays == null ||
      previousConsumption <= 0 ||
      heatingDegreeDays <= 0 ||
      previousHeatingDegreeDays <= 0
    ) {
      return null;
    }
    const expected = previousConsumption * (heatingDegreeDays / previousHeatingDegreeDays);
    if (expected <= 0) return null;
    return { expected, changePercent: (consumption / expected - 1) * 100 };
  }
};
