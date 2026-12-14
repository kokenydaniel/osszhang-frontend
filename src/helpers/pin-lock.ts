/*
 * PIN app lock (device-local).
 *
 * The PIN itself is never stored or sent anywhere: only a salted
 * PBKDF2-SHA256 hash lives in localStorage on this device, so the
 * lock screen can verify offline and the server never sees the PIN.
 * Wrong attempts are counted persistently (reload does not reset
 * them) and unlock is delayed with growing backoff.
 *
 * Honest limits: a 4-6 digit PIN is a casual-snooping barrier, not
 * encryption. The hash slows offline guessing of a copied record,
 * the backoff slows on-device guessing; someone who knows the PIN
 * (or the account password / Face ID) gets in.
 */

export const PIN_RECORD_KEY = 'osszhang-app-lock-pin';
const PIN_ATTEMPTS_KEY = 'osszhang-app-lock-pin-attempts';

export const PIN_MIN_LENGTH = 4;
export const PIN_MAX_LENGTH = 6;
const PBKDF2_ITERATIONS = 210_000;
const SALT_BYTES = 16;
const HASH_BYTES = 32;

export interface PinRecord {
  v: 1;
  /** base64 */
  salt: string;
  /** base64 PBKDF2-SHA256 derived key */
  hash: string;
  iterations: number;
  /** PIN length, so the lock screen can draw the right dot count. */
  length: number;
}

interface PinAttempts {
  fails: number;
  lockedUntil: number;
}

export function isValidPinFormat(pin: string): boolean {
  return new RegExp(`^\\d{${PIN_MIN_LENGTH},${PIN_MAX_LENGTH}}$`).test(pin);
}

/*
 * Delay after the n-th consecutive wrong PIN. The first two typos
 * are free; from there the wait grows so guessing 10k combinations
 * on the device takes effectively forever.
 */
export function pinLockDelayMs(fails: number): number {
  if (fails < 3) return 0;
  if (fails === 3) return 30_000;
  if (fails === 4) return 60_000;
  if (fails === 5) return 5 * 60_000;
  return 15 * 60_000;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function derivePinHash(
  pin: string,
  salt: Uint8Array,
  iterations: number,
): Promise<Uint8Array> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Ez az eszköz nem támogatja a PIN-zárat (biztonságos kapcsolat kell hozzá).');
  }
  const key = await subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    key,
    HASH_BYTES * 8,
  );
  return new Uint8Array(bits);
}

export async function createPinRecord(
  pin: string,
  iterations: number = PBKDF2_ITERATIONS,
): Promise<PinRecord> {
  if (!isValidPinFormat(pin)) {
    throw new Error(`A PIN-kód ${PIN_MIN_LENGTH}-${PIN_MAX_LENGTH} számjegy legyen.`);
  }
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await derivePinHash(pin, salt, iterations);
  return {
    v: 1,
    salt: bytesToBase64(salt),
    hash: bytesToBase64(hash),
    iterations,
    length: pin.length,
  };
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function verifyPinAgainstRecord(pin: string, record: PinRecord): Promise<boolean> {
  if (!isValidPinFormat(pin) || pin.length !== record.length) return false;
  const derived = await derivePinHash(pin, base64ToBytes(record.salt), record.iterations);
  return constantTimeEqual(derived, base64ToBytes(record.hash));
}

function local(): Storage | undefined {
  return typeof window !== 'undefined' ? window.localStorage : undefined;
}

function safeGet(key: string): string | null {
  try {
    return local()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string | null): void {
  try {
    if (value === null) local()?.removeItem(key);
    else local()?.setItem(key, value);
  } catch {
    // Private mode / storage full: PIN simply won't persist.
  }
}

export function pinRecord(): PinRecord | null {
  const raw = safeGet(PIN_RECORD_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<PinRecord>;
    if (
      parsed.v !== 1 ||
      typeof parsed.salt !== 'string' ||
      typeof parsed.hash !== 'string' ||
      typeof parsed.iterations !== 'number' ||
      typeof parsed.length !== 'number'
    ) {
      return null;
    }
    return parsed as PinRecord;
  } catch {
    return null;
  }
}

export function pinIsSet(): boolean {
  return pinRecord() !== null;
}

export function pinLength(): number {
  return pinRecord()?.length ?? PIN_MIN_LENGTH;
}

export async function savePin(pin: string): Promise<void> {
  const record = await createPinRecord(pin);
  safeSet(PIN_RECORD_KEY, JSON.stringify(record));
  resetPinAttempts();
}

export function clearPin(): void {
  safeSet(PIN_RECORD_KEY, null);
  resetPinAttempts();
}

function pinAttempts(): PinAttempts {
  const raw = safeGet(PIN_ATTEMPTS_KEY);
  if (!raw) return { fails: 0, lockedUntil: 0 };
  try {
    const parsed = JSON.parse(raw) as Partial<PinAttempts>;
    return {
      fails: typeof parsed.fails === 'number' ? parsed.fails : 0,
      lockedUntil: typeof parsed.lockedUntil === 'number' ? parsed.lockedUntil : 0,
    };
  } catch {
    return { fails: 0, lockedUntil: 0 };
  }
}

/** Milliseconds until PIN entry is allowed again (0 = allowed now). */
export function pinRetryAfterMs(now: number = Date.now()): number {
  return Math.max(0, pinAttempts().lockedUntil - now);
}

export function resetPinAttempts(): void {
  safeSet(PIN_ATTEMPTS_KEY, null);
}

export type PinVerifyResult =
  | { ok: true }
  | { ok: false; retryAfterMs: number };

/*
 * Verify a PIN entry against the stored record, applying and
 * recording the wrong-attempt backoff. Used by the lock screen and
 * by Settings (change/remove PIN), so guessing is throttled in both.
 */
export async function verifyPin(pin: string, now: number = Date.now()): Promise<PinVerifyResult> {
  const retryAfterMs = pinRetryAfterMs(now);
  if (retryAfterMs > 0) return { ok: false, retryAfterMs };

  const record = pinRecord();
  if (!record) return { ok: false, retryAfterMs: 0 };

  if (await verifyPinAgainstRecord(pin, record)) {
    resetPinAttempts();
    return { ok: true };
  }

  const fails = pinAttempts().fails + 1;
  const delay = pinLockDelayMs(fails);
  safeSet(
    PIN_ATTEMPTS_KEY,
    JSON.stringify({ fails, lockedUntil: delay > 0 ? now + delay : 0 } satisfies PinAttempts),
  );
  return { ok: false, retryAfterMs: delay };
}
