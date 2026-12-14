import { describe, expect, it } from 'vitest';
import {
  bankBalanceDifference,
  isBankBalanceInUse,
  resolveEffectiveBalance,
} from '@/calculations/bank-sync';

describe('resolveEffectiveBalance', () => {
  it('uses the bank balance when connected and override is off', () => {
    expect(
      resolveEffectiveBalance({
        status: 'connected',
        bankBalance: 412_500,
        manualBalance: 400_000,
        manualOverride: false,
      }),
    ).toEqual({ amount: 412_500, source: 'bank' });
  });

  it('manual override wins over the bank balance', () => {
    expect(
      resolveEffectiveBalance({
        status: 'connected',
        bankBalance: 412_500,
        manualBalance: 400_000,
        manualOverride: true,
      }),
    ).toEqual({ amount: 400_000, source: 'manual' });
  });

  it.each(['not_configured', 'disconnected', 'expired', 'error'] as const)(
    'falls back to manual when status is %s',
    (status) => {
      expect(
        resolveEffectiveBalance({
          status,
          bankBalance: 412_500,
          manualBalance: 400_000,
          manualOverride: false,
        }),
      ).toEqual({ amount: 400_000, source: 'manual' });
    },
  );

  it('falls back to manual before the first sync (bank balance unknown)', () => {
    expect(
      resolveEffectiveBalance({
        status: 'connected',
        bankBalance: null,
        manualBalance: 400_000,
        manualOverride: false,
      }),
    ).toEqual({ amount: 400_000, source: 'manual' });
  });

  it('falls back to manual while the status has not loaded yet', () => {
    expect(
      resolveEffectiveBalance({
        status: null,
        bankBalance: null,
        manualBalance: 400_000,
        manualOverride: false,
      }),
    ).toEqual({ amount: 400_000, source: 'manual' });
  });

  it('keeps a negative bank balance (overdraft) instead of masking it', () => {
    expect(
      resolveEffectiveBalance({
        status: 'connected',
        bankBalance: -15_000,
        manualBalance: 0,
        manualOverride: false,
      }),
    ).toEqual({ amount: -15_000, source: 'bank' });
  });
});

describe('isBankBalanceInUse', () => {
  it('is false for a non-finite bank balance', () => {
    expect(
      isBankBalanceInUse({
        status: 'connected',
        bankBalance: Number.NaN,
        manualBalance: 400_000,
        manualOverride: false,
      }),
    ).toBe(false);
  });
});

describe('bankBalanceDifference', () => {
  it('is bank minus manual, signed', () => {
    expect(bankBalanceDifference(412_500, 400_000)).toBe(12_500);
    expect(bankBalanceDifference(380_000, 400_000)).toBe(-20_000);
    expect(bankBalanceDifference(400_000, 400_000)).toBe(0);
  });

  it('is null when the bank balance is unknown', () => {
    expect(bankBalanceDifference(null, 400_000)).toBeNull();
    expect(bankBalanceDifference(Number.NaN, 400_000)).toBeNull();
  });
});
