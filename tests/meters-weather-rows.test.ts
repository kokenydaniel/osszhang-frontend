import { describe, expect, it } from 'vitest';
import { metersCalculations } from '@/calculations/meters';
import { formatNumberMaxOneDecimal } from '@/utils';

describe('meter service type resolution for weather rows', () => {
  it('keeps the stored or linked type when present', () => {
    expect(
      metersCalculations.resolveMeterServiceType({
        name: 'Főóra', unit: 'm³', serviceType: 'gas', meterRole: 'main',
      }),
    ).toBe('gas');
    expect(
      metersCalculations.resolveMeterServiceType({
        name: 'Villanyóra', unit: 'kWh', serviceType: 'solar', meterRole: 'production',
      }),
    ).toBe('solar');
  });

  it('resolves legacy meters without a stored type from name and unit', () => {
    // Regression: legacy gas/electricity meters arrived with
    // serviceType null, so the gas weather correction and the
    // electricity hottest-day/heat-day figures never appeared.
    expect(
      metersCalculations.resolveMeterServiceType({
        name: 'Gázóra', unit: 'm³', serviceType: null, meterRole: null,
      }),
    ).toBe('gas');
    expect(
      metersCalculations.resolveMeterServiceType({
        name: 'Villanyóra', unit: 'kWh', serviceType: null, meterRole: null,
      }),
    ).toBe('electricity');
    expect(
      metersCalculations.resolveMeterServiceType({
        name: 'Vízóra', unit: 'm³', serviceType: undefined, meterRole: undefined,
      }),
    ).toBe('water');
  });

  it('does not guess for an unrecognisable meter', () => {
    expect(
      metersCalculations.resolveMeterServiceType({
        name: 'Főóra', unit: 'm³', serviceType: null, meterRole: null,
      }),
    ).toBeNull();
  });
});

describe('weather-adjusted gas comparison', () => {
  it('computes expected consumption and corrected change from local HDD', () => {
    // November example shape: 196.6 vs 264 m³, colder this year
    // (mean 4.4 °C vs 5.9 °C over 30 days, 18 °C base).
    const result = metersCalculations.weatherAdjustedComparison({
      consumption: 196.6,
      previousConsumption: 264,
      heatingDegreeDays: 30 * (18 - 4.4),
      previousHeatingDegreeDays: 30 * (18 - 5.9),
    });
    expect(result).not.toBeNull();
    expect(result!.expected).toBeCloseTo(264 * (408 / 363), 1);
    expect(result!.changePercent).toBeCloseTo((196.6 / (264 * (408 / 363)) - 1) * 100, 1);
    expect(result!.changePercent).toBeLessThan(-25.5);
  });

  it('formats the expected value and formula numbers to at most one decimal', () => {
    // Regression: the formula showed "várható 296,855 m³" while every
    // other consumption figure uses one decimal.
    expect(formatNumberMaxOneDecimal(296.855)).toBe('296,9');
    expect(formatNumberMaxOneDecimal(196.6)).toBe('196,6');
    expect(formatNumberMaxOneDecimal(264)).toBe('264');
    expect(formatNumberMaxOneDecimal(408.25)).toBe('408,3');
  });

  it('returns null without complete local weather inputs', () => {
    expect(
      metersCalculations.weatherAdjustedComparison({
        consumption: 196.6,
        previousConsumption: 264,
        heatingDegreeDays: null,
        previousHeatingDegreeDays: 363,
      }),
    ).toBeNull();
    expect(
      metersCalculations.weatherAdjustedComparison({
        consumption: 196.6,
        previousConsumption: 264,
        heatingDegreeDays: 408,
        previousHeatingDegreeDays: 0,
      }),
    ).toBeNull();
  });
});
