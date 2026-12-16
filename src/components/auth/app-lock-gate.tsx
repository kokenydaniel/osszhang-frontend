'use client';

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Delete, Loader2, Lock, ScanFace } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { AppLogo } from '@/components/layout/app-logo';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppLockStore } from '@/stores/useAppLockStore';
import { loginWithPasskey, passkeyErrorMessage } from '@/helpers/passkeys';
import {
  appLockMode,
  passkeyOnDevice,
  setPasskeyOnDevice,
  suppressAppLockFor,
} from '@/helpers/app-lock';
import { pinIsSet, pinLength, pinRetryAfterMs, verifyPin } from '@/helpers/pin-lock';
import { resetSessionData } from '@/helpers/reset-session-data';
import { getApiErrorMessage } from '@/lib/api-client';
import type { UserProfile } from '@/types';

/*
 * Lock screen shown instead of the dashboard whenever the app lock
 * is engaged (cold start / return from background). No financial
 * data, names or amounts are rendered here.
 *
 * PIN mode (default once a PIN is set): keypad per the approved
 * preview, verified locally against a salted hash (works offline),
 * Face ID in the keypad's bottom-left corner triggers the existing
 * passkey ceremony, password is the fallback. Until a PIN is set,
 * PIN mode keeps the Face ID lock. Cancelling Face ID or entering a
 * wrong PIN leaves the app locked; wrong PINs are delayed with
 * growing backoff (helpers/pin-lock).
 */
export function AppLockScreen() {
  // Remount per lock episode: fresh keypad/error state, auto-prompt
  // exactly once, no state carried over from the previous unlock.
  const lockEpisode = useAppLockStore((s) => s.lockEpisode);
  return <AppLockScreenInner key={lockEpisode} />;
}

