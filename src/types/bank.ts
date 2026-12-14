/**
 * MBH bank sync via Enable Banking (open banking, read-only consent).
 *
 * Backend contract (all payloads wrapped in `{ data: ... }`):
 * - GET    /bank/status          -> BankSyncStatus
 * - GET    /bank/aspsps          -> BankAspsp[] (MBH predecessors)
 * - POST   /bank/auth            { aspsp_name } -> { url }
 * - POST   /bank/callback        { code, state } -> BankSyncStatus
 * - POST   /bank/sync            -> BankSyncStatus
 * - POST   /bank/manual-override { enabled } -> BankSyncStatus
 * - DELETE /bank/connection      -> BankSyncStatus
 */

export type BankConnectionStatus =
  | 'not_configured'
  | 'disconnected'
  | 'connected'
  | 'expired'
  | 'error';

export interface BankConnection {
  /** Enable Banking ASPSP name, e.g. the MBH predecessor the account was opened at. */
  aspspName: string;
  /** ISO timestamp when the consent expires; null when unknown. */
  consentValidUntil: string | null;
  /** ISO timestamp of the last successful balance sync; null if never synced. */
  lastSyncedAt: string | null;
  /** Balance reported by the bank; null until the first successful sync. */
  bankBalance: number | null;
  currency: string;
  /** When true, the manually entered balance wins over the bank balance. */
  manualOverride: boolean;
  /** Balance the app should use right now (bank or manual, per override). */
  effectiveBalance: number;
  /** Manually entered balance stored on the wallet. */
  manualBalance: number;
  /** bankBalance - manualBalance; null when the bank balance is unknown. */
  difference: number | null;
}

export interface BankSyncStatus {
  status: BankConnectionStatus;
  /** True when the Enable Banking app credentials are configured on the server. */
  configured: boolean;
  /** Redirect URL registered in the Enable Banking app (bank callback). */
  redirectUrl: string;
  /** Server-provided setup instructions, shown when not configured. */
  setupSteps: string[];
  connection: BankConnection | null;
}

export interface BankAspsp {
  name: string;
  country: string;
}

export interface BankAuthRedirect {
  url: string;
}

export type BankApiResult<T> =
  | { success: true; data: T }
  | { success: false; message: string };

/** Tuple API: [HTTP status, result]. */
export type BankApiResponse<T> = Promise<[string, BankApiResult<T>]>;
