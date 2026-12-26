// IndexLab — service worker: działanie offline.
// Przy wdrożeniu przez GitHub Actions znacznik __BUILD__ jest zastępowany identyfikatorem
// commita, dzięki czemu każda nowa wersja odświeża pamięć podręczną.
const VERSION = 'indexlab-kursy-56d5366f';

const SHELL = [
  './',
  'index.html',
  'css/style.css',
  'css/nowy.css',
  'css/kursy.css',
  'js/app.js',
  'js/store.js',
  'js/srs.js',
  'js/data.js',
  'js/game.js',
  'js/cloud.js',
  'js/dostep.js',
  'js/config.js',
  'js/aplikacja.js',
  'js/podcast.js',
  'js/nagrania.js',
  'js/wlasne.js',
  'fonty/inter-latin-wght-normal.woff2',
  'fonty/inter-latin-ext-wght-normal.woff2',
  'fonty/inter-tight-latin-wght-normal.woff2',
  'fonty/inter-tight-latin-ext-wght-normal.woff2',
  'ikony/logo/znak.svg',
  'manifest.webmanifest',
  'ikony/ikona.svg',
  'ikony/ikona-192.png',
  'ikony/ikona-512.png',
  'ikony/apple-touch-icon.png',
];

async function precache() {
  const cache = await caches.open(VERSION);
  await cache.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })));
  // Treści przedmiotów nie są publikowane jako pliki — aplikacja pobiera je z bazy po zalogowaniu (i trzyma kopię offline w dostep.js).
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => (k.startsWith('kolumb-') || k.startsWith('indexlab-')) && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms));
}

// Treści (JSON): najpierw sieć, żeby poprawki docierały od razu; offline — kopia z pamięci.
async function networkFirst(req) {
  const cache = await caches.open(VERSION);
  try {
    const res = await Promise.race([fetch(req), timeout(5000)]);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    throw new Error('offline');
  }
}

// Pliki aplikacji: natychmiast z pamięci, w tle aktualizacja.
async function staleWhileRevalidate(req, event) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(req, { ignoreSearch: true });
  const update = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    })
    .catch(() => null);
  if (hit) {
    event.waitUntil(update);
    return hit;
  }
  const res = await update;
  if (res) return res;
  if (req.mode === 'navigate') return cache.match('index.html');
  return Response.error();
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // Nagrania podcastu: zostawiamy przeglądarce (strumieniowanie i przewijanie przez zapytania Range).
  if (url.pathname.endsWith('.mp3')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(async () => (await caches.match('index.html')) || (await caches.match('./')))
    );
    return;
  }
  // Spis przedmiotów: najpierw sieć (nowe przedmioty widać od razu).
  // Treści przedmiotów: od razu z pamięci telefonu, aktualizacja w tle — start bez czekania na sieć.
  // Nowe wdrożenie i tak odświeża całą pamięć (zmiana VERSION), więc poprawki treści docierają przy aktualizacji.
  if (url.pathname.endsWith('/przedmioty/index.json')) {
    event.respondWith(networkFirst(req));
    return;
  }
  if (url.pathname.endsWith('.json')) {
    event.respondWith(staleWhileRevalidate(req, event));
    return;
  }
  event.respondWith(staleWhileRevalidate(req, event));
});
