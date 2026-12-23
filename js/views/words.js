// Saved: words (with history and search across every word), facts, books and highlights.
import { h, icon, viewHeader, formatDate, toast } from '../ui.js';
import { toggleHighlight } from '../store.js';
import { factFeed } from '../facts.js';
import { factRow, FACTS_FAILED, NO_SAVED_FACTS } from './facts.js';
import { bookHref, booksFailed, lookHref } from './books.js';
import { cover } from './cover.js';

const KINDS = [['words', 'Words'], ['facts', 'Facts'], ['books', 'Books'], ['highlights', 'Highlights']];

let lastTab = 'saved';

function item(word, trail) {
  return h('a', { class: 'list-item', href: `#/word/${encodeURIComponent(word.id)}`, 'data-id': word.id },
    h('span', { class: 'grow' },
      h('span', { class: 'title', style: { display: 'block' } }, word.w),
      h('span', { class: 'sub', style: { display: 'block' } }, word.senses[0].def)),
    trail ? h('span', { class: 'trail' }, trail) : null);
}

function factsPart(app) {
  if (app.factsError) return h('p', { class: 'empty' }, FACTS_FAILED);
  const feed = factFeed(app.facts, { subject: 'saved', saved: app.state.facts.saved, date: app.today });
  return feed.length
    ? h('div', { class: 'list fact-list' }, feed.map((f) => factRow(app, f)))
    : h('p', { class: 'empty' }, NO_SAVED_FACTS);
}

function booksPart(app) {
  if (app.booksError) return booksFailed(app);
  const { saved } = app.state.books;
  const books = Object.keys(saved).filter((id) => app.bookIndex.has(id))
    .sort((a, b) => (saved[a] < saved[b] ? 1 : saved[a] > saved[b] ? -1 : a < b ? -1 : 1))
    .map((id) => app.bookIndex.get(id));
  if (!books.length) return h('p', { class: 'empty' }, "No saved books yet. Tap the bookmark on a book's page to save it.");
  return h('div', { class: 'list saved-books' }, books.map((b) => h('a', { class: 'list-item', href: bookHref(b.id) },
    cover(b, { small: true, decorative: true }),
    h('span', { class: 'grow' }, h('span', { class: 'title' }, b.title), h('span', { class: 'sub' }, b.author)))));
}

// Newest book first. Highlights hold their own text, so they show even when their book does not load.
function highlightsPart(app) {
  const { highlights } = app.state.books;
  if (!highlights.length) return h('p', { class: 'empty' }, 'No highlights yet. Tap a sentence in a book to highlight it.');
  const groups = new Map();
  for (const x of highlights) {
    const key = app.bookIndex.has(x.book) ? x.book : '';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(x);
  }
  const heading = (id) => (id ? app.bookIndex.get(id).title : app.booksError ? 'Your highlights' : 'No longer in Lexi');
  return h('div', { class: 'stack' }, [...groups].map(([id, items]) => h('div', { class: 'hl-group stack' },
    h('h2', { class: 'shelf-title' }, heading(id)),
    h('div', { class: 'list' }, items.map((x) => h('div', { class: 'hl-item' },
      id ? h('a', { class: 'plain', href: lookHref(id, x.idea) }, x.text) : h('p', { class: 'plain' }, x.text),
      h('button', {
        class: 'icon-btn', 'aria-label': 'Remove highlight',
        onClick: () => {
          app.scrollTo = window.scrollY;
          app.setState(toggleHighlight(app.state, x, app.today));
          toast('Highlight removed');
        },
      }, icon('close'))))))));
}

const PARTS = { words: wordsPart, facts: factsPart, books: booksPart, highlights: highlightsPart };

export function render(app, { query }) {
  const asked = query.get('s');
  const kind = KINDS.some(([id]) => id === asked) ? asked : 'words';
  const kinds = h('div', { class: 'wrap saved-kinds', role: 'group', 'aria-label': 'Kind' }, KINDS.map(([id, label]) =>
    h('button', {
      class: 'chip', 'data-kind': id, 'aria-pressed': String(id === kind),
      onClick: () => app.go(id === 'words' ? '#/words' : `#/words?s=${id}`),
    }, label)));
  return h('section', { class: 'view' }, viewHeader('Saved'), kinds, PARTS[kind](app));
}

function wordsPart(app) {
  const body = h('div', { class: 'stack' });
  const results = h('div', { class: 'search-results' });
  const tabs = h('div', { class: 'segmented', role: 'group', 'aria-label': 'Show' });

  function savedList() {
    const entries = Object.entries(app.state.saved)
      .filter(([id]) => app.byId.has(id))
      .sort((x, y) => (x[1] === y[1] ? x[0].localeCompare(y[0]) : x[1] < y[1] ? 1 : -1));
    if (!entries.length) return h('p', { class: 'empty' }, 'No saved words yet. Tap the heart on a word to save it.');
    return h('div', { class: 'list saved-list' },
      entries.map(([id, date]) => item(app.byId.get(id), formatDate(date, { day: 'numeric', month: 'short' }))));
  }

  function historyList() {
    const groups = new Map();
    for (const entry of app.state.history) {
      if (!app.byId.has(entry.id)) continue;
      if (!groups.has(entry.date)) groups.set(entry.date, []);
      groups.get(entry.date).push(entry);
    }
    if (!groups.size) return h('p', { class: 'empty' }, 'Words you see will appear here.');
    return h('div', { class: 'stack' }, [...groups].map(([date, entries]) => h('div', { class: 'history-group stack' },
      h('p', { class: 'section-title' }, date === app.today ? `Today · ${formatDate(date)}` : formatDate(date)),
      h('div', { class: 'list' }, entries.map((e) => item(app.byId.get(e.id), e.kind === 'daily' ? 'daily' : ''))))));
  }

  function paintTabs() {
    tabs.replaceChildren(...[['saved', 'Saved'], ['history', 'History']].map(([id, label]) =>
      h('button', { 'aria-pressed': String(lastTab === id), onClick: () => { lastTab = id; paintTabs(); } }, label)));
    body.replaceChildren(lastTab === 'saved' ? savedList() : historyList());
  }

  const input = h('input', {
    class: 'field', type: 'search', placeholder: `Search ${app.words.length.toLocaleString('en')} words`,
    autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', 'aria-label': 'Search words',
  });
  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    const searching = q.length >= 2;
    tabs.hidden = searching;
    body.hidden = searching;
    if (!searching) { results.replaceChildren(); return; }
    const hits = app.words.filter((w) => w.w.startsWith(q)).slice(0, 40);
    results.replaceChildren(hits.length
      ? h('div', { class: 'list' }, hits.map((w) => item(w)))
      : h('p', { class: 'empty' }, `No words start with "${q}".`));
  });

  paintTabs();
  return [h('div', { class: 'search' }, icon('search'), input), results, tabs, body];
}
