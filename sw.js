// Service Worker: speichert alle Dateien, damit die Seite offline läuft.
// Bei jeder Änderung VERSION erhöhen, damit Geräte die neue Fassung laden.
const VERSION = 'fsf-v6';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'js/app.js', 'js/ui.js', 'js/games.js', 'js/logic.js', 'js/strings.js', 'js/narrator.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png', 'content/bomb.json', 'content/charades.json', 'content/facts.json', 'content/hundred_questions.json', 'content/imposter.json', 'content/liar.json', 'content/most_likely.json', 'content/spy.json', 'content/taboo.json', 'content/ten_out_of_ten.json', 'content/truth_or_dare.json', 'content/would_rather.json'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Netz zuerst (immer aktuell), bei fehlender Verbindung aus dem Speicher.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).pathname.includes('/videos/')) return; // Videos: direkt vom Netz (Streaming/Range-Anfragen)
  e.respondWith(fetch(e.request).then((res) => {
    if (res.status === 200) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html'))));
});
