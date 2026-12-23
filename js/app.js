// App context, hash router, theme and day rollover.
import { isoDate } from './daily.js';
import { loadState, saveState } from './store.js';
import { currentStreak } from './stats.js';
import { ACCENTS } from './constants.js';
import { ICONS } from './icons.js';
import { cleanAudio } from './audioStore.js';
import { h, toast, viewHeader } from './ui.js';
import * as onboarding from './views/onboarding.js';
import * as today from './views/today.js';
import * as word from './views/word.js';
import * as words from './views/words.js';
import * as books from './views/books.js';
import * as book from './views/book.js';
import * as read from './views/read.js';
import * as facts from './views/facts.js';
import * as fact from './views/fact.js';
import * as practice from './views/practice.js';
import * as trivia from './views/trivia.js';
import * as quiz from './views/quiz.js';
import * as bookQuiz from './views/bookQuiz.js';
import * as hangman from './views/hangman.js';
import * as gaps from './views/gaps.js';
import * as relay from './views/relay.js';
import * as progress from './views/progress.js';
import * as settings from './views/settings.js';
import * as widget from './views/widget.js';
import * as factWidget from './views/factWidget.js';

const ROUTES = [
  { path: '/onboarding', view: onboarding, chrome: false },
  { path: '/today', view: today, tab: 'today' },
  { path: /^\/word\/(.+)$/, keys: ['id'], view: word, tab: 'today' },
  { path: '/books', view: books, tab: 'books' },
  { path: /^\/book\/(.+)$/, keys: ['id'], view: book, tab: 'books' },
  { path: /^\/read\/([^/]+)\/([^/]+)$/, keys: ['bookId', 'ideaId'], view: read, chrome: false },
  { path: '/facts', view: facts, tab: 'facts' },
  { path: /^\/fact\/(.+)$/, keys: ['id'], view: fact, tab: 'facts' },
  { path: '/words', view: words, tab: 'words' },
  { path: '/practice', view: practice, tab: 'practice' },
  { path: '/practice/quiz', view: quiz, tab: 'practice' },
  { path: '/practice/books', view: bookQuiz, tab: 'practice' },
  { path: '/practice/hangman', view: hangman, tab: 'practice' },
  { path: '/practice/gaps', view: gaps, tab: 'practice' },
  { path: '/practice/relay', view: relay, tab: 'practice' },
  { path: '/practice/trivia', view: trivia, tab: 'practice' },
  { path: '/progress', view: progress },
  { path: '/settings', view: settings },
  { path: '/settings/widget', view: widget },
  { path: '/settings/fact-widget', view: factWidget },
];

