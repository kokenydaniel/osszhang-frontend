import type { ApiClient } from '../api-client';
import { ApiClientNetworkError } from '../api-client';
import { isObject, isValidationErrorApiResponse } from '../type-guards';
import type {
  BankApiResponse,
  BankApiResult,
  BankAspsp,
  BankAuthRedirect,
  BankConnection,
  BankConnectionStatus,
  BankSyncStatus,
} from '@/types/bank';

const CONNECTION_STATUSES: BankConnectionStatus[] = [
  'not_configured',
  'disconnected',
  'connected',
  'expired',
  'error',
];

function toBoolean(value: unknown): boolean {
  return value === true || value === 1 || value === '1';
}

/** Laravel decimals may arrive as strings; accept both, reject garbage. */
function toNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function toStringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

/** Backend responses wrap the payload in `data`; tolerate a bare payload too. */
function unwrapData(response: unknown): Record<string, unknown> | null {
  if (!isObject(response)) return null;
  if (isObject(response.data)) return response.data;
  return response;
}

function parseConnection(
  value: unknown,
  wallet: Record<string, unknown> | null,
): BankConnection | null {
  if (!isObject(value)) return null;
  const bankBalance =
    toNumber(value.bank_balance) ??
    toNumber(value.last_balance_amount) ??
    (wallet ? toNumber(wallet.bank_balance) : null);
  const manualBalance =
    toNumber(value.manual_balance) ??
    (wallet ? toNumber(wallet.manual_balance) : null) ??
    0;
  const manualOverride = toBoolean(value.manual_override);
  return {
    aspspName: toStringOrNull(value.aspsp_name) ?? 'MBH Bank',
    consentValidUntil: toStringOrNull(value.consent_valid_until),
    lastSyncedAt: toStringOrNull(value.last_synced_at),
    bankBalance,
    currency: toStringOrNull(value.currency) ?? toStringOrNull(value.account_currency) ?? 'HUF',
    manualOverride,
    effectiveBalance:
      toNumber(value.effective_balance) ??
      (!manualOverride && bankBalance !== null ? bankBalance : manualBalance),
    manualBalance,
    difference:
      toNumber(value.difference) ??
      (bankBalance !== null ? bankBalance - manualBalance : null),
  };
}

function parseStatus(response: unknown): BankSyncStatus | null {
  const data = unwrapData(response);
  if (!data) return null;
  const rawStatus = data.status === 'not_connected' ? 'disconnected' : data.status;
  const status = CONNECTION_STATUSES.includes(rawStatus as BankConnectionStatus)
    ? (rawStatus as BankConnectionStatus)
    : null;
  if (!status) return null;
  return {
    status,
    configured: 'configured' in data ? toBoolean(data.configured) : status !== 'not_configured',
    redirectUrl: toStringOrNull(data.redirect_url) ?? '',
    setupSteps: Array.isArray(data.setup_steps)
      ? data.setup_steps.filter(
          (step): step is string => typeof step === 'string' && step.trim() !== '',
        )
      : [],
    connection: parseConnection(data.connection, isObject(data.wallet) ? data.wallet : null),
  };
}

function parseAspsps(response: unknown): BankAspsp[] | null {
  const list = isObject(response) && Array.isArray(response.data) ? response.data : null;
  if (!list) return null;
  return list.flatMap((item) => {
    if (!isObject(item)) return [];
    const name = toStringOrNull(item.name);
    if (!name) return [];
    return [{ name, country: toStringOrNull(item.country) ?? 'HU' }];
  });
}

function parseAuthRedirect(response: unknown): BankAuthRedirect | null {
  const data = unwrapData(response);
  const url = data ? toStringOrNull(data.url) : null;
  return url ? { url } : null;
}

