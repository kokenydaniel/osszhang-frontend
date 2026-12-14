'use client';

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Lock, ScanFace } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FieldLabel } from '@/components/ui/FieldLabel';
import { AppLogo } from '@/components/layout/app-logo';
import { useAuthStore } from '@/stores/useAuthStore';
import { useAppLockStore } from '@/stores/useAppLockStore';
import { loginWithPasskey, passkeyErrorMessage } from '@/helpers/passkeys';
import { setPasskeyOnDevice, suppressAppLockFor } from '@/helpers/app-lock';
import { resetSessionData } from '@/helpers/reset-session-data';
import { getApiErrorMessage } from '@/lib/api-client';
import type { UserProfile } from '@/types';

/*
 * Lock screen shown instead of the dashboard whenever the app lock
 * is engaged (cold start / return from background). No financial
 * data, names or amounts are rendered here. Unlock is a real,
 * server-verified passkey ceremony (Face ID); cancelling it leaves
 * the app locked. Password login is the fallback.
 */
export function AppLockScreen() {
  const user = useAuthStore((s) => s.user);
  const login = useAuthStore((s) => s.login);
  const setAuthToken = useAuthStore((s) => s.setAuthToken);
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const unlock = useAppLockStore((s) => s.unlock);
  const lockEpisode = useAppLockStore((s) => s.lockEpisode);

  const [busy, setBusy] = useState<'passkey' | 'password' | null>(null);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const autoPromptedEpisode = useRef<number | null>(null);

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
      // button and password fallback remain available.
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

  // Auto-prompt once per lock episode (cold start / resume). If iOS
  // insists on a user gesture the attempt fails quietly into the
  // button below; a cancelled sheet never re-prompts on its own.
  useEffect(() => {
    if (autoPromptedEpisode.current === lockEpisode) return;
    autoPromptedEpisode.current = lockEpisode;
    const timer = window.setTimeout(() => void unlockWithPasskey(), 350);
    return () => window.clearTimeout(timer);
  }, [lockEpisode, unlockWithPasskey]);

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

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-[max(1.5rem,env(safe-area-inset-top))]">
      <div className="flex w-full max-w-sm flex-col items-center gap-5 text-center">
        <AppLogo />
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#EFEDFD] text-[#6D5DF6]">
          <Lock size={26} aria-hidden />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-semibold text-[#211D33]">Az Összhang zárolva van</h1>
          <p className="text-sm leading-relaxed text-[#6E6A82]">
            Old fel Face ID-val a folytatáshoz. A pénzügyi adataid addig nem látszanak.
          </p>
        </div>

        {error && (
          <p role="alert" className="w-full rounded-[10px] bg-[#FDECEC] px-4 py-3 text-sm text-[#B4232F]">
            {error}
          </p>
        )}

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

        {!showPassword ? (
          <Button
            type="button"
            variant="ghost"
            className="min-h-11"
            disabled={busy !== null}
            onClick={() => {
              setUsername(user?.username ?? '');
              setShowPassword(true);
            }}
          >
            Inkább jelszóval oldom fel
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
          </form>
        )}
      </div>
    </div>
  );
}
