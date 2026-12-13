export type PushNotificationCategory = 'budget' | 'utilities' | 'meters';

export interface PushNotificationPreferences {
  enabled: boolean;
  budget: boolean;
  utilities: boolean;
  meters: boolean;
  debts: boolean;
  insurance: boolean;
}

export interface PushNotificationConfig {
  configured: boolean;
  vapidPublicKey: string | null;
  preferences: PushNotificationPreferences;
  subscriptionCount: number;
}

export interface PushNotificationSubscriptionState {
  preferences: PushNotificationPreferences;
  /** Null when the backend response did not include a count. */
  subscriptionCount: number | null;
}

export interface PushNotificationTestResult {
  sent: number | null;
  failed: number | null;
  message: string | null;
}

export interface PushSubscriptionPayload {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  content_encoding?: string;
  user_agent?: string;
}

export type PushNotificationsApiResult<T> =
  | { success: true; data: T }
  | { success: false; message: string };

/** Tuple API: [HTTP status, result]. */
export type PushNotificationsApiResponse<T> = Promise<[string, PushNotificationsApiResult<T>]>;
