// Lexi offline cache. Bump VERSION whenever any file in ASSETS changes,
// so phones download the new files the next time Lexi opens online.
const VERSION = 'lexi-4';

const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/books.js',
  'js/constants.js',
  'js/daily.js',
  'js/facts.js',
  'js/games.js',
  'js/icons.js',
  'js/main.js',
  'js/quiz.js',
  'js/speech.js',
  'js/srs.js',
  'js/stats.js',
  'js/store.js',
  'js/trivia.js',
  'js/ui.js',
  'js/views/book.js',
  'js/views/bookQuiz.js',
  'js/views/books.js',
  'js/views/choice.js',
  'js/views/cover.js',
  'js/views/fact.js',
  'js/views/factWidget.js',
  'js/views/facts.js',
  'js/views/gaps.js',
  'js/views/hangman.js',
  'js/views/onboarding.js',
  'js/views/practice.js',
  'js/views/progress.js',
  'js/views/quiz.js',
  'js/views/read.js',
  'js/views/relay.js',
  'js/views/scriptSetup.js',
  'js/views/settings.js',
  'js/views/today.js',
  'js/views/widget.js',
  'js/views/trivia.js',
  'js/views/word.js',
  'js/views/wordCard.js',
  'js/views/words.js',
  'js/widgetScript.js',
  'data/books.json',
  'data/facts.json',
  'data/words.json',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/icon.svg',
  'widget/lexi-facts-widget.js',
  'widget/lexi-widget.js',
  'js/tools/fillin.js',
  'js/tools/index.js',
  'js/tools/slider.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith('lexi-') && key !== VERSION)
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

async function respond(request) {
  const cache = await caches.open(VERSION);
  const isPage = request.mode === 'navigate';
  const hit = await cache.match(request, { ignoreSearch: isPage });
  if (hit) return hit;
  try {
    const response = await fetch(request);
    if (response.ok && response.type === 'basic' && !isPage) cache.put(request, response.clone());
    return response;
  } catch (err) {
    // Offline and not cached: send any page link to the app itself, so its
    // relative css/ and js/ paths resolve against the app folder.
    if (isPage) return Response.redirect(new URL('./', self.registration.scope).href, 302);
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(respond(request));
});

// Released versions and a hash of their files (checked by tests/sw-assets.test.js):
// lexi-1 025d68e09990
// lexi-2 6164063fed69
// lexi-3 87d8ae2ae241
// lexi-4 bf96441ccd4c
