import { create } from 'zustand';
import { StatusCodes } from '@/types/api';
import { UserProfile, RawApiUser, type HouseholdProfile } from '@/types';
import {
  authClient,
  getApiErrorMessage,
  householdClient,
  walletClient,
  ApiClientError,
  isValidationErrorApiResponse,
  isGeneralErrorApiResponse,
} from '@/lib/api-client';
import { isTimeoutError } from '@/lib/api-client/abortError';
import { isMaintenanceBlockedForUser } from '@/config/platform-feature-flags';
import { isMaintenanceModeResponse, redirectToMaintenanceIfNeeded } from '@/lib/api-client/response';
import { getAuthToken, removeAuthToken, setAuthToken as persistAuthToken } from '@/helpers/auth-token';
import { LoadableStatus } from '@/utils/loadable-status';
import { resetSessionData } from '@/helpers/reset-session-data';
import { syncBudgetCategories } from '@/helpers/session-bootstrap';
import { useNotificationStore } from './useNotificationStore';
import { unwrapApiData } from '@/utils/unwrap-api-data';
import { loginWithPasskey as runPasskeyLogin } from '@/helpers/passkeys';
import { parseRegisterOutcome } from '@/utils/security';

import { useWalletStore } from './useWalletStore';

let fetchUserPromise: Promise<UserProfile | null> | null = null;
// Bumped on every fetchMe run so a superseded (forced) run can no longer
// overwrite state — or clear a newer token — when it eventually settles.
let fetchUserGeneration = 0;

