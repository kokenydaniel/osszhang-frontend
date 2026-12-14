import {
  browserSupportsWebAuthn,
  platformAuthenticatorIsAvailable,
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import { useSyncExternalStore } from 'react';
import { authClient } from '@/lib/api-client';
import { clearAppLockSuppression, setPasskeyOnDevice, suppressAppLockFor } from '@/helpers/app-lock';

/*
 * Passkey (Face ID / Touch ID) ceremonies.
 *
 * The relying party is the frontend origin (osszhang.vercel.app); the
 * API on fly.dev only issues/verifies challenges. The browser binds the
 * credential to the RP ID, so a passkey created here can never be used
 * on another site, and the private key never leaves the device /
 * iCloud Keychain.
 *
 * iOS notes:
 * - Passkeys need iOS 16+ (iCloud Keychain passkeys) and Face ID /
 *   Touch ID set up. In an installed PWA (Add to Home Screen) WebAuthn
 *   works on modern iOS; on older iOS the PWA may not expose
 *   PublicKeyCredential at all, in which case we simply don't show the
 *   button and password login remains.
 * - A passkey created in Safari for osszhang.vercel.app and one created
 *   in the installed PWA are the same iCloud Keychain credential (same
 *   RP ID), so registering in one place works in the other, and it
 *   syncs to the user's other Apple devices via iCloud Keychain.
 * - Cancelling the Face ID sheet throws NotAllowedError; that is a
 *   normal user choice, not an error to shout about.
 */

export interface PasskeyInfo {
  id: number;
  name: string;
  authenticator: string | null;
  transports: string[];
  last_used_at: string | null;
  created_at: string | null;
}

/** SSR-safe support check for rendering (false on the server). */
export function usePasskeysSupported(): boolean {
  return useSyncExternalStore(
    () => () => undefined,
    () => passkeysSupported(),
    () => false,
  );
}

export function passkeysSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'PublicKeyCredential' in window &&
    browserSupportsWebAuthn()
  );
}

/** True when this device has Face ID / Touch ID / Windows Hello etc. */
export async function platformAuthenticatorAvailable(): Promise<boolean> {
  if (!passkeysSupported()) return false;
  try {
    return await platformAuthenticatorIsAvailable();
  } catch {
    return false;
  }
}

/** Suggest a device name like "iPhone" for a newly registered passkey. */
export function suggestedPasskeyName(): string {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'Mac';
  if (/Android/i.test(ua)) return 'Android';
  if (/Windows/i.test(ua)) return 'Windows';
  return 'Ez az eszköz';
}

function serverErrorMessage(body: object | null, fallback: string): string {
  if (body && typeof body === 'object') {
    const record = body as { message?: unknown; errors?: Record<string, unknown> };
    const first = record.errors ? Object.values(record.errors)[0] : undefined;
    if (Array.isArray(first) && typeof first[0] === 'string') return first[0];
    if (typeof record.message === 'string' && record.message) return record.message;
  }
  return fallback;
}

/** Map WebAuthn DOMExceptions to calm Hungarian messages. */
export function passkeyErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    if (error.name === 'NotAllowedError' || error.name === 'AbortError') {
      return 'A Face ID-s művelet megszakadt. Próbáld újra, vagy lépj be jelszóval.';
    }
    if (error.name === 'InvalidStateError') {
      return 'Ez az eszköz már regisztrálva van passkey-ként.';
    }
    if (error.name === 'NotSupportedError' || error.name === 'SecurityError') {
      return 'Ez az eszköz vagy böngésző nem támogatja a passkey-t. Lépj be jelszóval.';
    }
    // Our own Error messages are already Hungarian and user-facing.
    if (/[áéíóöőúüű]/i.test(error.message)) return error.message;
  }
  return fallback;
}

interface CeremonyOptions<T> {
  options: T;
  ceremony_token: string;
}

async function fetchCeremony<T>(
  request: () => Promise<[string, object | null]>,
  fallback: string,
): Promise<CeremonyOptions<T>> {
  const [status, body] = await request();
  const parsed = body as CeremonyOptions<T> | null;
  if (status !== '200' || !parsed?.options || !parsed?.ceremony_token) {
    throw new Error(serverErrorMessage(body, fallback));
  }
  return parsed;
}

/**
 * Register a passkey for the currently logged-in user on this device.
 * Must be called from a user gesture (button tap) or iOS will refuse.
 */
export async function registerPasskeyOnThisDevice(name: string): Promise<PasskeyInfo> {
  try {
    return await registerPasskeyCeremony(name);
  } finally {
    clearAppLockSuppression();
  }
}

async function registerPasskeyCeremony(name: string): Promise<PasskeyInfo> {
  // Face ID sheet flips visibility; the app lock must not engage mid-flow.
  suppressAppLockFor(120_000);
  const ceremony = await fetchCeremony<PublicKeyCredentialCreationOptionsJSON>(
    () => authClient.passkeyRegistrationOptions(),
    'Nem sikerült elindítani a passkey regisztrációját.',
  );

  const credential = await startRegistration({ optionsJSON: ceremony.options });

  const [status, body] = await authClient.registerPasskey({
    name,
    ceremony_token: ceremony.ceremony_token,
    credential,
  });

  const passkey = (body as { passkey?: PasskeyInfo } | null)?.passkey;
  if (status !== '201' || !passkey) {
    throw new Error(serverErrorMessage(body, 'A passkey regisztrációja nem sikerült.'));
  }
  setPasskeyOnDevice(true);
  return passkey;
}

export interface PasskeyLoginResult {
  access_token: string;
  user: unknown;
}

/**
 * Usernameless login: the authenticator offers the discoverable
 * credential(s) for this site after Face ID. Returns the same payload
 * shape as password login. Must be called from a user gesture.
 */
export async function loginWithPasskey(): Promise<PasskeyLoginResult> {
  try {
    return await loginPasskeyCeremony();
  } finally {
    clearAppLockSuppression();
  }
}

async function loginPasskeyCeremony(): Promise<PasskeyLoginResult> {
  suppressAppLockFor(120_000);
  const ceremony = await fetchCeremony<PublicKeyCredentialRequestOptionsJSON>(
    () => authClient.passkeyLoginOptions(),
    'Nem sikerült elindítani a Face ID-s bejelentkezést.',
  );

  const credential = await startAuthentication({ optionsJSON: ceremony.options });

  const [status, body] = await authClient.passkeyLogin({
    ceremony_token: ceremony.ceremony_token,
    credential,
  });

  const result = body as PasskeyLoginResult | null;
  if (status !== '200' || !result?.access_token || !result?.user) {
    throw new Error(
      serverErrorMessage(
        body,
        'A Face ID-s bejelentkezés nem sikerült. Próbáld újra, vagy lépj be jelszóval.',
      ),
    );
  }
  setPasskeyOnDevice(true);
  return result;
}

export async function listPasskeys(): Promise<PasskeyInfo[]> {
  const [status, body] = await authClient.listPasskeys();
  if (status !== '200') {
    throw new Error(serverErrorMessage(body, 'Nem sikerült betölteni a passkey-eket.'));
  }
  return ((body as { passkeys?: PasskeyInfo[] } | null)?.passkeys ?? []) as PasskeyInfo[];
}

export async function deletePasskey(id: number): Promise<void> {
  const [status, body] = await authClient.deletePasskey(id);
  if (status !== '200') {
    throw new Error(serverErrorMessage(body, 'Nem sikerült törölni a passkey-t.'));
  }
}
