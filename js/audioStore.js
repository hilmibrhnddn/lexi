// Recordings saved on the phone for listening without internet. The service worker (sw.js) plays them from here.

// Not named lexi-…, because an app update clears every cache that is.
export const AUDIO_CACHE = 'audio-v1';

const address = (file) => new URL(file, document.baseURI).href;
const ofBook = (id) => new RegExp(`/audio/${id}-[0-9a-f]{8}\\.\\w+$`);
const saving = new Map(); // file → { job, listeners }

export const canSaveAudio = () => 'caches' in globalThis;

const savedFiles = async (cache) => (await cache.keys()).map((r) => r.url);

async function download({ id, audio }, tell) {
  const response = await fetch(address(audio.file));
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const chunks = [];
  let got = 0;
  for (const reader = response.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    tell(Math.min(1, got / audio.bytes));
  }
  if (got !== audio.bytes) throw new Error('the file is not complete');
  const cache = await caches.open(AUDIO_CACHE);
  const type = response.headers.get('content-type') || 'audio/mp4';
  await cache.put(address(audio.file), new Response(new Blob(chunks), { headers: { 'content-type': type, 'accept-ranges': 'bytes' } }));
  // Older recordings of this book are no use now.
  for (const url of await savedFiles(cache)) if (ofBook(id).test(url) && url !== address(audio.file)) await cache.delete(url);
}

/** Saves a book's recording. Nothing is kept unless all of it arrives. Asking twice joins the first save. */
export function saveAudio(book, onProgress = () => {}) {
  const { file } = book.audio;
  if (!saving.has(file)) {
    const listeners = new Set();
    const job = download(book, (x) => listeners.forEach((fn) => fn(x))).finally(() => saving.delete(file));
    saving.set(file, { job, listeners });
  }
  const { job, listeners } = saving.get(file);
  listeners.add(onProgress);
  return job;
}

export const isSaving = (book) => saving.has(book.audio.file);

export async function removeAudio(book) {
  const cache = await caches.open(AUDIO_CACHE);
  for (const url of await savedFiles(cache)) if (ofBook(book.id).test(url)) await cache.delete(url);
}

/** 'saved', 'outdated' (only an older recording is here) or 'none'. */
export async function audioStatus(book) {
  const mine = (await savedFiles(await caches.open(AUDIO_CACHE))).filter((url) => ofBook(book.id).test(url));
  if (mine.includes(address(book.audio.file))) return 'saved';
  return mine.length ? 'outdated' : 'none';
}

/**
 * Deletes recordings that can never be played again: books no longer in Lexi, and older versions of a saved one.
 * A lone older version stays, so the book's page can offer the new recording. So does everything when the list
 * names no books, or no recording for a book: that is more likely a mistake in the list than a reason to delete.
 */
export async function cleanAudio(books) {
  if (!books.length || !canSaveAudio() || !(await caches.has(AUDIO_CACHE))) return;
  const cache = await caches.open(AUDIO_CACHE);
  const urls = await savedFiles(cache);
  const keep = new Set();
  for (const b of books) {
    const mine = urls.filter((url) => ofBook(b.id).test(url));
    if (b.audio && mine.includes(address(b.audio.file))) keep.add(address(b.audio.file));
    else mine.forEach((url) => keep.add(url));
  }
  for (const url of urls) if (!keep.has(url)) await cache.delete(url);
}
