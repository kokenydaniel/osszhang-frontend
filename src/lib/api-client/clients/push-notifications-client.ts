import type { ApiClient } from '../api-client';
import { ApiClientNetworkError } from '../api-client';
import { isObject, isValidationErrorApiResponse } from '../type-guards';
import type {
  PushNotificationConfig,
  PushNotificationPreferences,
  PushNotificationSubscriptionState,
  PushNotificationTestResult,
  PushNotificationsApiResponse,
  PushNotificationsApiResult,
  PushSubscriptionPayload,
} from '@/types/push-notifications';

const DEFAULT_PREFERENCES: PushNotificationPreferences = {
  enabled: false,
  budget: false,
  utilities: false,
  meters: false,
  debts: false,
  insurance: false,
};

function toBoolean(value: unknown): boolean {
  return value === true || value === 1 || value === '1';
}

function toCount(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return Math.floor(value);
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed >= 0) return Math.floor(parsed);
  }
  return null;
}

function parsePreferences(value: unknown): PushNotificationPreferences | null {
  if (!isObject(value)) return null;
  return {
    enabled: toBoolean(value.enabled),
    budget: toBoolean(value.budget),
    utilities: toBoolean(value.utilities),
    meters: toBoolean(value.meters),
    debts: toBoolean(value.debts),
    insurance: toBoolean(value.insurance),
  };
}

/** Backend responses may wrap the payload in `data` or return it directly. */
function unwrapData(response: unknown): Record<string, unknown> | null {
  if (!isObject(response)) return null;
  if (isObject(response.data)) return response.data;
  return response;
}

function parseConfig(response: unknown): PushNotificationConfig | null {
  const data = unwrapData(response);
  if (!data) return null;

  const vapidPublicKey =
    typeof data.vapid_public_key === 'string' && data.vapid_public_key.trim()
      ? data.vapid_public_key.trim()
      : typeof data.vapidPublicKey === 'string' && data.vapidPublicKey.trim()
        ? data.vapidPublicKey.trim()
        : null;

  return {
    configured: 'configured' in data ? toBoolean(data.configured) : vapidPublicKey !== null,
    vapidPublicKey,
    preferences: parsePreferences(data.preferences) ?? { ...DEFAULT_PREFERENCES },
    subscriptionCount:
      toCount(data.subscription_count) ?? toCount(data.subscriptionCount) ?? 0,
  };
}

function parseSubscriptionState(
  response: unknown,
): PushNotificationSubscriptionState | null {
  const data = unwrapData(response);
  if (!data) return null;

  const preferences =
    parsePreferences(data.preferences) ??
    ('enabled' in data ? parsePreferences(data) : null);
  if (!preferences) return null;

  return {
    preferences,
    subscriptionCount: toCount(data.subscription_count) ?? toCount(data.subscriptionCount),
  };
}

function parsePreferencesResponse(
  response: unknown,
): PushNotificationPreferences | null {
  const data = unwrapData(response);
  if (!data) return null;
  return parsePreferences(data.preferences) ?? parsePreferences(data);
}

function parseTestResult(response: unknown): PushNotificationTestResult {
  const data = unwrapData(response);
  const topLevelMessage =
    isObject(response) && typeof response.message === 'string' && response.message.trim()
      ? response.message.trim()
      : null;
  const dataMessage =
    data && typeof data.message === 'string' && data.message.trim()
      ? data.message.trim()
      : null;

  return {
    sent: data ? toCount(data.sent) : null,
    failed: data ? toCount(data.failed) : null,
    message: dataMessage ?? topLevelMessage,
  };
}

function errorMessage(status: string, response: unknown, fallback: string): string {
  if (isValidationErrorApiResponse(response)) {
    const first = Object.values(response.errors)
      .flat()
      .find((message): message is string => typeof message === 'string' && message.trim() !== '');
    if (first) return first;
    return 'Érvénytelen adatok. Ellenőrizd a beállításokat, majd próbáld újra.';
  }

  if (isObject(response) && typeof response.message === 'string' && response.message.trim()) {
    return response.message.trim();
  }

  if (status === '401') return 'A munkamenet lejárt. Jelentkezz be újra, majd próbáld újra.';
  if (status === '403') return 'Nincs jogosultság ehhez a művelethez.';
  if (status === '404') return 'A push értesítések szolgáltatása jelenleg nem érhető el a szerveren.';
  if (status === '422') return 'Érvénytelen adatok. Ellenőrizd a beállításokat, majd próbáld újra.';
  if (status === '503') return 'A push értesítések jelenleg nem elérhetők a szerveren.';
  if (status === '500') return 'Szerverhiba történt. Próbáld újra később.';
  return fallback;
}