function errorMessage(status: string, response: unknown, fallback: string): string {
  if (isValidationErrorApiResponse(response)) {
    const first = Object.values(response.errors)
      .flat()
      .find((message): message is string => typeof message === 'string' && message.trim() !== '');
    if (first) return first;
    return 'Érvénytelen adatok. Ellenőrizd a választást, majd próbáld újra.';
  }
  if (isObject(response) && typeof response.message === 'string' && response.message.trim()) {
    return response.message.trim();
  }
  if (status === '401') return 'A munkamenet lejárt. Jelentkezz be újra, majd próbáld újra.';
  if (status === '403') return 'Nincs jogosultság ehhez a művelethez.';
  if (status === '404') return 'A banki szinkron szolgáltatása jelenleg nem érhető el a szerveren.';
  if (status === '422') return 'Érvénytelen adatok. Ellenőrizd a választást, majd próbáld újra.';
  if (status === '503') return 'A banki szinkron jelenleg nem elérhető a szerveren.';
  if (status === '500') return 'Szerverhiba történt. Próbáld újra később.';
  return fallback;
}

function isSuccessStatus(status: string): boolean {
  return status === '200' || status === '201' || status === '204';
}

function failure<T>(message: string): BankApiResult<T> {
  return { success: false, message };
}

export class BankClient {
  constructor(
    protected apiClient: ApiClient,
    protected baseEndpoint = 'bank',
  ) {}

  private async request<T>(
    run: () => Promise<[string, object | null]>,
    parse: (response: unknown) => T | null,
    fallback: string,
  ): BankApiResponse<T> {
    try {
      const [status, response] = await run();
      if (isSuccessStatus(status)) {
        const parsed = parse(response);
        if (parsed !== null) return [status, { success: true, data: parsed }];
        return [status, failure('A szerver váratlan választ adott. Próbáld újra később.')];
      }
      return [status, failure(errorMessage(status, response, fallback))];
    } catch (err) {
      if (err instanceof ApiClientNetworkError) {
        return ['0', failure('A szerver nem érhető el. Ellenőrizd az internetkapcsolatot, majd próbáld újra.')];
      }
      console.log('err', err);
      return ['500', failure(fallback)];
    }
  }

  private statusRequest(
    run: () => Promise<[string, object | null]>,
    fallback: string,
  ): BankApiResponse<BankSyncStatus> {
    return this.request(run, parseStatus, fallback);
  }

  getStatus(): BankApiResponse<BankSyncStatus> {
    return this.statusRequest(
      () => this.apiClient.getJson(`${this.baseEndpoint}/status`),
      'Nem sikerült betölteni a banki szinkron állapotát.',
    );
  }

  getAspsps(): BankApiResponse<BankAspsp[]> {
    return this.request(
      () => this.apiClient.getJson(`${this.baseEndpoint}/aspsps`),
      parseAspsps,
      'Nem sikerült betölteni a választható bankokat.',
    );
  }

  /** Starts the bank consent flow; the caller redirects to the returned URL. */
  startAuth(aspspName: string): BankApiResponse<BankAuthRedirect> {
    return this.request(
      () => this.apiClient.postJson(`${this.baseEndpoint}/auth`, { aspsp_name: aspspName }),
      parseAuthRedirect,
      'Nem sikerült elindítani a banki összekapcsolást.',
    );
  }

  completeCallback(code: string, state: string): BankApiResponse<BankSyncStatus> {
    return this.statusRequest(
      () => this.apiClient.postJson(`${this.baseEndpoint}/callback`, { code, state }),
      'A banki összekapcsolás befejezése nem sikerült.',
    );
  }

  syncNow(): BankApiResponse<BankSyncStatus> {
    return this.statusRequest(
      () => this.apiClient.postJson(`${this.baseEndpoint}/sync`, {}),
      'A szinkronizálás nem sikerült.',
    );
  }

  setManualOverride(enabled: boolean): BankApiResponse<BankSyncStatus> {
    return this.statusRequest(
      () => this.apiClient.postJson(`${this.baseEndpoint}/manual-override`, { enabled }),
      'A kézi egyenleg kapcsolójának mentése nem sikerült.',
    );
  }

  disconnect(): BankApiResponse<BankSyncStatus> {
    return this.statusRequest(
      () => this.apiClient.deleteJson(`${this.baseEndpoint}/connection`),
      'A banki kapcsolat bontása nem sikerült.',
    );
  }
}
