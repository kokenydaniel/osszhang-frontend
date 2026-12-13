/*
 * Összhang push service worker.
 *
 * Deliberately minimal: it only displays push notifications and handles
 * clicks on them. There is intentionally NO fetch handler and NO caching
 * of any kind — financial pages and API responses must never be served
 * from an offline cache.
 */

var DEFAULT_TITLE = 'Összhang';
var DEFAULT_BODY = 'Új értesítésed érkezett. Nyisd meg az alkalmazást a részletekért.';
var DEFAULT_URL = '/';
var ICON_URL = '/icons/icon-192.png';

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(self.clients.claim());
});

function toSafeText(value, fallback, maxLength) {
  if (typeof value !== 'string') return fallback;
  var trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.length > maxLength ? trimmed.slice(0, maxLength) : trimmed;
}

/*
 * Only same-origin paths may be opened from a notification. Anything else
 * (absolute cross-origin URLs, protocol-relative URLs, non-http schemes)
 * falls back to the app root.
 */
function toSafePath(value) {
  if (typeof value !== 'string' || !value.trim()) return DEFAULT_URL;
  try {
    var url = new URL(value, self.location.origin);
    if (url.origin !== self.location.origin) return DEFAULT_URL;
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return DEFAULT_URL;
    return url.pathname + url.search + url.hash;
  } catch {
    return DEFAULT_URL;
  }
}

function parsePushPayload(event) {
  var payload = {};
  if (event.data) {
    try {
      var json = event.data.json();
      if (json && typeof json === 'object') {
        payload = json;
      }
    } catch {
      try {
        var text = event.data.text();
        if (text) payload = { body: text };
      } catch {
        payload = {};
      }
    }
  }

  var data = payload.data && typeof payload.data === 'object' ? payload.data : {};
  var rawUrl = typeof data.url === 'string' ? data.url : payload.url;

  return {
    title: toSafeText(payload.title, DEFAULT_TITLE, 120),
    body: toSafeText(payload.body, DEFAULT_BODY, 300),
    tag: toSafeText(payload.tag, 'osszhang-notification', 80),
    url: toSafePath(rawUrl),
  };
}

self.addEventListener('push', function (event) {
  var payload = parsePushPayload(event);
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: ICON_URL,
      badge: ICON_URL,
      tag: payload.tag,
      renotify: true,
      requireInteraction: false,
      data: { url: payload.url },
    }),
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var targetPath =
    event.notification.data && typeof event.notification.data === 'object'
      ? toSafePath(event.notification.data.url)
      : DEFAULT_URL;
  var targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (clientList) {
        var sameOriginClients = clientList.filter(function (client) {
          try {
            return new URL(client.url).origin === self.location.origin;
          } catch {
            return false;
          }
        });

        if (sameOriginClients.length === 0) {
          return self.clients.openWindow(targetUrl);
        }

        var exactMatch = sameOriginClients.filter(function (client) {
          return client.url === targetUrl;
        })[0];
        var client = exactMatch || sameOriginClients[0];

        return Promise.resolve(client.focus())
          .then(function (focusedClient) {
            var target = focusedClient || client;
            if (target.url !== targetUrl && typeof target.navigate === 'function') {
              return target.navigate(targetUrl).catch(function () {
                return target;
              });
            }
            return target;
          })
          .catch(function () {
            return self.clients.openWindow(targetUrl);
          });
      }),
  );
});
