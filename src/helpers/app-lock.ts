/*
 * App lock (PIN or Face ID on every open / resume).
 *
 * The session token stays valid (30 days), so without this anyone
 * holding the unlocked phone could open the installed PWA and read
 * the household finances. The dashboard is hidden behind a lock
 * screen on cold start and whenever the app returns from the
 * background, until the PIN (device-local, see helpers/pin-lock),
 * a server-verified passkey ceremony (Face ID) or the password
 * unlocks it. PIN is the default daily lock once set, because iOS
 * shows its "Use Passkey" sheet on every passkey unlock in a PWA;
 * Face ID stays one tap away in the keypad's corner.
 *
 * Honest limits (iOS PWA):
 * - This is a UI lock, not encryption: the token and cached data stay
 *   on the device. It stops casual snooping, not a forensic attack.
 * - Face ID / password unlock need the server; PIN unlock is local
 *   and works offline (data itself still needs the network).
 * - iOS may snapshot the app for the app switcher before the lock
 *   screen paints; we lock on pagehide/visibilitychange as early as
 *   the platform lets us, but a snapshot taken in the same instant
 *   cannot be fully ruled out.
 * - WebAuthn may require a tap on some iOS versions, so the Face ID
 *   lock screen auto-prompts once and always shows an unlock button.
 */

export const APP_LOCK_ENABLED_KEY = 'osszhang-app-lock-enabled';
export const APP_LOCK_MODE_KEY = 'osszhang-app-lock-mode';
export const PASSKEY_ON_DEVICE_KEY = 'osszhang-passkey-on-device';
const SUPPRESS_UNTIL_KEY = 'osszhang-app-lock-suppress-until';

/** How the app locks on open/resume. Chosen in Settings -> Profile. */
export type AppLockMode = 'pin' | 'faceid' | 'off';

/*
 * Migration from the old on/off toggle: enabled (the default) meant
 * Face ID lock, disabled meant off. PIN is only ever entered by
 * explicitly choosing it and setting a PIN in Settings.
 */
export function resolveAppLockMode(
  storedMode: string | null,
  legacyEnabled: boolean,
): AppLockMode {
  if (storedMode === 'pin' || storedMode === 'faceid' || storedMode === 'off') {
    return storedMode;
  }
  return legacyEnabled ? 'faceid' : 'off';
}

/** Paths that must never be locked (auth + bank consent return). */
const EXEMPT_PREFIXES = [
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/invite',
  '/bank/callback',
  '/maintenance',
  '/pricing',
];

export function isAppLockExemptPath(pathname: string): boolean {
  return EXEMPT_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export interface AppLockDecisionInput {
  mode: AppLockMode;
  /** A PIN hash is stored on this device. */
  pinSet: boolean;
  /** A passkey ceremony succeeded on this browser/device before. */
  passkeyOnDevice: boolean;
  /** Signed-in session exists (token + user). */
  signedIn: boolean;
  pathname: string;
  /** Inside a passkey ceremony / bank consent redirect window. */
  suppressed: boolean;
}

export function shouldAppLock(input: AppLockDecisionInput): boolean {
  if (input.mode === 'off' || !input.signedIn) return false;
  if (input.suppressed) return false;
  if (isAppLockExemptPath(input.pathname)) return false;
  // Face ID mode can only lock when a passkey exists to unlock with
  // (password remains the fallback on the lock screen either way).
  if (input.mode === 'faceid') return input.passkeyOnDevice;
  // PIN mode always locks: with a PIN set the keypad unlocks, before
  // that (or if the record vanished) Face ID / password do, so the
  // app is never silently unlocked just because no PIN exists yet.
  return true;
}

function safeGet(storage: Storage | undefined, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function safeSet(storage: Storage | undefined, key: string, value: string | null): void {
  try {
    if (value === null) storage?.removeItem(key);
    else storage?.setItem(key, value);
  } catch {
    // Private mode / storage full: lock simply won't persist its flags.
  }
}

function local(): Storage | undefined {
  return typeof window !== 'undefined' ? window.localStorage : undefined;
}

function session(): Storage | undefined {
  return typeof window !== 'undefined' ? window.sessionStorage : undefined;
}

/** Default ON: only an explicit '0' disables the lock. */
export function appLockEnabled(): boolean {
  return safeGet(local(), APP_LOCK_ENABLED_KEY) !== '0';
}

export function setAppLockEnabled(enabled: boolean): void {
  safeSet(local(), APP_LOCK_ENABLED_KEY, enabled ? '1' : '0');
}

export function appLockMode(): AppLockMode {
  return resolveAppLockMode(safeGet(local(), APP_LOCK_MODE_KEY), appLockEnabled());
}

export function setAppLockMode(mode: AppLockMode): void {
  safeSet(local(), APP_LOCK_MODE_KEY, mode);
  // Keep the legacy toggle in sync for any older cached bundle.
  setAppLockEnabled(mode !== 'off');
}

export function passkeyOnDevice(): boolean {
  return safeGet(local(), PASSKEY_ON_DEVICE_KEY) === '1';
}

export function setPasskeyOnDevice(present: boolean): void {
  safeSet(local(), PASSKEY_ON_DEVICE_KEY, present ? '1' : null);
}

/*
 * Suppression window: while a Face ID sheet or the bank consent
 * redirect is in flight the page may report hidden/visible; locking
 * then would loop (unlock -> sheet -> lock -> unlock...). Callers set
 * a short window before starting such a flow.
 */
export function suppressAppLockFor(ms: number): void {
  safeSet(session(), SUPPRESS_UNTIL_KEY, String(Date.now() + ms));
}

export function appLockSuppressed(now: number = Date.now()): boolean {
  const until = Number(safeGet(session(), SUPPRESS_UNTIL_KEY) ?? 0);
  return Number.isFinite(until) && until > now;
}

export function clearAppLockSuppression(): void {
  safeSet(session(), SUPPRESS_UNTIL_KEY, null);
}
