import { createApp } from './app.js';

function pickStorage() {
  try {
    const k = '__lexi_probe__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return localStorage;
  } catch {
    const mem = new Map();
    return { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) };
  }
}

async function getJson(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

const root = document.getElementById('app');

createApp({
  root,
  storage: pickStorage(),
  fetchWords: () => getJson('data/words.json'),
  fetchFacts: () => getJson('data/facts.json'),
  fetchBooks: () => getJson('data/books.json'),
  fetchBook: (id) => getJson(`data/books/${id}.json`),
}).catch((err) => {
  root.textContent = '';
  const p = document.createElement('p');
  p.className = 'loading';
  const offline = err instanceof TypeError || /HTTP/.test(err.message);
  p.textContent = offline
    ? `Lexi couldn't load its word list (${err.message}). Check your connection and reopen the app.`
    : `Lexi couldn't start (${err.message}). Close and reopen the app.`;
  root.append(p);
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
// Ask the browser to keep Lexi's saved data even when storage runs low.
navigator.storage?.persist?.().catch(() => {});
