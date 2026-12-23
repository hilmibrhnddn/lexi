// Lexi offline cache. Bump VERSION whenever any file in ASSETS changes,
// so phones download the new files the next time Lexi opens online.
const VERSION = 'lexi-6';

const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/audioStore.js',
  'js/books.js',
  'js/constants.js',
  'js/daily.js',
  'js/facts.js',
  'js/games.js',
  'js/icons.js',
  'js/main.js',
  'js/player.js',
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
  'js/views/listen.js',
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
  'js/tools/reply.js',
  'js/tools/slider.js',
  'js/tools/sorter.js',
  'js/tools/timer.js',
  'data/books/atomic-habits.json',
  'data/books/deep-work.json',
  'data/books/how-to-win-friends.json',
  'data/books/ikigai.json',
  'data/books/mans-search-for-meaning.json',
  'data/books/mindset.json',
  'data/books/rich-dad-poor-dad.json',
  'data/books/start-with-why.json',
  'data/books/the-5am-club.json',
  'data/books/the-7-habits.json',
  'data/books/the-four-agreements.json',
  'data/books/the-let-them-theory.json',
  'data/books/the-psychology-of-money.json',
  'data/books/the-subtle-art.json',
  'data/books/think-and-grow-rich.json',
  'covers/atomic-habits.png',
  'covers/deep-work.png',
  'covers/how-to-win-friends.png',
  'covers/ikigai.png',
  'covers/mans-search-for-meaning.png',
  'covers/mindset.png',
  'covers/rich-dad-poor-dad.png',
  'covers/start-with-why.png',
  'covers/the-5am-club.png',
  'covers/the-7-habits.png',
  'covers/the-four-agreements.png',
  'covers/the-let-them-theory.png',
  'covers/the-psychology-of-money.png',
  'covers/the-subtle-art.png',
  'covers/think-and-grow-rich.png',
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

// Saved recordings live in their own cache, which app updates leave alone (see js/audioStore.js).
const AUDIO_CACHE = 'audio-v1';

// iPhone asks for sound in pieces, so a saved file has to be able to answer with just one piece.
async function audio(request) {
  const saved = await (await caches.open(AUDIO_CACHE)).match(request.url);
  if (!saved) return fetch(request);
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  if (!range || (!range[1] && !range[2])) return saved;
  const bytes = await saved.arrayBuffer();
  const size = bytes.byteLength;
  const from = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const to = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
  return new Response(bytes.slice(from, to + 1), {
    status: 206,
    headers: {
      'content-type': saved.headers.get('content-type') || 'audio/mp4',
      'content-length': String(to - from + 1),
      'content-range': `bytes ${from}-${to}/${size}`,
      'accept-ranges': 'bytes',
    },
  });
}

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
  const { origin, pathname } = new URL(request.url);
  if (origin !== self.location.origin) return;
  event.respondWith(pathname.includes('/audio/') ? audio(request) : respond(request));
});

// Released versions and a hash of their files (checked by tests/sw-assets.test.js):
// lexi-1 025d68e09990
// lexi-2 6164063fed69
// lexi-3 87d8ae2ae241
// lexi-4 491748052278
// lexi-5 962773976f6c
// lexi-6 c0eec8069f31
