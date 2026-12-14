'use client';

import { KeyRound, Loader2, LockOpen, ScanFace } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { SegmentedControl } from '@/components/design/SegmentedControl';
import {
  appLockMode,
  setAppLockMode,
  setPasskeyOnDevice,
  type AppLockMode,
} from '@/helpers/app-lock';
import {
  clearPin,
  isValidPinFormat,
  pinIsSet,
  savePin,
  verifyPin,
  PIN_MAX_LENGTH,
  PIN_MIN_LENGTH,
} from '@/helpers/pin-lock';
import { loginWithPasskey, passkeyErrorMessage } from '@/helpers/passkeys';
import { useAuthStore } from '@/stores/useAuthStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { getApiErrorMessage } from '@/lib/api-client';
import type { UserProfile } from '@/types';

/*
 * App-lock mode picker (Settings -> Profile, inside the Face ID /
 * passkey block): PIN-kód / Face ID / kikapcsolva.
 *
 * PIN is set here twice and stored only as a salted hash on this
 * device (helpers/pin-lock) — never plain, never on the server.
 * Until a PIN is set, PIN mode keeps the Face ID lock. Changing or
 * removing the PIN, or switching away from PIN mode, first requires
 * the current PIN, Face ID or the account password, so someone
 * holding the unlocked phone cannot quietly weaken the lock.
 */

type PendingAction =
  | { kind: 'set-first' }
  | { kind: 'mode'; mode: AppLockMode }
  | { kind: 'change' }
  | { kind: 'remove' };

const digitsOnly = (value: string) => value.replace(/\D/g, '').slice(0, PIN_MAX_LENGTH);

