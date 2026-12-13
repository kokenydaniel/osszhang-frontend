import type { PushSubscriptionPayload } from '@/types/push-notifications';

/**
 * Browser-side push helpers.
 *
 * Nothing here runs on page load: the service worker is only registered
 * when the user explicitly enables notifications on this device, and the
 * permission prompt is only ever triggered from that user gesture.
 */

export type PushBrowserState = {
  supported: boolean;
  secureContext: boolean;
  standalone: boolean;
  isIos: boolean;
  isSafari: boolean;
  /** iOS / Safari only deliver push to the installed home-screen / Dock app. */
  needsInstall: boolean;
  permission: NotificationPermission | 'unsupported';
};

export function getPushBrowserState(): PushBrowserState {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      supported: false,
      secureContext: false,
      standalone: false,
      isIos: false,
      isSafari: false,
      needsInstall: false,
      permission: 'unsupported',
    };
  }

  const userAgent = navigator.userAgent ?? '';
  const isIos =
    /iPhone|iPad|iPod/i.test(userAgent) ||
    // iPadOS reports a desktop Mac user agent but has a touch screen.
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari =
    /Safari/i.test(userAgent) &&
    !/Chrome|Chromium|CriOS|Edg|OPR|FxiOS|Android/i.test(userAgent);

  const standalone =
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  const supported =
    'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

  return {
    supported,
    secureContext: window.isSecureContext === true,
    standalone,
    isIos,
    isSafari,
    needsInstall: (isIos || isSafari) && !standalone,
    permission: 'Notification' in window ? Notification.permission : 'unsupported',
  };
}

export async function requestPushPermission(): Promise<NotificationPermission> {
  return Notification.requestPermission();
}

/**
 * Looks up an existing subscription without registering anything.
 * Returns null when there is no service worker registration yet.
 */
export async function getExistingPushSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator)) return null;
  const registration =
    (await navigator.serviceWorker.getRegistration('/')) ??
    (await navigator.serviceWorker.getRegistration());
  if (!registration) return null;
  return registration.pushManager.getSubscription();
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function applicationServerKeyMatches(
  subscription: PushSubscription,
  expectedKey: Uint8Array<ArrayBuffer>,
): boolean {
  const currentKey = subscription.options.applicationServerKey;
  if (!currentKey) return false;
  const currentBytes = new Uint8Array(currentKey);
  if (currentBytes.length !== expectedKey.length) return false;
  return currentBytes.every((byte, index) => byte === expectedKey[index]);
}

async function waitForActiveWorker(
  registration: ServiceWorkerRegistration,
  timeoutMs = 15000,
): Promise<void> {
  if (registration.active) return;
  const worker = registration.installing ?? registration.waiting;
  if (!worker) {
    // Fall back to `ready`, which resolves once an active worker controls
    // this scope; race it so a broken worker cannot hang the UI forever.
    await Promise.race([
      navigator.serviceWorker.ready.then(() => undefined),
      new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
    ]);
    return;
  }
  await new Promise<void>((resolve) => {
    const timeout = window.setTimeout(resolve, timeoutMs);
    worker.addEventListener('statechange', () => {
      if (worker.state === 'activated' || worker.state === 'redundant') {
        window.clearTimeout(timeout);
        resolve();
      }
    });
  });
}

/**
 * Registers the push-only service worker and subscribes this device.
 * Reuses an existing subscription when it already uses the same VAPID key;
 * a subscription created with a different (rotated) key is replaced.
 */
export async function subscribeToPush(vapidPublicKey: string): Promise<PushSubscription> {
  const registration = await navigator.serviceWorker.register('/sw.js', {
    scope: '/',
    updateViaCache: 'none',
  });
  await waitForActiveWorker(registration);

  const applicationServerKey = urlBase64ToUint8Array(vapidPublicKey);
  const existing = await registration.pushManager.getSubscription();
  if (existing) {
    if (applicationServerKeyMatches(existing, applicationServerKey)) {
      return existing;
    }
    await existing.unsubscribe();
  }

  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey,
  });
}

export function pushSubscriptionToPayload(
  subscription: PushSubscription,
): PushSubscriptionPayload | null {
  const json = subscription.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!json.endpoint || !p256dh || !auth) return null;

  const supportedEncodings = (
    PushManager as unknown as { supportedContentEncodings?: unknown }
  ).supportedContentEncodings;
  const contentEncoding =
    Array.isArray(supportedEncodings) &&
    typeof supportedEncodings[0] === 'string' &&
    supportedEncodings[0]
      ? supportedEncodings[0]
      : 'aes128gcm';

  return {
    endpoint: json.endpoint,
    keys: { p256dh, auth },
    content_encoding: contentEncoding,
    user_agent: navigator.userAgent,
  };
}
