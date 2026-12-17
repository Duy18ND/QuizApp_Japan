// Nihongo 問 — PWA Service Worker (Offline cache + Installability + Background Web Push + Click Routing)

// ---------------------------------------------------------------- Cache để học offline (FR-69)
// Chỉ GET cùng origin. Supabase và mọi thứ khác origin không đi qua đây.
// App dùng HashRouter nên mọi trang đều là index.html: mất mạng thì trả bản đã lưu.
const CACHE_PREFIX = 'nihongo-static-';
const CACHE_NAME = `${CACHE_PREFIX}v1`;
// Tệp lưu lúc cài không mang tiêu đề Origin như yêu cầu của thẻ script, nên bỏ qua Vary khi tìm
const MATCH = { ignoreVary: true };
const SCOPE = self.registration.scope;
const INDEX_URL = new URL('index.html', SCOPE).href;
const MANIFEST_URL = new URL('asset-manifest.json', SCOPE).href;
const BASE_FILES = ['manifest.json', 'favicon.png', 'icons/icon-192.png', 'icons/icon-512.png'];
// Tệp có thể lưu khi người dùng tải xuống: có mã băm trong tên hoặc là tài nguyên tĩnh của app
const STATIC_PATH = /\/(assets|icons|fonts|game)\/|\/(manifest\.json|favicon\.png|bK\.jpg)$/;

/**
 * Đọc asset-manifest.json của Vite: mọi js/css của bản dựng (khoảng 4 MB), để trang nào cũng mở được khi offline.
 * Phông chữ (hàng chục MB) không lưu trước; phông nào đã dùng thì được lưu khi tải.
 */
async function loadBuild() {
  const response = await fetch(MANIFEST_URL, { cache: 'no-store' });
  if (!response.ok) throw new Error(`asset-manifest.json: ${response.status}`);
  const manifest = await response.json();
  const files = new Set();
  for (const chunk of Object.values(manifest)) {
    files.add(chunk.file);
    (chunk.css || []).forEach((file) => files.add(file));
  }
  const urls = [...files].filter((file) => /\.(js|css)$/.test(file)).map((file) => new URL(file, SCOPE).href);
  return { files: urls, all: new Set(urls) };
}

/** Lưu tệp còn thiếu. Một tệp lỗi không làm hỏng cả lần cài (mạng chập chờn lúc cài). */
async function precache(urls) {
  const cache = await caches.open(CACHE_NAME);
  const missing = [];
  for (const url of urls) if (!(await cache.match(url, MATCH))) missing.push(url);
  const results = await Promise.allSettled(
    missing.map(async (url) => {
      const response = await fetch(url, { cache: 'reload' });
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      await cache.put(url, response);
    }),
  );
  return results.filter((result) => result.status === 'rejected').length;
}

/** Bản dựng mới: lưu thêm tệp mới, bỏ js/css cũ không còn trong bản dựng. Không bao giờ ném lỗi. */
async function refreshOfflineFiles() {
  try {
    const { files, all } = await loadBuild();
    await precache([INDEX_URL, ...BASE_FILES.map((file) => new URL(file, SCOPE).href), ...files]);
    const known = all;
    const cache = await caches.open(CACHE_NAME);
    for (const request of await cache.keys()) {
      if (/\.(js|css)$/.test(request.url) && /\/assets\//.test(request.url) && !known.has(request.url)) {
        await cache.delete(request);
      }
    }
  } catch {
    // Không có manifest (chạy dev) hoặc đang offline: bỏ qua
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(refreshOfflineFiles().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((name) => name.startsWith('nihongo-') && name !== CACHE_NAME).map((name) => caches.delete(name))),
      )
      .then(() => self.clients.claim()),
  );
});

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(request, MATCH);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

async function networkFirst(request, key, event) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const response = await fetch(request);
    if (response.ok) {
      await cache.put(key, response.clone());
      // Đang có mạng: nhân tiện lưu sẵn bản dựng hiện tại cho lần mất mạng sau
      if (key === INDEX_URL) event.waitUntil(refreshOfflineFiles());
    }
    return response;
  } catch (error) {
    const hit = await cache.match(key, MATCH);
    if (hit) return hit;
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(SCOPE)) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, INDEX_URL, event));
  } else if (/\/assets\//.test(url.pathname)) {
    // Tên tệp có mã băm: không bao giờ đổi nội dung
    event.respondWith(cacheFirst(request));
  } else if (STATIC_PATH.test(url.pathname)) {
    event.respondWith(networkFirst(request, request, event));
  }
});

// Background Web Push handler — wakes up on iOS 16.4+ PWA & Android even when swiped closed
self.addEventListener('push', (event) => {
  let payload = {
    title: '⏰ Đến giờ học tiếng Nhật',
    body: 'Chạm để vào bài hôm nay.',
    url: './#/review?session=today',
    tag: 'nihongo-daily-stage-reminder',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          title: parsed.title || payload.title,
          body: parsed.body || payload.body,
          url: parsed.url || payload.url,
          tag: parsed.tag || payload.tag,
        };
      }
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: './icons/icon-192.png',
      badge: './icons/badge-96.png',
      tag: payload.tag,
      renotify: true,
      requireInteraction: true,
      vibrate: [220, 100, 220, 100, 220],
      data: { url: payload.url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const requestedUrl =
    (event.notification.data && event.notification.data.url) || './#/review?session=today';
  // Chỉ mở trang của chính app: URL khác nguồn hoặc nằm ngoài phạm vi thì dùng trang mặc định
  let targetUrl = './#/review?session=today';
  try {
    const parsed = new URL(requestedUrl, self.registration.scope);
    if (parsed.origin === self.location.origin && parsed.href.startsWith(self.registration.scope)) {
      targetUrl = parsed.href;
    }
  } catch {
    // Giữ trang mặc định
  }

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client && targetUrl) {
            try {
              client.navigate(targetUrl);
            } catch {
              // Ignore cross-scope navigation errors
            }
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