function AppLockScreenInner() {
  const user = useAuthStore((s) => s.user);
  const login = useAuthStore((s) => s.login);
  const setAuthToken = useAuthStore((s) => s.setAuthToken);
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const unlock = useAppLockStore((s) => s.unlock);
  const lockEpisode = useAppLockStore((s) => s.lockEpisode);

  const mode = appLockMode();
  const pinReady = mode === 'pin' && pinIsSet();
  const faceIdAvailable = passkeyOnDevice();
  const dots = pinLength();

  const [busy, setBusy] = useState<'passkey' | 'password' | 'pin' | null>(null);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [entered, setEntered] = useState('');
  const [retryAfterMs, setRetryAfterMs] = useState(() => pinRetryAfterMs());
  const autoPromptedEpisode = useRef<number | null>(null);

  // Tick the wrong-PIN countdown down.
  useEffect(() => {
    if (retryAfterMs <= 0) return;
    const timer = window.setInterval(() => setRetryAfterMs(pinRetryAfterMs()), 500);
    return () => window.clearInterval(timer);
  }, [retryAfterMs > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const unlockWithPasskey = useCallback(async () => {
    setBusy('passkey');
    setError('');
    // The Face ID sheet may flip visibility; don't re-lock mid-ceremony.
    suppressAppLockFor(60_000);
    try {
      const result = await loginWithPasskey();
      const resultUser = result.user as UserProfile;
      setPasskeyOnDevice(true);
      setAuthToken(result.access_token);
      if (user && resultUser.id !== user.id) {
        // A different household member unlocked: treat as account
        // switch, drop the previous session's cached data.
        resetSessionData();
        await fetchMe({ force: true });
      }
      unlock();
    } catch (err) {
      // Cancelled sheet / failure: stay locked, calm message, the
      // keypad/button and password fallback remain available.
      setError(
        passkeyErrorMessage(
          err,
          'A Face ID-s feloldás nem sikerült. Próbáld újra, vagy használd a jelszavad.',
        ),
      );
    } finally {
      setBusy(null);
    }
  }, [fetchMe, setAuthToken, unlock, user]);

  // Face ID mode (or PIN mode before a PIN is set): auto-prompt once
  // per lock episode. PIN mode never auto-prompts — no iOS sheet.
  useEffect(() => {
    if (pinReady || !faceIdAvailable) return;
    if (autoPromptedEpisode.current === lockEpisode) return;
    autoPromptedEpisode.current = lockEpisode;
    const timer = window.setTimeout(() => void unlockWithPasskey(), 350);
    return () => window.clearTimeout(timer);
  }, [faceIdAvailable, lockEpisode, pinReady, unlockWithPasskey]);

  const submitPin = useCallback(
    async (pin: string) => {
      setBusy('pin');
      setError('');
      try {
        const result = await verifyPin(pin);
        if (result.ok) {
          setEntered('');
          unlock();
          return;
        }
        setEntered('');
        setRetryAfterMs(result.retryAfterMs);
        setError(
          result.retryAfterMs > 0
            ? `Hibás PIN-kód. Próbáld újra ${Math.ceil(result.retryAfterMs / 1000)} másodperc múlva.`
            : 'Hibás PIN-kód. Próbáld újra.',
        );
      } catch {
        setEntered('');
        setError('A PIN ellenőrzése nem sikerült. Old fel Face ID-val vagy jelszóval.');
      } finally {
        setBusy(null);
      }
    },
    [unlock],
  );

  const pressDigit = useCallback(
    (digit: string) => {
      if (busy !== null || retryAfterMs > 0 || showPassword) return;
      setError('');
      setEntered((prev) => {
        if (prev.length >= dots) return prev;
        const next = prev + digit;
        if (next.length === dots) void submitPin(next);
        return next;
      });
    },
    [busy, dots, retryAfterMs, showPassword, submitPin],
  );

  const pressDelete = useCallback(() => {
    if (busy !== null || showPassword) return;
    setEntered((prev) => prev.slice(0, -1));
  }, [busy, showPassword]);

  // Physical keyboard on desktop.
  useEffect(() => {
    if (!pinReady) return;
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) pressDigit(e.key);
      else if (e.key === 'Backspace') pressDelete();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pinReady, pressDelete, pressDigit]);

  const unlockWithPassword = async (e: FormEvent) => {
    e.preventDefault();
    setBusy('password');
    setError('');
    try {
      await login({
        username: (username || user?.username || '').trim().toLowerCase(),
        password,
      });
      setPassword('');
      unlock();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Hibás jelszó. Próbáld újra.'));
    } finally {
      setBusy(null);
    }
  };

  const keyClass =
    'flex h-[58px] items-center justify-center rounded-[14px] border border-[#E8EEF6] bg-[#F7F9FC] text-[21px] font-semibold text-[#13233B] transition-colors touch-manipulation hover:bg-[#EEF4FB] active:bg-[#E3EEF9] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1673C4]/40';

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-[max(1.5rem,env(safe-area-inset-top))]">
      <div className="flex w-full max-w-sm flex-col items-center gap-5 text-center">
        <AppLogo />
        <div className="flex h-[52px] w-[52px] items-center justify-center rounded-[14px] bg-[#E3EEF9] text-[#1673C4]">
          <Lock size={26} aria-hidden />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-semibold text-[#13233B]">Összhang zárolva</h1>
          <p className="text-sm leading-relaxed text-[#5A6B84]">
            {pinReady
              ? 'Add meg a PIN-kódodat'
              : mode === 'pin'
                ? faceIdAvailable
                  ? 'A PIN-kód még nincs beállítva, addig Face ID-val oldhatsz fel. A PIN-t a Beállítások → Profil alatt adhatod meg.'
                  : 'A PIN-kód még nincs beállítva, addig jelszóval oldhatsz fel. A PIN-t a Beállítások → Profil alatt adhatod meg.'
                : 'Old fel Face ID-val a folytatáshoz. A pénzügyi adataid addig nem látszanak.'}
          </p>
        </div>

        {error && (
          <p role="alert" className="w-full rounded-[10px] bg-[#FDECEC] px-4 py-3 text-sm text-[#B4232F]">
            {error}
          </p>
        )}

        {pinReady && !showPassword && (
          <>
            <div className="flex justify-center gap-3.5" aria-label={`PIN-kód: ${entered.length} számjegy megadva`}>
              {Array.from({ length: dots }, (_, i) => (
                <span
                  key={i}
                  className={
                    i < entered.length
                      ? 'h-3.5 w-3.5 rounded-full border-2 border-[#1673C4] bg-[#1673C4]'
                      : 'h-3.5 w-3.5 rounded-full border-2 border-[#7FB3E0]'
                  }
                />
              ))}
            </div>
            {retryAfterMs > 0 && (
              <p className="text-sm text-[#5A6B84]" aria-live="polite">
                Újrapróbálható {Math.ceil(retryAfterMs / 1000)} másodperc múlva.
              </p>
            )}
            <div className="grid w-full max-w-[300px] grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  className={keyClass}
                  disabled={busy !== null || retryAfterMs > 0}
                  onClick={() => pressDigit(digit)}
                  aria-label={digit}
                >
                  {digit}
                </button>
              ))}
              {faceIdAvailable ? (
                <button
                  type="button"
                  className={keyClass}
                  disabled={busy !== null}
                  onClick={() => void unlockWithPasskey()}
                  aria-label="Feloldás Face ID-val"
                  title="Feloldás Face ID-val"
                >
                  {busy === 'passkey' ? (
                    <Loader2 size={26} className="animate-spin text-[#1673C4]" aria-hidden />
                  ) : (
                    <ScanFace size={28} strokeWidth={1.8} className="text-[#1673C4]" aria-hidden />
                  )}
                </button>
              ) : (
                <span aria-hidden />
              )}
              <button
                type="button"
                className={keyClass}
                disabled={busy !== null || retryAfterMs > 0}
                onClick={() => pressDigit('0')}
                aria-label="0"
              >
                0
              </button>
              <button
                type="button"
                className={`${keyClass} gap-1 text-[13px] font-medium text-[#125E9F]`}
                disabled={busy !== null || entered.length === 0}
                onClick={pressDelete}
                aria-label="Törlés"
              >
                <Delete size={18} aria-hidden />
                Törlés
              </button>
            </div>
            {busy === 'pin' && (
              <p className="flex items-center gap-2 text-sm text-[#5A6B84]">
                <Loader2 size={14} className="animate-spin" aria-hidden /> PIN ellenőrzése…
              </p>
            )}
          </>
        )}

        {!pinReady && faceIdAvailable && !showPassword && (
          <Button
            type="button"
            className="min-h-12 w-full text-base"
            disabled={busy !== null}
            onClick={() => void unlockWithPasskey()}
          >
            {busy === 'passkey' ? (
              <Loader2 size={18} className="animate-spin" aria-hidden />
            ) : (
              <ScanFace size={18} aria-hidden />
            )}
            {busy === 'passkey' ? 'Várakozás Face ID-ra…' : 'Feloldás Face ID-val'}
          </Button>
        )}

        {!showPassword ? (
          <Button
            type="button"
            variant="ghost"
            className="min-h-11 font-semibold text-[#125E9F]"
            disabled={busy !== null}
            onClick={() => {
              setUsername(user?.username ?? '');
              setShowPassword(true);
            }}
          >
            Belépés jelszóval
          </Button>
        ) : (
          <form onSubmit={unlockWithPassword} className="flex w-full flex-col gap-3 text-left">
            <div className="flex flex-col gap-1.5">
              <FieldLabel htmlFor="app-lock-username">Felhasználónév</FieldLabel>
              <Input
                id="app-lock-username"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <FieldLabel htmlFor="app-lock-password">Jelszó</FieldLabel>
              <Input
                id="app-lock-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>
            <Button type="submit" className="min-h-12 w-full" disabled={busy !== null}>
              {busy === 'password' && <Loader2 size={16} className="animate-spin" aria-hidden />}
              Feloldás jelszóval
            </Button>
            {pinReady && (
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 font-semibold text-[#125E9F]"
                disabled={busy !== null}
                onClick={() => setShowPassword(false)}
              >
                Vissza a PIN-kódhoz
              </Button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
