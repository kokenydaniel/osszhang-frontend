'use client';

import React, { PropsWithChildren, ReactNode, useCallback, useEffect, useState } from 'react';
import { Loader2, WifiOff } from 'lucide-react';
import { getAuthToken } from '@/helpers/auth-token';
import { LoadableStatus } from '@/utils/loadable-status';
import { isMaintenanceBlockedForUser } from '@/config/platform-feature-flags';
import { syncBudgetCategories } from '@/helpers/session-bootstrap';
import type { UserProfile } from '@/types';
import { useAuthStore } from '@/stores/useAuthStore';
import { useWalletStore } from '@/stores/useWalletStore';
import { Button } from '@/components/ui/button';

interface AuthProviderProps extends PropsWithChildren {
  validateUser?: (user: UserProfile) => boolean;
  loaderComponent?: ReactNode | null;
}

function DefaultAuthLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Betöltés" />
    </div>
  );
}

/*
 * Shown when a stored token exists but the auth check could not reach the
 * backend even after retries. The user is still logged in — this must never
 * look like a logout or bounce to /login. Retrying re-runs the auth check;
 * logging out is offered as an explicit escape hatch only.
 */
function AuthConnectionError({ onRetry, onLogout }: { onRetry: () => void; onLogout: () => void }) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-md border border-destructive/20 bg-destructive/10 text-destructive">
          <WifiOff size={20} aria-hidden />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-base font-semibold text-foreground">Nem érjük el a szervert</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Be vagy jelentkezve, de a kapcsolat most nem működik. Ellenőrizd az internetet, majd
            próbáld újra.
          </p>
        </div>
        <div className="flex flex-col items-center gap-2">
          <Button type="button" onClick={onRetry}>
            Újrapróbálom
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={onLogout}>
            Kijelentkezés
          </Button>
        </div>
      </div>
    </div>
  );
}

type AuthPhase = 'loading' | 'ready' | 'connection-error';

export function AuthProvider({
  children,
  validateUser,
  loaderComponent = <DefaultAuthLoader />,
}: AuthProviderProps) {
  const setAuthToken = useAuthStore((s) => s.setAuthToken);
  const fetchMe = useAuthStore((s) => s.fetchMe);
  const setStatus = useAuthStore((s) => s.setStatus);
  const logout = useAuthStore((s) => s.logout);
  const [phase, setPhase] = useState<AuthPhase>('loading');

  const checkAuth = useCallback(() => {
    const token = getAuthToken();
    setAuthToken(token);

    if (!token) {
      setStatus(LoadableStatus.Loaded);
      setPhase('ready');
      return;
    }

    // Stay on the loader while fetchMe retries transient failures; only a
    // definitive answer (user loaded, or 401 clearing the token) moves on.
    setPhase('loading');
    const result = fetchMe();
    if (!result) {
      setPhase('ready');
      return;
    }

    result.then((user) => {
      if (!user) {
        // Token gone => definitive 401, route guards redirect to /login.
        // Token kept => transient failure, user is still logged in.
        setPhase(getAuthToken() ? 'connection-error' : 'ready');
        return;
      }
      if (isMaintenanceBlockedForUser(user)) {
        if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/maintenance')) {
          window.location.replace('/maintenance');
        }
        setPhase('ready');
        return;
      }
      syncBudgetCategories(user);
      useWalletStore.getState().syncFromUser(user.wallets, user.household?.id);
      if (validateUser && !validateUser(user)) {
        void logout().then(() => setPhase('ready'));
        return;
      }
      setPhase('ready');
    });
  }, [fetchMe, logout, setAuthToken, setStatus, validateUser]);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  if (phase === 'loading') return loaderComponent;
  if (phase === 'connection-error') {
    return (
      <AuthConnectionError
        onRetry={checkAuth}
        onLogout={() => {
          void logout().then(() => setPhase('ready'));
        }}
      />
    );
  }
  return children;
}
