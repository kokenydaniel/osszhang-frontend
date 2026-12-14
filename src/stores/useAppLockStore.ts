import { create } from 'zustand';
import {
  appLockMode,
  appLockSuppressed,
  passkeyOnDevice,
  shouldAppLock,
} from '@/helpers/app-lock';
import { pinIsSet } from '@/helpers/pin-lock';
import { getAuthToken } from '@/helpers/auth-token';

/*
 * App-lock state. Starts locked on cold start when a session token
 * exists and the chosen lock mode (PIN / Face ID) requires it (the gate only
 * renders the lock screen once the signed-in user is known, so a
 * dead token still lands on /login). `lockEpisode` increments on
 * every lock so the lock screen can auto-prompt exactly once per
 * episode and never loop after a cancelled Face ID sheet.
 */
interface AppLockState {
  locked: boolean;
  lockEpisode: number;
  lock: () => void;
  unlock: () => void;
  /** Lock if policy says so for the current path; returns locked. */
  lockIfNeeded: (pathname: string, signedIn: boolean) => boolean;
}

function initialLocked(): boolean {
  if (typeof window === 'undefined') return false;
  return shouldAppLock({
    mode: appLockMode(),
    pinSet: pinIsSet(),
    passkeyOnDevice: passkeyOnDevice(),
    signedIn: Boolean(getAuthToken()),
    pathname: window.location.pathname,
    suppressed: appLockSuppressed(),
  });
}

export const useAppLockStore = create<AppLockState>((set, get) => ({
  locked: initialLocked(),
  lockEpisode: 0,

  lock: () => {
    if (get().locked) return;
    set((s) => ({ locked: true, lockEpisode: s.lockEpisode + 1 }));
  },

  unlock: () => {
    if (!get().locked) return;
    set({ locked: false });
  },

  lockIfNeeded: (pathname, signedIn) => {
    const needed = shouldAppLock({
      mode: appLockMode(),
      pinSet: pinIsSet(),
      passkeyOnDevice: passkeyOnDevice(),
      signedIn,
      pathname,
      suppressed: appLockSuppressed(),
    });
    if (needed) get().lock();
    return get().locked;
  },
}));