export function AppLockBlock({ hasPasskey }: { hasPasskey: boolean }) {
  const { addNotification } = useNotificationStore();
  const user = useAuthStore((s) => s.user);
  const login = useAuthStore((s) => s.login);
  const setAuthToken = useAuthStore((s) => s.setAuthToken);

  const [mode, setMode] = useState<AppLockMode>('faceid');
  const [pinSet, setPinSet] = useState(false);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [step, setStep] = useState<'verify' | 'set'>('verify');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [currentPin, setCurrentPin] = useState('');
  const [password, setPassword] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  useEffect(() => {
    // Mode/PIN live in localStorage; read after mount to avoid an
    // SSR/hydration mismatch on the segmented control.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMode(appLockMode());
    setPinSet(pinIsSet());
  }, []);

  const resetFlow = () => {
    setPending(null);
    setError('');
    setCurrentPin('');
    setPassword('');
    setNewPin('');
    setConfirmPin('');
  };

  const applyMode = (next: AppLockMode) => {
    setAppLockMode(next);
    setMode(next);
    resetFlow();
    addNotification(
      next === 'pin'
        ? 'App-zár: PIN-kód. Minden megnyitáskor a PIN-t kérjük, Face ID a billentyűzet sarkában marad.'
        : next === 'faceid'
          ? 'App-zár: Face ID. Minden megnyitáskor Face ID-t kérünk.'
          : 'App-zár kikapcsolva.',
      'success',
    );
  };

  const selectMode = (next: AppLockMode) => {
    if (next === mode || busy) return;
    setError('');
    if (next === 'pin' && !pinSet) {
      // Mode only becomes PIN after the PIN is actually set; until
      // then the previous (Face ID) lock stays in force.
      setPending({ kind: 'set-first' });
      setStep('set');
      return;
    }
    if (next === 'faceid' && !hasPasskey) {
      addNotification(
        'Face ID-zárhoz előbb regisztrálj passkey-t ezen az eszközön.',
        'error',
      );
      return;
    }
    if (mode === 'pin' && pinSet) {
      // Leaving PIN mode weakens/changes the lock: verify first.
      setPending({ kind: 'mode', mode: next });
      setStep('verify');
      return;
    }
    applyMode(next);
  };

  const proceedAfterVerify = () => {
    if (!pending) return;
    if (pending.kind === 'mode') {
      applyMode(pending.mode);
    } else if (pending.kind === 'remove') {
      clearPin();
      setPinSet(false);
      const next: AppLockMode = hasPasskey ? 'faceid' : 'off';
      setAppLockMode(next);
      setMode(next);
      resetFlow();
      addNotification(
        hasPasskey
          ? 'PIN-kód törölve. Az app-zár mostantól Face ID-val működik.'
          : 'PIN-kód törölve, app-zár kikapcsolva.',
        'success',
      );
    } else if (pending.kind === 'change') {
      setStep('set');
      setError('');
      setCurrentPin('');
      setPassword('');
    }
  };

  const verifyWithCurrentPin = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await verifyPin(currentPin);
      if (result.ok) {
        proceedAfterVerify();
      } else {
        setError(
          result.retryAfterMs > 0
            ? `Hibás PIN-kód. Próbáld újra ${Math.ceil(result.retryAfterMs / 1000)} másodperc múlva, vagy ellenőrizz Face ID-val / jelszóval.`
            : 'Hibás PIN-kód.',
        );
      }
    } catch {
      setError('A PIN ellenőrzése nem sikerült.');
    } finally {
      setBusy(false);
    }
  };

  const verifyWithFaceId = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await loginWithPasskey();
      const resultUser = result.user as UserProfile;
      if (user && resultUser.id !== user.id) {
        setError('Ez a Face ID másik fiókhoz tartozik, azzal nem módosítható a PIN.');
        return;
      }
      setPasskeyOnDevice(true);
      setAuthToken(result.access_token);
      proceedAfterVerify();
    } catch (err) {
      setError(passkeyErrorMessage(err, 'A Face ID-s ellenőrzés nem sikerült.'));
    } finally {
      setBusy(false);
    }
  };

  const verifyWithPassword = async () => {
    if (!user?.username) return;
    setBusy(true);
    setError('');
    try {
      const resultUser = await login({ username: user.username, password });
      if (resultUser && user && resultUser.id !== user.id) {
        setError('Ez a jelszó másik fiókhoz tartozik, azzal nem módosítható a PIN.');
        return;
      }
      setPassword('');
      proceedAfterVerify();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Hibás jelszó.'));
    } finally {
      setBusy(false);
    }
  };

  const submitNewPin = async () => {
    setError('');
    if (!isValidPinFormat(newPin)) {
      setError(`A PIN-kód ${PIN_MIN_LENGTH}-${PIN_MAX_LENGTH} számjegy legyen.`);
      return;
    }
    if (newPin !== confirmPin) {
      setError('A két PIN-kód nem egyezik. Add meg újra mindkettőt.');
      setConfirmPin('');
      return;
    }
    setBusy(true);
    try {
      await savePin(newPin);
      setPinSet(true);
      if (pending?.kind === 'set-first') {
        applyMode('pin');
      } else {
        resetFlow();
        addNotification('PIN-kód módosítva.', 'success');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'A PIN-kód mentése nem sikerült.');
    } finally {
      setBusy(false);
    }
  };

  const pinInputProps = {
    type: 'password',
    inputMode: 'numeric' as const,
    autoComplete: 'off',
    pattern: '[0-9]*',
    maxLength: PIN_MAX_LENGTH,
  };

  return (
    <div className="flex flex-col gap-3 rounded-[10px] border border-[#E6E3F2] bg-white p-4">
      <div>
        <p className="text-sm font-medium text-[#211D33]">App-zár</p>
        <p className="mt-1 text-xs leading-relaxed text-[#6E6A82]">
          Minden megnyitáskor és háttérből visszatéréskor zárunk, mielőtt a pénzügyi adatok
          látszanának. PIN-kóddal nincs iOS „Use Passkey” lap és internet nélkül is feloldható;
          a Face ID ikon a PIN-billentyűzet sarkában marad. A PIN csak ezen az eszközön,
          titkosított lenyomatként tárolódik, a szerverre nem kerül fel.
        </p>
      </div>

      <SegmentedControl<AppLockMode>
        value={mode}
        onChange={selectMode}
        options={[
          { value: 'pin', label: 'PIN-kód', icon: KeyRound },
          { value: 'faceid', label: 'Face ID', icon: ScanFace },
          { value: 'off', label: 'Kikapcsolva', icon: LockOpen },
        ]}
      />

      {mode === 'pin' && !pinSet && !pending && (
        <p className="text-xs leading-relaxed text-[#6E6A82]">
          A PIN-kód még nincs beállítva, addig Face ID-val zárol az app.
        </p>
      )}

      {pinSet && !pending && (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 sm:min-h-9"
            onClick={() => {
              setPending({ kind: 'change' });
              setStep('verify');
              setError('');
            }}
          >
            PIN-kód módosítása
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="min-h-11 text-[#B4232F] sm:min-h-9"
            onClick={() => {
              setPending({ kind: 'remove' });
              setStep('verify');
              setError('');
            }}
          >
            PIN-kód törlése
          </Button>
        </div>
      )}

      {pending && (
        <div className="flex flex-col gap-3 rounded-[10px] bg-[#EFEDFD]/60 p-4">
          <p className="text-sm font-medium text-[#211D33]">
            {step === 'set'
              ? pending.kind === 'set-first'
                ? 'PIN-kód beállítása'
                : 'Új PIN-kód'
              : pending.kind === 'remove'
                ? 'PIN-kód törlése — ellenőrzés'
                : pending.kind === 'change'
                  ? 'PIN-kód módosítása — ellenőrzés'
                  : 'App-zár módosítása — ellenőrzés'}
          </p>

          {error && (
            <p role="alert" className="rounded-[10px] bg-[#FDECEC] px-3 py-2 text-sm text-[#B4232F]">
              {error}
            </p>
          )}

          {step === 'set' ? (
            <>
              <p className="text-xs leading-relaxed text-[#6E6A82]">
                Adj meg egy {PIN_MIN_LENGTH}-{PIN_MAX_LENGTH} számjegyű PIN-kódot kétszer.
                Ezzel oldod fel az appot minden megnyitáskor.
              </p>
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="app-lock-new-pin">PIN-kód</FieldLabel>
                <Input
                  id="app-lock-new-pin"
                  {...pinInputProps}
                  value={newPin}
                  onChange={(e) => setNewPin(digitsOnly(e.target.value))}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="app-lock-confirm-pin">PIN-kód újra</FieldLabel>
                <Input
                  id="app-lock-confirm-pin"
                  {...pinInputProps}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(digitsOnly(e.target.value))}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  className="min-h-11 sm:min-h-9"
                  disabled={busy || !newPin || !confirmPin}
                  onClick={() => void submitNewPin()}
                >
                  {busy && <Loader2 size={14} className="animate-spin" aria-hidden />}
                  PIN-kód mentése
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11 sm:min-h-9"
                  disabled={busy}
                  onClick={resetFlow}
                >
                  Mégse
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="text-xs leading-relaxed text-[#6E6A82]">
                A módosításhoz add meg a jelenlegi PIN-kódot, vagy ellenőrizz Face ID-val /
                jelszóval.
              </p>
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="app-lock-current-pin">Jelenlegi PIN-kód</FieldLabel>
                <div className="flex gap-2">
                  <Input
                    id="app-lock-current-pin"
                    {...pinInputProps}
                    value={currentPin}
                    onChange={(e) => setCurrentPin(digitsOnly(e.target.value))}
                  />
                  <Button
                    type="button"
                    className="min-h-11 shrink-0 sm:min-h-9"
                    disabled={busy || !currentPin}
                    onClick={() => void verifyWithCurrentPin()}
                  >
                    Ellenőrzés
                  </Button>
                </div>
              </div>
              {hasPasskey && (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 sm:min-h-9"
                  disabled={busy}
                  onClick={() => void verifyWithFaceId()}
                >
                  {busy ? (
                    <Loader2 size={14} className="animate-spin" aria-hidden />
                  ) : (
                    <ScanFace size={14} aria-hidden />
                  )}
                  Ellenőrzés Face ID-val
                </Button>
              )}
              <div className="flex flex-col gap-1.5">
                <FieldLabel htmlFor="app-lock-verify-password">Jelszó</FieldLabel>
                <div className="flex gap-2">
                  <Input
                    id="app-lock-verify-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11 shrink-0 sm:min-h-9"
                    disabled={busy || !password}
                    onClick={() => void verifyWithPassword()}
                  >
                    Ellenőrzés
                  </Button>
                </div>
              </div>
              <div>
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11 sm:min-h-9"
                  disabled={busy}
                  onClick={resetFlow}
                >
                  Mégse
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