function isSuccessStatus(status: string): boolean {
  return status === '200' || status === '201' || status === '204';
}

function failure<T>(message: string): PushNotificationsApiResult<T> {
  return { success: false, message };
}

export class PushNotificationsClient {
  constructor(
    protected apiClient: ApiClient,
    protected baseEndpoint = 'push-notifications',
  ) {}

  async getConfig(): PushNotificationsApiResponse<PushNotificationConfig> {
    try {
      const [status, response] = await this.apiClient.getJson(`${this.baseEndpoint}/config`);
      if (isSuccessStatus(status)) {
        const config = parseConfig(response);
        if (config) return [status, { success: true, data: config }];
        return [status, failure('A szerver váratlan választ adott. Próbáld újra később.')];
      }
      return [
        status,
        failure(errorMessage(status, response, 'Nem sikerült betölteni az értesítési beállításokat.')),
      ];
    } catch (err) {
      if (err instanceof ApiClientNetworkError) {
        return ['0', failure('A szerver nem érhető el. Ellenőrizd az internetkapcsolatot, majd próbáld újra.')];
      }
      console.log('err', err);
      return ['500', failure('Nem sikerült betölteni az értesítési beállításokat.')];
    }
  }

  async updatePreferences(
    preferences: PushNotificationPreferences,
  ): PushNotificationsApiResponse<PushNotificationPreferences> {
    try {
      const [status, response] = await this.apiClient.putJson(
        `${this.baseEndpoint}/preferences`,
        preferences,
      );
      if (isSuccessStatus(status)) {
        const parsed = parsePreferencesResponse(response);
        // A 204/empty body still means the save succeeded; echo what we sent.
        return [status, { success: true, data: parsed ?? preferences }];
      }
      return [
        status,
        failure(errorMessage(status, response, 'Nem sikerült menteni az értesítési beállításokat.')),
      ];
    } catch (err) {
      console.log('err', err);
      return ['500', failure('Nem sikerült menteni az értesítési beállításokat.')];
    }
  }

  async createSubscription(
    payload: PushSubscriptionPayload,
  ): PushNotificationsApiResponse<PushNotificationSubscriptionState> {
    try {
      const [status, response] = await this.apiClient.postJson(
        `${this.baseEndpoint}/subscriptions`,
        payload,
      );
      if (isSuccessStatus(status)) {
        const state = parseSubscriptionState(response);
        if (state) return [status, { success: true, data: state }];
        return [status, failure('A szerver váratlan választ adott. Próbáld újra később.')];
      }
      return [
        status,
        failure(errorMessage(status, response, 'Nem sikerült regisztrálni ezt az eszközt az értesítésekhez.')),
      ];
    } catch (err) {
      if (err instanceof ApiClientNetworkError) {
        return ['0', failure('A szerver nem érhető el. Ellenőrizd az internetkapcsolatot, majd próbáld újra.')];
      }
      console.log('err', err);
      return ['500', failure('Nem sikerült regisztrálni ezt az eszközt az értesítésekhez.')];
    }
  }

  async deleteSubscription(
    endpoint: string,
  ): PushNotificationsApiResponse<PushNotificationSubscriptionState> {
    try {
      const [status, response] = await this.apiClient.deleteJson(
        `${this.baseEndpoint}/subscriptions`,
        { endpoint },
      );
      if (isSuccessStatus(status)) {
        const state = parseSubscriptionState(response);
        if (state) return [status, { success: true, data: state }];
        // Empty body on success: preferences/count unknown, caller refetches.
        return [
          status,
          {
            success: true,
            data: { preferences: { ...DEFAULT_PREFERENCES }, subscriptionCount: null },
          },
        ];
      }
      return [
        status,
        failure(errorMessage(status, response, 'Nem sikerült leiratkoztatni ezt az eszközt.')),
      ];
    } catch (err) {
      console.log('err', err);
      return ['500', failure('Nem sikerült leiratkoztatni ezt az eszközt.')];
    }
  }

  async sendTest(): PushNotificationsApiResponse<PushNotificationTestResult> {
    try {
      const [status, response] = await this.apiClient.postJson(`${this.baseEndpoint}/test`, {});
      if (isSuccessStatus(status)) {
        return [status, { success: true, data: parseTestResult(response) }];
      }
      return [
        status,
        failure(errorMessage(status, response, 'Nem sikerült elküldeni a tesztértesítést.')),
      ];
    } catch (err) {
      if (err instanceof ApiClientNetworkError) {
        return ['0', failure('A szerver nem érhető el. Ellenőrizd az internetkapcsolatot, majd próbáld újra.')];
      }
      console.log('err', err);
      return ['500', failure('Nem sikerült elküldeni a tesztértesítést.')];
    }
  }
}
