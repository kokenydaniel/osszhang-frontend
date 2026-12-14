import { describe, expect, it } from 'vitest';
import {
  isAppLockExemptPath,
  resolveAppLockMode,
  shouldAppLock,
} from '@/helpers/app-lock';
import {
  createPinRecord,
  isValidPinFormat,
  pinLockDelayMs,
  verifyPinAgainstRecord,
} from '@/helpers/pin-lock';

const base = {
  mode: 'faceid' as const,
  pinSet: false,
  passkeyOnDevice: true,
  signedIn: true,
  pathname: '/',
  suppressed: false,
};

describe('app lock policy', () => {
  it('locks signed-in dashboard in Face ID mode when passkey registered (default)', () => {
    expect(shouldAppLock(base)).toBe(true);
    expect(shouldAppLock({ ...base, pathname: '/budget' })).toBe(true);
    expect(shouldAppLock({ ...base, pathname: '/settings' })).toBe(true);
  });

  it('does not lock in Face ID mode without passkey, or when off', () => {
    expect(shouldAppLock({ ...base, passkeyOnDevice: false })).toBe(false);
    expect(shouldAppLock({ ...base, mode: 'off' })).toBe(false);
    expect(shouldAppLock({ ...base, mode: 'off', pinSet: true })).toBe(false);
  });

  it('locks in PIN mode once a PIN is set, even without passkey', () => {
    expect(
      shouldAppLock({ ...base, mode: 'pin', pinSet: true, passkeyOnDevice: false }),
    ).toBe(true);
    expect(shouldAppLock({ ...base, mode: 'pin', pinSet: true })).toBe(true);
  });

  it('keeps locking in PIN mode before a PIN is set (Face ID / password fallback)', () => {
    expect(shouldAppLock({ ...base, mode: 'pin', pinSet: false })).toBe(true);
    expect(
      shouldAppLock({ ...base, mode: 'pin', pinSet: false, passkeyOnDevice: false }),
    ).toBe(true);
  });

  it('does not lock signed-out sessions (login flow instead)', () => {
    expect(shouldAppLock({ ...base, signedIn: false })).toBe(false);
    expect(shouldAppLock({ ...base, mode: 'pin', pinSet: true, signedIn: false })).toBe(false);
  });

  it('never locks auth or bank callback flows', () => {
    for (const pathname of ['/login', '/register', '/bank/callback', '/maintenance']) {
      expect(shouldAppLock({ ...base, pathname })).toBe(false);
      expect(shouldAppLock({ ...base, mode: 'pin', pinSet: true, pathname })).toBe(false);
      expect(isAppLockExemptPath(pathname)).toBe(true);
    }
    // Prefix lookalikes are not exempt.
    expect(isAppLockExemptPath('/bank/callback-evil')).toBe(false);
    expect(isAppLockExemptPath('/logins')).toBe(false);
  });

  it('does not lock during ceremony/bank suppression window', () => {
    expect(shouldAppLock({ ...base, suppressed: true })).toBe(false);
    expect(shouldAppLock({ ...base, mode: 'pin', pinSet: true, suppressed: true })).toBe(false);
  });

  it('migrates the legacy on/off toggle to a mode', () => {
    expect(resolveAppLockMode(null, true)).toBe('faceid');
    expect(resolveAppLockMode(null, false)).toBe('off');
    expect(resolveAppLockMode('pin', false)).toBe('pin');
    expect(resolveAppLockMode('off', true)).toBe('off');
    expect(resolveAppLockMode('garbage', true)).toBe('faceid');
  });
});

describe('PIN lock', () => {
  it('accepts only 4-6 digit PINs', () => {
    expect(isValidPinFormat('1234')).toBe(true);
    expect(isValidPinFormat('123456')).toBe(true);
    expect(isValidPinFormat('123')).toBe(false);
    expect(isValidPinFormat('1234567')).toBe(false);
    expect(isValidPinFormat('12a4')).toBe(false);
    expect(isValidPinFormat('')).toBe(false);
  });

  it('stores only a salted hash and verifies against it', async () => {
    const record = await createPinRecord('2468', 1_000);
    expect(record.length).toBe(4);
    expect(record.salt).not.toContain('2468');
    expect(record.hash).not.toContain('2468');
    expect(JSON.stringify(record)).not.toContain('"2468"');
    await expect(verifyPinAgainstRecord('2468', record)).resolves.toBe(true);
    await expect(verifyPinAgainstRecord('2469', record)).resolves.toBe(false);
    await expect(verifyPinAgainstRecord('24680', record)).resolves.toBe(false);
  });

  it('uses a fresh salt per record', async () => {
    const a = await createPinRecord('1357', 1_000);
    const b = await createPinRecord('1357', 1_000);
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
  });

  it('rejects invalid PINs when creating a record', async () => {
    await expect(createPinRecord('12', 1_000)).rejects.toThrow();
    await expect(createPinRecord('abcd', 1_000)).rejects.toThrow();
  });

  it('backs off after repeated wrong attempts', () => {
    expect(pinLockDelayMs(1)).toBe(0);
    expect(pinLockDelayMs(2)).toBe(0);
    expect(pinLockDelayMs(3)).toBe(30_000);
    expect(pinLockDelayMs(4)).toBe(60_000);
    expect(pinLockDelayMs(5)).toBe(5 * 60_000);
    expect(pinLockDelayMs(6)).toBe(15 * 60_000);
    expect(pinLockDelayMs(20)).toBe(15 * 60_000);
  });
});
