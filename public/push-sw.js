/* Unified W3C Web Push Service Worker Logic — Al-Boob Martial Arts Academy */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (data && data.type === 'ALBOOB_PUSH_PING' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ ok: true, version: '2' });
  }
});

function urlBase64ToUint8ArraySw(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = self.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

self.addEventListener('push', (event) => {
  let payload = {
    title: 'أكاديمية البوب للفنون القتالية',
    body: 'لديك إشعار جديد من الأكاديمية',
    url: '/',
    tag: `alboob-push-${Date.now()}`,
    timestamp: Date.now(),
    requireInteraction: false,
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        const rawUrl = typeof parsed.url === 'string' ? parsed.url.trim() : '/';
        const safeUrl = rawUrl.startsWith('/') && !rawUrl.startsWith('//') ? rawUrl : '/';
        payload = {
          title: typeof parsed.title === 'string' && parsed.title ? parsed.title : payload.title,
          body: typeof parsed.body === 'string' && parsed.body ? parsed.body : payload.body,
          url: safeUrl,
          tag: typeof parsed.tag === 'string' && parsed.tag ? parsed.tag : payload.tag,
          timestamp:
            typeof parsed.timestamp === 'number' && Number.isFinite(parsed.timestamp)
              ? parsed.timestamp
              : Date.now(),
          requireInteraction: parsed.requireInteraction === true,
        };
      }
    }
  } catch {
    try {
      const text = event.data ? event.data.text() : '';
      if (text) payload.body = text;
    } catch {
      // keep fallback payload
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      dir: 'rtl',
      lang: 'ar',
      vibrate: [220, 90, 220, 90, 220],
      tag: payload.tag,
      renotify: true,
      silent: false,
      timestamp: payload.timestamp,
      requireInteraction: payload.requireInteraction,
      data: { url: payload.url },
    })
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const keyRes = await fetch('/api/push/vapid-public-key', { cache: 'no-store' });
        if (!keyRes.ok) return;
        const keyData = await keyRes.json();
        const publicKey = keyData && typeof keyData.publicKey === 'string' ? keyData.publicKey : '';
        if (!publicKey) return;

        let newSub = event.newSubscription || null;
        if (!newSub) {
          newSub = await self.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8ArraySw(publicKey),
          });
        }
        const oldEndpoint =
          event.oldSubscription && typeof event.oldSubscription.endpoint === 'string'
            ? event.oldSubscription.endpoint
            : '';
        if (!oldEndpoint || !newSub) return;

        await fetch('/api/push/resubscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            oldEndpoint,
            newSubscription: newSub.toJSON(),
          }),
        });
      } catch {
        // Best effort: client will also auto-verify on next open
      }
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl =
    (event.notification && event.notification.data && event.notification.data.url) || '/';
  const targetUrl =
    typeof rawUrl === 'string' && rawUrl.startsWith('/') && !rawUrl.startsWith('//')
      ? rawUrl
      : '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          try {
            const clientUrl = new URL(client.url);
            if (clientUrl.origin === self.location.origin) {
              if (targetUrl !== '/' && 'navigate' in client && clientUrl.pathname !== targetUrl) {
                return client.navigate(targetUrl).then((navClient) =>
                  navClient && 'focus' in navClient ? navClient.focus() : client.focus()
                );
              }
              return client.focus();
            }
          } catch {
            return client.focus();
          }
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
