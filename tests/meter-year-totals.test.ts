import { describe, expect, it } from 'vitest';
import { metersCalculations } from '@/calculations/meters';
import type { Meter, MeterReading } from '@/types/meters';

function reading(id: number, date: string, value: number): MeterReading {
  const [year, month] = date.split('-').map(Number);
  return { id, date, month, year, value, is_reset: false, consumption: 0 };
}

describe('meter year totals include the partial month', () => {
  it('adds partial December to the total and names it, same for previous year', () => {
    // 100/month on the 1st from 2025-01-01 to 2026-12-01, plus a
    // mid-December 2026 reading (+50 over 14 days).
    const readings: MeterReading[] = [];
    let id = 1;
    let value = 0;
    for (const year of [2025, 2026]) {
      for (let month = 1; month <= 12; month++) {
        readings.push(reading(id++, `${year}-${String(month).padStart(2, '0')}-01`, value));
        value += 100;
      }
    }
    readings.push(reading(id, '2026-12-15', value - 100 + 50));
    const meter: Meter = {
      id: 1, name: 'Gáz', icon: 'flame', unit: 'm3', location: 'Otthon', readings,
    };

    const totals = metersCalculations.buildYearTotals(meter, 2026);
    // Jan–Nov complete (11 × 100) + partial December (50) = 1150, not 1100.
    expect(totals.yearTotal).toBe(1150);
    expect(totals.yearCompleteMonths).toBe(11);
    expect(totals.yearPartialMonthNames).toEqual(['december']);
    expect(totals.isYearComplete).toBe(false);
    // Previous year: Jan–Nov complete + December covered by the
    // Dec 1 → Jan 1 interval, so it is a full year.
    expect(totals.prevYearTotal).toBe(1200);
    expect(totals.isPrevYearComplete).toBe(true);
    expect(totals.prevYearPartialMonthNames).toEqual([]);
  });
});
