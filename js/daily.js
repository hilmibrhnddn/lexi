// Daily word selection. Shared verbatim with the Scriptable widget script,
// so this file must stay free of imports and top-level side effects.

export function isoDate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIso(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  return isoDate(new Date(y, m - 1, d + n));
}

export function dayNumber(date) {
  const d = typeof date === 'string' ? parseIso(date) : date;
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
}

export function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled(items, seed) {
  const out = items.slice();
  const rand = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = out[i]; out[i] = out[j]; out[j] = tmp;
  }
  return out;
}

export function wordPool(words, level, topics) {
  const atLevel = words.filter((w) => w.level === level);
  if (!topics || topics.length === 0 || topics.length >= 7) return atLevel;
  const filtered = atLevel.filter((w) => w.topics.length === 0 || w.topics.some((t) => topics.includes(t)));
  return filtered.length >= 60 ? filtered : atLevel;
}

export function dailyWord(words, level, topics, date) {
  const order = shuffled(wordPool(words, level, topics), fnv1a('lexi|' + level));
  return order[dayNumber(date) % order.length];
}

export function recentDailyWords(words, level, topics, date, n) {
  const start = typeof date === 'string' ? date : isoDate(date);
  const out = [];
  for (let i = 0; i < n; i++) {
    const d = addDays(start, -i);
    out.push({ date: d, word: dailyWord(words, level, topics, d) });
  }
  return out;
}

export function pickExtraWord(words, level, topics, seenIds, rng) {
  const pool = wordPool(words, level, topics);
  const unseen = pool.filter((w) => !seenIds.has(w.id));
  const from = unseen.length ? unseen : pool;
  return from[Math.floor(rng() * from.length)];
}
