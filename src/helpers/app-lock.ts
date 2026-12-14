/*
 * App lock (Face ID on every open / resume).
 *
 * The session token stays valid (30 days), so without this anyone
 * holding the unlocked phone could open the installed PWA and read
 * the household finances. When a passkey is registered on this
 * device and the lock is enabled (default), the dashboard is hidden
 * behind a lock screen on cold start and whenever the app returns
 * from the background, until a server-verified passkey ceremony
 * (Face ID) or the password unlocks it.
 *
 * Honest limits (iOS PWA):
 * - This is a UI lock, not encryption: the token and cached data stay
 *   on the device. It stops casual snooping, not a forensic attack.
 * - Unlock needs the server (passkey challenge / password check), so
 *   offline unlock is not possible.
 * - iOS may snapshot the app for the app switcher before the lock
 *   screen paints; we lock on pagehide/visibilitychange as early as
 *   the platform lets us, but a snapshot taken in the same instant
 *   cannot be fully ruled out.
 * - WebAuthn may require a tap on some iOS versions, so the lock
 *   screen auto-prompts once and always shows an unlock button.
 */

export const APP_LOCK_ENABLED_KEY = 'osszhang-app-lock-enabled';
export const PASSKEY_ON_DEVICE_KEY = 'osszhang-passkey-on-device';
const SUPPRESS_UNTIL_KEY = 'osszhang-app-lock-suppress-until';

/** Paths that must never be locked (auth + bank consent return). */
const EXEMPT_PREFIXES = ['/login', '/register', '/bank/callback', '/maintenance', '/pricing'];

export function isAppLockExemptPath(pathname: string): boolean {
  return EXEMPT_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export interface AppLockDecisionInput {
  /** User toggle; default true when never touched. */
  enabled: boolean;
  /** A passkey ceremony succeeded on this browser/device before. */
  passkeyOnDevice: boolean;
  /** Signed-in session exists (token + user). */
  signedIn: boolean;
  pathname: string;
  /** Inside a passkey ceremony / bank consent redirect window. */
  suppressed: boolean;
}

export function shouldAppLock(input: AppLockDecisionInput): boolean {
  if (!input.enabled || !input.passkeyOnDevice || !input.signedIn) return false;
  if (input.suppressed) return false;
  if (isAppLockExemptPath(input.pathname)) return false;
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
