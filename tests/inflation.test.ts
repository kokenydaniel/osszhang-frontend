import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computePurchasingPower,
  emergencyMonthsAfterInflation,
  emergencyTargetAfterInflationHuf,
  goalNominalTargetHuf,
} from '@/calculations/savings-insights';

const root = new URL('..', import.meta.url).pathname;
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('KSH inflation calculations', () => {
  it('purchasing power: 1 000 000 Ft at 2.2% buys 978 474 Ft worth after a year', () => {
    const power = computePurchasingPower(1_000_000, 2.2);
    expect(power.valueAfterYearInTodayMoneyHuf).toBe(978_474);
    expect(power.lossHuf).toBe(21_526);
  });

  it('goal target in today money needs the inflated nominal amount at deadline', () => {
    // 1 000 000 Ft goal in 24 months at 2.2% -> 1 000 000 * 1.022^2
    expect(goalNominalTargetHuf(1_000_000, 24, 2.2)).toBe(1_044_484);
    expect(goalNominalTargetHuf(1_000_000, 0, 2.2)).toBe(1_000_000);
  });

  it('emergency months shrink and the target grows with inflation', () => {
    expect(emergencyMonthsAfterInflation(6, 2.2)).toBeCloseTo(5.87, 2);
    expect(emergencyTargetAfterInflationHuf(6, 250_000, 2.2)).toBe(1_533_000);
  });

  it('savings page fetches KSH inflation once and shares it with every panel', () => {
    const page = read('src/components/savings/savings-page.tsx');
    expect(page).toContain('savingsClient.getInflation()');
    expect(page).toContain('inflationPercent={inflationPercent}');
    expect(page).toContain('manualInflation');
    const panel = read('src/components/savings/savings-real-return-panel.tsx');
    expect(panel).toContain('kshInflation.source');
    expect(panel).toContain('KSH érték');
    expect(panel).toContain('kézi értékkel számolunk');
    const overview = read('src/components/savings/savings-overview.tsx');
    expect(overview).toContain('Vásárlóerő');
    expect(overview).toContain('emergencyMonthsAfterInflation');
    const goal = read('src/components/savings/savings-goal-card.tsx');
    expect(goal).toContain('goalNominalTargetHuf');
  });
});
