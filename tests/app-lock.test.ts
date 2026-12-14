import { describe, expect, it } from 'vitest';
import { isAppLockExemptPath, shouldAppLock } from '@/helpers/app-lock';

const base = {
  enabled: true,
  passkeyOnDevice: true,
  signedIn: true,
  pathname: '/',
  suppressed: false,
};

describe('app lock policy', () => {
  it('locks signed-in dashboard when passkey registered and enabled (default)', () => {
    expect(shouldAppLock(base)).toBe(true);
    expect(shouldAppLock({ ...base, pathname: '/budget' })).toBe(true);
    expect(shouldAppLock({ ...base, pathname: '/settings' })).toBe(true);
  });

  it('does not lock without passkey on device or when toggled off', () => {
    expect(shouldAppLock({ ...base, passkeyOnDevice: false })).toBe(false);
    expect(shouldAppLock({ ...base, enabled: false })).toBe(false);
  });

  it('does not lock signed-out sessions (login flow instead)', () => {
    expect(shouldAppLock({ ...base, signedIn: false })).toBe(false);
  });

  it('never locks auth or bank callback flows', () => {
    for (const pathname of ['/login', '/register', '/bank/callback', '/maintenance']) {
      expect(shouldAppLock({ ...base, pathname })).toBe(false);
      expect(isAppLockExemptPath(pathname)).toBe(true);
    }
    // Prefix lookalikes are not exempt.
    expect(isAppLockExemptPath('/bank/callback-evil')).toBe(false);
    expect(isAppLockExemptPath('/logins')).toBe(false);
  });

  it('does not lock during ceremony/bank suppression window', () => {
    expect(shouldAppLock({ ...base, suppressed: true })).toBe(false);
  });
});
