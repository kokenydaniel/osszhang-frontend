import { describe, expect, it } from 'vitest';
import { metersCalculations } from '@/calculations/meters';
import type { Meter, MeterReading } from '@/types/meters';

let nextId = 1;
function reading(date: string, value: number, extra: Partial<MeterReading> = {}): MeterReading {
  const [year, month] = date.split('-').map(Number);
  return {
    id: nextId++,
    date,
    year,
    month,
    value,
    is_reset: false,
    consumption: 0,
    ...extra,
  };
}

function meter(readings: MeterReading[]): Meter {
  return {
    id: 1,
    name: 'Gázóra',
    icon: 'flame',
    unit: 'm³',
    location: 'Otthon',
    readings,
  };
}

describe('calendar-month consumption from irregular readings', () => {
  it('splits a Sep 10 → Nov 20 interval across September, October and November by days', () => {
    const m = meter([reading('2026-09-10', 1000), reading('2026-11-20', 1400)]);
    const sep = metersCalculations.buildMonthlyConsumption(m, 2026, 9);
    const oct = metersCalculations.buildMonthlyConsumption(m, 2026, 10);
    const nov = metersCalculations.buildMonthlyConsumption(m, 2026, 11);

    // 71 days total, 400 m³: Sep 21 days, Oct 31 days, Nov 19 days.
    expect(sep.consumption).toBeCloseTo((400 * 21) / 71, 0);
    expect(oct.consumption).toBeCloseTo((400 * 31) / 71, 0);
    expect(nov.consumption).toBeCloseTo((400 * 19) / 71, 0);
    expect((sep.consumption ?? 0) + (oct.consumption ?? 0) + (nov.consumption ?? 0))
      .toBeCloseTo(400, 0);
    // October is fully covered; the edge months are partial.
    expect(oct.isComplete).toBe(true);
    expect(sep.isPartial).toBe(true);
    expect(nov.isPartial).toBe(true);
  });

  it('counts several readings inside one month', () => {
    const m = meter([
      reading('2026-09-30', 1000),
      reading('2026-10-10', 1030),
      reading('2026-10-25', 1090),
      reading('2026-11-30', 1200),
    ]);
    const oct = metersCalculations.buildMonthlyConsumption(m, 2026, 10);
    // Oct 1–10: 30, Oct 10–25: 60, Oct 25–31: 6/36 of 110.
    expect(oct.consumption).toBeCloseTo(30 + 60 + (110 * 6) / 36, 0);
    expect(oct.isComplete).toBe(true);
  });

  it('AI estimates only shape the distribution; the total stays the actual difference', () => {
    const m = meter([
      reading('2026-09-01', 1000),
      reading('2026-10-01', 1150, { is_estimated: true }),
      reading('2026-11-01', 1200, { is_estimated: true }),
      reading('2026-12-01', 1300),
    ]);
    const sep = metersCalculations.buildMonthlyConsumption(m, 2026, 9);
    const oct = metersCalculations.buildMonthlyConsumption(m, 2026, 10);
    const nov = metersCalculations.buildMonthlyConsumption(m, 2026, 11);
    const total = (sep.consumption ?? 0) + (oct.consumption ?? 0) + (nov.consumption ?? 0);
    expect(total).toBeCloseTo(300, 0);
    // The estimated shape puts more consumption in September than November.
    expect(sep.consumption ?? 0).toBeGreaterThan(nov.consumption ?? 0);
    expect(sep.isEstimated || oct.isEstimated || nov.isEstimated).toBe(true);
  });

  it('November stays partial until a reading after Nov 30 closes it retroactively', () => {
    const before = meter([
      reading('2026-09-20', 1000),
      reading('2026-10-18', 1280),
      reading('2026-11-25', 1660),
    ]);
    const novemberBefore = metersCalculations.buildMonthlyConsumption(before, 2026, 11);
    // Only covered through the Nov 25 reading: 24 days at 10/day.
    expect(novemberBefore.consumption).toBeCloseTo(240, 5);
    expect(novemberBefore.coveredDays).toBe(24);
    expect(novemberBefore.isComplete).toBe(false);
    expect(novemberBefore.isPartial).toBe(true);

    const after = meter([
      reading('2026-09-20', 1000),
      reading('2026-10-18', 1280),
      reading('2026-11-25', 1660),
      reading('2026-12-21', 1920),
    ]);
    const novemberAfter = metersCalculations.buildMonthlyConsumption(after, 2026, 11);
    // Dec 21 actual reading closes Nov 1-30: 240 + 60 = 300, complete.
    expect(novemberAfter.consumption).toBeCloseTo(300, 5);
    expect(novemberAfter.coveredDays).toBe(30);
    expect(novemberAfter.isComplete).toBe(true);

    const series = metersCalculations.buildMonthlyConsumptionSeries(after, 2026);
    const total = series.reduce((sum, point) => sum + (point.consumption ?? 0), 0);
    // No duplication or loss against the actual 1920 - 1000 difference.
    expect(total).toBeCloseTo(920, 5);
  });

  it('months without coverage are null, not zero, and the series has 12 entries', () => {
    const m = meter([reading('2026-09-10', 1000), reading('2026-11-20', 1400)]);
    const series = metersCalculations.buildMonthlyConsumptionSeries(m, 2026);
    expect(series).toHaveLength(12);
    expect(series[0].consumption).toBeNull();
    expect(series[0].status).toBe('no-data');
    expect(series[8].consumption).not.toBeNull();
    expect(series[9].consumption).not.toBeNull();
  });
});