// Backoff between /me attempts on transient failures (network error, 5xx,
// 429, ...). Covers e.g. a Fly.io cold start during a Safari page refresh.
const FETCH_ME_RETRY_DELAYS_MS = [1000, 2000, 4000] as const;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface AuthState {
  status: LoadableStatus;
  loginStatus: LoadableStatus;
  authToken: string | null;
  user: UserProfile | null;
  invitations: { id: number; email: string; permissions: string[]; status: string }[];
  aiDashboardAdvice: string | null;
  lastAiFingerprint: string | null;

  setAuthToken: (token: string | null) => void;
  setStatus: (status: LoadableStatus) => void;
  fetchMe: (options?: { force?: boolean }) => Promise<UserProfile | null> | null;
  refreshSessionQuiet: () => Promise<void>;
  login: (credentials: { username: string; password?: string }) => Promise<UserProfile | null>;
  loginWithPasskey: () => Promise<UserProfile | null>;
  register: (data: {
    username?: string;
    email?: string;
    password?: string;
    password_confirmation?: string;
    first_name?: string;
    last_name?: string;
    household_name?: string;
  }) => Promise<
    | { status: 'waitlisted'; message: string }
    | { status: 'registered'; user: UserProfile }
  >;
  acceptInvitation: (
    token: string,
    data: {
      first_name: string;
      last_name: string;
      email: string;
      password: string;
      password_confirmation: string;
    },
  ) => Promise<UserProfile | null>;
  updateUser: (u: Partial<UserProfile> & { current_password?: string }) => Promise<void>;
  patchHousehold: (household: Partial<HouseholdProfile>) => void;
  setAiDashboardAdvice: (advice: string, fingerprint: string) => void;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  status: LoadableStatus.Unloaded,
  loginStatus: LoadableStatus.Unloaded,
  authToken: null,
  user: null,
  invitations: [],
  aiDashboardAdvice: null,
  lastAiFingerprint: null,

  setAuthToken: (token) => {
    if (token) {
      persistAuthToken(token);
    } else {
      removeAuthToken();
    }
    set({ authToken: token });
  },

  setStatus: (status) => set({ status }),

  fetchMe: (options) => {
    if (!options?.force && fetchUserPromise) {
      return fetchUserPromise;
    }

    const token = get().authToken ?? getAuthToken();
    if (!token) {
      set({ user: null, status: LoadableStatus.Loaded });
      return null;
    }

    // Keep showing the loading state (never the login page) until the auth
    // check definitively resolves. If a user is already loaded, keep them
    // on screen during a background refresh.
    if (!get().user) {
      set({ status: LoadableStatus.Loading });
    }

    const generation = ++fetchUserGeneration;
    // A run may only touch state while it is the latest one and the stored
    // token is still the one it started with (no logout/login/impersonation
    // happened in between).
    const isCurrent = () => generation === fetchUserGeneration && getAuthToken() === token;

    fetchUserPromise = (async (): Promise<UserProfile | null> => {
      for (let attempt = 0; ; attempt++) {
        try {
          const res = await authClient.me();
          if (!isCurrent()) return get().user;

          if (isMaintenanceModeResponse(res[0], res[1])) {
            set({ status: LoadableStatus.Loaded });
            redirectToMaintenanceIfNeeded(res[0], res[1]);
            return get().user;
          }

          if (res[0] === StatusCodes.Http200) {
            const user = res[1] as UserProfile;
            set({ user, authToken: token, status: LoadableStatus.Loaded });
            useWalletStore.getState().syncFromUser(user.wallets, user.household?.id);
            return user;
          }

          if (res[0] === StatusCodes.Http401) {
            // The only definitive "this token is no longer valid" answer:
            // clear it and let the route guards send the user to /login.
            removeAuthToken();
            set({ user: null, authToken: null, status: LoadableStatus.Loaded });
            return null;
          }

          // Any other HTTP status (5xx, 429, 403, ...) is treated as
          // transient: keep the token and retry below.
          console.warn(`[useAuthStore] fetchMe got HTTP ${res[0]}, will retry`);
        } catch (error: unknown) {
          if (!isCurrent()) return get().user;
          if (error instanceof ApiClientError && isMaintenanceModeResponse(error.status as number, error.data)) {
            set({ status: LoadableStatus.Loaded });
            redirectToMaintenanceIfNeeded(error.status as number, error.data);
            return get().user;
          }
          // Network error / timeout / aborted request: transient, retry.
          console.warn('[useAuthStore] fetchMe network failure, will retry', error);
        }

        if (attempt >= FETCH_ME_RETRY_DELAYS_MS.length) break;
        await sleep(FETCH_ME_RETRY_DELAYS_MS[attempt]);
        if (!isCurrent()) return get().user;
      }

      // Retries exhausted on transient failures. The token is KEPT: the
      // user is still logged in, the backend is just unreachable right now.
      // AuthProvider shows a retry screen in this state instead of /login;
      // a mid-session refresh simply keeps the already-loaded user.
      if (isCurrent()) {
        set({ status: get().user ? LoadableStatus.Loaded : LoadableStatus.Error });
      }
      return get().user;
    })().finally(() => {
      if (generation === fetchUserGeneration) {
        fetchUserPromise = null;
      }
    });

    return fetchUserPromise;
  },

  refreshSessionQuiet: async () => {
    if (isMaintenanceBlockedForUser(get().user)) return;

    const token = get().authToken ?? getAuthToken();
    if (!token) return;

    try {
      const res = await authClient.me();
      if (isMaintenanceModeResponse(res[0], res[1])) {
        redirectToMaintenanceIfNeeded(res[0], res[1]);
        return;
      }
      if (res[0] === StatusCodes.Http401) {
        // Definitive: the token is no longer valid. Clear it; the route
        // guards will redirect to /login. Transient failures below must
        // never do this.
        if (getAuthToken() === token) {
          removeAuthToken();
          set({ user: null, authToken: null, status: LoadableStatus.Loaded });
        }
        return;
      }
      if (res[0] !== StatusCodes.Http200) return;
      const user = res[1] as UserProfile;
      const prev = get().user;

      const announcementId = user.system_announcement?.id ?? null;
      const prevAnnouncementId = prev?.system_announcement?.id ?? null;
      const pendingUpdateId = user.pending_product_update?.id ?? null;
      const prevPendingUpdateId = prev?.pending_product_update?.id ?? null;
      const flagsChanged =
        JSON.stringify(user.platform_feature_flags ?? null) !==
        JSON.stringify(prev?.platform_feature_flags ?? null);
      const walletsChanged =
        JSON.stringify(user.wallets?.map((w) => w.id) ?? []) !==
        JSON.stringify(prev?.wallets?.map((w) => w.id) ?? []);

      if (
        prev &&
        prev.id === user.id &&
        announcementId === prevAnnouncementId &&
        pendingUpdateId === prevPendingUpdateId &&
        !flagsChanged &&
        !walletsChanged
      ) {
        return;
      }

      set({ user });
      useWalletStore.getState().syncFromUser(user.wallets, user.household?.id);
    } catch (error: unknown) {
      if (error instanceof ApiClientError && isMaintenanceModeResponse(error.status as number, error.data)) {
        redirectToMaintenanceIfNeeded(error.status as number, error.data);
        return;
      }
      if (isTimeoutError(error)) {
        return;
      }
      console.error('[useAuthStore] refreshSessionQuiet failed', error);
    }
  },

  login: async (credentials) => {
    fetchUserPromise = null;
    resetSessionData();
    set({
      loginStatus: LoadableStatus.Loading,
      user: null,
      authToken: null,
      status: LoadableStatus.Loading,
    });

    try {
      const res = await authClient.login(credentials);
      if (!res || (res[0] !== StatusCodes.Http200 && res[0] !== StatusCodes.Http201)) {
        const body = res?.[1];
        if (body && isValidationErrorApiResponse(body)) {
          const first = Object.values(body.errors)[0]?.[0];
          throw new ApiClientError(first ?? 'Érvénytelen bejelentkezési adatok.', Number(res[0]), body);
        }
        if (body && isGeneralErrorApiResponse(body)) {
          throw new ApiClientError(body.message, Number(res?.[0] ?? 500), body);
        }
        throw new ApiClientError('A bejelentkezés sikertelen. Próbáld újra később.', Number(res?.[0] ?? 500), body);
      }
      const token = res[1].access_token;
      get().setAuthToken(token);
      const user = res[1].user as UserProfile;
      set({ user, loginStatus: LoadableStatus.Loaded, status: LoadableStatus.Loaded });
      if (!isMaintenanceBlockedForUser(user)) {
        syncBudgetCategories(user);
        useWalletStore.getState().syncFromUser(user.wallets, user.household?.id);
      }
      return user;
    } catch (e) {
      console.error('Login failed', e);
      removeAuthToken();
      set({
        loginStatus: LoadableStatus.Error,
        user: null,
        authToken: null,
        status: LoadableStatus.Loaded,
      });
      throw e;
    }
  },

  // Face ID / passkey login. Same session handling as password login;
  // on any failure the password form stays usable (never lock-out).
  loginWithPasskey: async () => {
    fetchUserPromise = null;
    resetSessionData();
    set({
      loginStatus: LoadableStatus.Loading,
      user: null,
      authToken: null,
      status: LoadableStatus.Loading,
    });

    try {
      const res = await runPasskeyLogin();
      get().setAuthToken(res.access_token);
      const user = res.user as UserProfile;
      set({ user, loginStatus: LoadableStatus.Loaded, status: LoadableStatus.Loaded });
      if (!isMaintenanceBlockedForUser(user)) {
        syncBudgetCategories(user);
        useWalletStore.getState().syncFromUser(user.wallets, user.household?.id);
      }
      return user;
    } catch (e) {
      console.error('Passkey login failed', e);
      removeAuthToken();
      set({
        loginStatus: LoadableStatus.Error,
        user: null,
        authToken: null,
        status: LoadableStatus.Loaded,
      });
      throw e;
    }
  },

  register: async (data) => {
    fetchUserPromise = null;
    removeAuthToken();
    resetSessionData();
    set({
      loginStatus: LoadableStatus.Loading,
      user: null,
      authToken: null,
      status: LoadableStatus.Loading,
    });

    try {
      const [status, body] = await authClient.register(data);
      if (isMaintenanceModeResponse(status, body)) {
        redirectToMaintenanceIfNeeded(status, body);
        throw new Error('Karbantartás alatt. Próbáld újra később.');
      }
      const outcome = parseRegisterOutcome(status, body);
      if (outcome.kind === 'waitlisted') {
        // Waitlist application accepted: no token, no auto-login. The
        // account only becomes usable after platform-admin approval.
        removeAuthToken();
        set({
          loginStatus: LoadableStatus.Loaded,
          user: null,
          authToken: null,
          status: LoadableStatus.Loaded,
        });
        return { status: 'waitlisted', message: outcome.message };
      }
      if (outcome.kind === 'error') {
        throw new ApiClientError(outcome.message, Number(status), body);
      }
      get().setAuthToken(outcome.token);
      const user = outcome.user as unknown as UserProfile;
      set({ user, loginStatus: LoadableStatus.Loaded, status: LoadableStatus.Loaded });
      if (!isMaintenanceBlockedForUser(user)) {
        syncBudgetCategories(user);
        useWalletStore.getState().syncFromUser(user.wallets, user.household?.id);
      }
      return { status: 'registered', user };
    } catch (e) {
      removeAuthToken();
      set({
        loginStatus: LoadableStatus.Error,
        user: null,
        authToken: null,
        status: LoadableStatus.Loaded,
      });
      throw getApiErrorMessage(e, 'Hiba történt a jelentkezés során.');
    }
  },

  // Accepting an invitation creates the account and logs straight in
  // (unlike the waitlist registration); the role comes from the invitation.
  acceptInvitation: async (token, data) => {
    fetchUserPromise = null;
    removeAuthToken();
    resetSessionData();
    set({
      loginStatus: LoadableStatus.Loading,
      user: null,
      authToken: null,
      status: LoadableStatus.Loading,
    });

    try {
      const [status, body] = await authClient.acceptInvitation(token, data);
      const entity =
        body && typeof body === 'object'
          ? ((body as { data?: unknown }).data ?? body)
          : null;
      const payload =
        entity && typeof entity === 'object'
          ? (entity as { access_token?: string; user?: UserProfile })
          : null;
      if (
        (status !== StatusCodes.Http200 && status !== StatusCodes.Http201) ||
        !payload?.access_token ||
        !payload.user
      ) {
        if (body && isValidationErrorApiResponse(body)) {
          const first = Object.values(body.errors)[0]?.[0];
          throw new ApiClientError(first ?? 'Érvénytelen adatok.', Number(status), body);
        }
        if (body && isGeneralErrorApiResponse(body)) {
          throw new ApiClientError(body.message, Number(status), body);
        }
        throw new ApiClientError(
          'A meghívó elfogadása nem sikerült. Lehet, hogy lejárt vagy már felhasználták.',
          Number(status),
          body,
        );
      }
      get().setAuthToken(payload.access_token);
      const user = payload.user;
      set({ user, loginStatus: LoadableStatus.Loaded, status: LoadableStatus.Loaded });
      if (!isMaintenanceBlockedForUser(user)) {
        syncBudgetCategories(user);
        useWalletStore.getState().syncFromUser(user.wallets, user.household?.id);
      }
      return user;
    } catch (e) {
      removeAuthToken();
      set({
        loginStatus: LoadableStatus.Error,
        user: null,
        authToken: null,
        status: LoadableStatus.Loaded,
      });
      throw e;
    }
  },

  patchHousehold: (household) => {
    const user = get().user;
    if (!user?.household) return;
    set({
      user: {
        ...user,
        household: { ...user.household, ...household },
      },
    });
  },

  updateUser: async (u) => {
    const currentUser = get().user;
    if (currentUser) {
      const payload: Record<string, string | undefined> = {};
      if (u.first_name !== undefined) payload.firstName = u.first_name;
      if (u.last_name !== undefined) payload.lastName = u.last_name;
      if (u.email !== undefined && u.email !== null) payload.email = u.email;
      if (u.current_password !== undefined) payload.current_password = u.current_password;
      const pw = u as { password?: string; password_confirmation?: string };
      if (pw.password !== undefined) {
        payload.password = pw.password;
        payload.password_confirmation = pw.password_confirmation;
      }

      const [status, body] = await authClient.updateProfile(payload);
      if (status !== StatusCodes.Http200 || !body) {
        if (body && isValidationErrorApiResponse(body)) {
          const first = Object.values(body.errors)[0]?.[0];
          throw new ApiClientError(first ?? 'Érvénytelen adatok.', Number(status), body);
        }
        if (body && isGeneralErrorApiResponse(body)) {
          throw new ApiClientError(body.message, Number(status), body);
        }
        throw new ApiClientError('A mentés nem sikerült.', Number(status), body);
      }
      const entity = ((body as { data?: unknown }).data ?? body) as UserProfile & {
        firstName?: string;
        lastName?: string;
      };
      const profile = entity;
      set({
        user: {
          ...currentUser,
          first_name: profile.first_name ?? profile.firstName ?? currentUser.first_name,
          last_name: profile.last_name ?? profile.lastName ?? currentUser.last_name,
          email: profile.email !== undefined ? profile.email : currentUser.email,
          must_change_password:
            profile.must_change_password !== undefined
              ? Boolean(profile.must_change_password)
              : pw.password !== undefined
                ? false
                : currentUser.must_change_password,
        },
      });
    }
  },

  setAiDashboardAdvice: (advice, fingerprint) =>
    set({ aiDashboardAdvice: advice, lastAiFingerprint: fingerprint }),

  logout: async () => {
    fetchUserPromise = null;
    try {
      await authClient.logout();
    } catch (e) {
      console.error('Logout API failed', e);
    } finally {
      removeAuthToken();
      resetSessionData();
      set({
        user: null,
        authToken: null,
        status: LoadableStatus.Loaded,
        loginStatus: LoadableStatus.Unloaded,
        aiDashboardAdvice: null,
        lastAiFingerprint: null,
      });
    }
  },
}));