export function parseHash(hash) {
  const raw = (hash || '').replace(/^#/, '') || '/today';
  const [path, query = ''] = raw.split('?');
  return { path, query: new URLSearchParams(query) };
}

function match(path) {
  for (const r of ROUTES) {
    if (typeof r.path === 'string' && r.path === path) return { route: r, params: {} };
    if (r.path instanceof RegExp) {
      const m = path.match(r.path);
      if (m) return { route: r, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
    }
  }
  return null;
}

// Shown when a screen throws: keeps the tab bar and offers a way out.
function failedView(err) {
  return h('section', { class: 'view' },
    viewHeader("This screen couldn't open"),
    h('p', { class: 'muted' }, `${err && err.message ? err.message : err}. Try another tab. If this keeps happening, Settings can restore a backup or reset Lexi.`),
    h('a', { class: 'btn btn-soft btn-block', href: '#/settings' }, 'Open Settings'));
}

// Facts are optional: if they fail to load the app still starts with no facts.
async function loadFacts(fetchFacts) {
  try {
    const data = await fetchFacts();
    if (!data || !Array.isArray(data.facts)) throw new Error('bad facts file');
    return { facts: data.facts, credits: data.credits || [], error: false };
  } catch {
    return { facts: [], credits: [], error: true };
  }
}

// Books are optional in the same way. Each book's text is its own file, loaded when it is opened.
const usableBook = (b) => Boolean(b?.id && Array.isArray(b.ideas) && b.ideas.length && b.ideas.every((i) => i?.id));

async function loadBooks(fetchBooks) {
  try {
    const data = await fetchBooks();
    if (!data || !Array.isArray(data.books)) throw new Error('bad books file');
    const books = data.books.filter(usableBook);
    if (data.books.length && !books.length) throw new Error('bad books file');
    return { books, bookIndex: new Map(books.map((b) => [b.id, b])), booksError: false, booksWhole: books.length === data.books.length };
  } catch {
    return { books: [], bookIndex: new Map(), booksError: true, booksWhole: false };
  }
}

const missing = (what) => () => Promise.reject(new Error(`no ${what}`));

export async function createApp({
  root, storage, fetchWords, fetchFacts = missing('facts'), fetchBooks = missing('books'), fetchBook = missing('book'), now = () => new Date(),
}) {
  const [data, factData, bookData] = await Promise.all([fetchWords(), loadFacts(fetchFacts), loadBooks(fetchBooks)]);
  const app = {
    words: data.words,
    byId: new Map(data.words.map((w) => [w.id, w])),
    credits: data.credits || [],
    dataVersion: data.version,
    facts: factData.facts,
    factById: new Map(factData.facts.map((f) => [f.id, f])),
    factCredits: factData.credits,
    factsError: factData.error,
    ...bookData,
    state: loadState(storage),
    today: isoDate(now()),
    testMode: /(^|[?&])test=1(&|$)/.test(location.search.slice(1)),
    now,
  };
  // Only a complete list can say which recordings are no longer needed.
  if (app.booksWhole) cleanAudio(app.books).catch(() => {});
  let currentPath = null;
  let cleanup = null;
  let unsaved = false;

  app.setState = (next, { render: rerender = true } = {}) => {
    app.state = next;
    try {
      saveState(next, storage);
      unsaved = false;
    } catch {
      if (!unsaved) toast("Lexi can't save right now. Your phone may be out of space.");
      unsaved = true; // said once, until saving works again
    }
    applyTheme();
    updateChrome();
    if (rerender) render();
  };
  app.go = (hash) => {
    if (location.hash === hash) render();
    else location.hash = hash;
  };
  app.reloadBooks = async () => { Object.assign(app, await loadBooks(fetchBooks)); };
  const openBooks = new Map();
  /** Book texts loaded so far, for screens that can't wait. */
  app.bookTexts = new Map();
  /** A book's full text. Kept once loaded; a failure is not kept, so asking again tries again. */
  app.loadBook = (id) => {
    if (!openBooks.has(id)) {
      const loading = fetchBook(id).then((b) => {
        if (!b || b.id !== id || !Array.isArray(b.ideas)) throw new Error('bad book file');
        app.bookTexts.set(id, b);
        return b;
      });
      openBooks.set(id, loading);
      loading.catch(() => openBooks.delete(id));
    }
    return openBooks.get(id);
  };
  app.refreshDay = () => {
    const t = isoDate(now());
    if (t !== app.today) {
      app.today = t;
      render();
    }
  };
  // Views can register a function to run when they are replaced (timers etc.).
  app.onLeave = (fn) => { cleanup = fn; };
  // A view may set this during render to open at that scroll position. Used once.
  app.scrollTo = null;

  function applyTheme() {
    const html = document.documentElement;
    html.dataset.theme = app.state.theme;
    const accent = ACCENTS.find((a) => a.id === app.state.accent) || ACCENTS[0];
    html.style.setProperty('--accent', accent.hex);
  }

  function updateChrome(tab) {
    const chip = document.getElementById('streak-chip');
    if (chip) {
      const n = currentStreak(app.state.activity, app.today);
      chip.innerHTML = `<span class="streak-pill${n ? '' : ' cold'}">${ICONS.flame}<span>${n}</span></span>`;
      chip.setAttribute('aria-label', `Progress, ${n} day streak`);
    }
    if (tab !== undefined) {
      document.querySelectorAll('nav.tabbar a').forEach((a) => {
        if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
    }
  }

  function render() {
    let { path, query } = parseHash(location.hash);
    if (!app.state.onboarded && path !== '/onboarding') {
      location.replace('#/onboarding');
      path = '/onboarding';
    }
    let found = match(path);
    if (!found) {
      location.replace('#/today');
      path = '/today';
      found = match(path);
    }
    if (cleanup) { const fn = cleanup; cleanup = null; fn(); }
    const { route, params } = found;
    document.body.classList.toggle('no-chrome', route.chrome === false);
    let node;
    try {
      node = route.view.render(app, { ...params, query });
    } catch (err) {
      console.warn('Lexi view failed', err);
      node = failedView(err);
    }
    root.replaceChildren(node);
    root.dataset.route = path;
    if (app.scrollTo !== null) window.scrollTo(0, app.scrollTo);
    else if (path !== currentPath) window.scrollTo(0, 0);
    app.scrollTo = null;
    currentPath = path;
    updateChrome(route.tab || null);
  }

  document.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = ICONS[el.dataset.icon]; });
  const settingsBtn = document.getElementById('settings-btn');
  if (settingsBtn) settingsBtn.innerHTML = ICONS.settings;

  // render() places the scroll itself. Left on 'auto', the browser moves it on Back before the
  // view being left can read where it was.
  if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
  window.addEventListener('hashchange', render);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') app.refreshDay();
  });
  setInterval(app.refreshDay, 60000);

  applyTheme();
  render();
  root.dataset.ready = '';
  return app;
}
