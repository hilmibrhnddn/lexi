// Books: the book to read next, today's goal, and every book by shelf.
import { h, icon, viewHeader } from '../ui.js';
import { SHELVES } from '../constants.js';
import { bookPick, ideaToOpen, minutesLeft } from '../books.js';
import { minutesOn } from '../stats.js';
import { cover } from './cover.js';

export const bookHref = (id) => `#/book/${encodeURIComponent(id)}`;
export const readHref = (id, ideaId) => `#/read/${encodeURIComponent(id)}/${encodeURIComponent(ideaId)}`;
/** Opens an idea just to look at it: the reader's place in the book stays where it was. */
export const lookHref = (id, ideaId) => `${readHref(id, ideaId)}?look=1`;
/** Turning a page replaces the address, so the phone's Back always leaves the reader. */
export const turnTo = (id, ideaId) => location.replace(readHref(id, ideaId));

/** Where to go next in a book, in words and as a link. */
export function place(app, book) {
  const progress = app.state.books.progress[book.id];
  const ideaId = ideaToOpen(book, progress);
  const n = book.ideas.findIndex((i) => i.id === ideaId) + 1;
  const started = Boolean(progress) && !progress.finished;
  return {
    started,
    finished: Boolean(progress?.finished),
    href: readHref(book.id, ideaId),
    text: started ? `Idea ${n} of ${book.ideas.length}, about ${minutesLeft(book, progress)} min left` : `${minutesLeft(book)} min`,
    read: book.ideas.filter((i) => progress?.read[i.id]).length,
  };
}

const LEAD = { continue: 'Carry on reading', suggested: 'Suggested for today', again: 'Worth reading again' };
const ACTION = { continue: 'Continue', suggested: 'Start', again: 'Read again' };

/** Says why there is nothing to show, with a way to try again. */
export function retry(message, again) {
  return h('div', { class: 'empty stack' }, h('p', {}, message),
    h('div', {}, h('button', { class: 'btn btn-soft', onClick: again }, 'Try again')));
}

export function booksFailed(app) {
  const node = retry("Books couldn't load. Check your internet connection, then try again.", async () => {
    await app.reloadBooks();
    if (node.isConnected) app.go(location.hash);
  });
  return node;
}

function goalLine(app) {
  const { goal } = app.state.books;
  if (!goal) return null;
  const n = minutesOn(app.state, app.today);
  return h('p', { class: `goal-line${n >= goal ? ' done' : ''}` }, n >= goal ? icon('check') : null, `${n} of ${goal} min today`);
}

function continueCard(app) {
  const { book, kind } = bookPick(app.books, app.state.books, app.today);
  const at = place(app, book);
  return h('div', { class: 'book-continue' },
    h('a', { href: bookHref(book.id), tabindex: -1, 'aria-hidden': 'true' }, cover(book, { decorative: true })),
    h('div', { class: 'side' },
      h('p', { class: 'muted small' }, LEAD[kind]),
      h('h2', {}, h('a', { href: bookHref(book.id) }, book.title)),
      h('p', { class: 'muted small' }, at.text),
      kind === 'continue' ? h('div', { class: 'progress-bar', role: 'progressbar', 'aria-label': 'Ideas read', 'aria-valuemin': 0, 'aria-valuemax': book.ideas.length, 'aria-valuenow': at.read },
        h('span', { style: { width: `${(at.read / book.ideas.length) * 100}%` } })) : null,
      h('a', { class: 'btn btn-primary btn-block', href: at.href }, ACTION[kind])));
}

function tile(app, book) {
  const { finished, started } = place(app, book);
  return h('a', { class: 'book-tile', href: bookHref(book.id), 'data-id': book.id }, cover(book),
    finished ? h('span', { class: 'done' }, icon('check'), 'Finished') : h('span', {}, `${minutesLeft(book)} min${started ? ', started' : ''}`));
}

export function render(app) {
  const header = viewHeader('Books');
  if (app.booksError) return h('section', { class: 'view' }, header, booksFailed(app));
  if (!app.books.length) return h('section', { class: 'view' }, header, h('p', { class: 'empty' }, 'No books yet.'));
  const view = h('section', { class: 'view' }, header, goalLine(app), continueCard(app),
    SHELVES.map((s) => [s, app.books.filter((b) => b.shelf === s.id)]).filter(([, books]) => books.length).map(([s, books]) => [
      h('h2', { class: 'shelf-title' }, s.label),
      h('div', { class: 'shelf', 'data-shelf': s.id }, books.map((b) => tile(app, b))),
    ]));
  // Coming back keeps your place on the page and on each shelf. A shelf can only scroll once it is on the screen.
  const shelves = [...view.querySelectorAll('.shelf')];
  const last = app.booksPlace;
  if (last) {
    app.scrollTo = last.scrollY;
    queueMicrotask(() => shelves.forEach((s) => { s.scrollLeft = last.shelves[s.dataset.shelf] || 0; }));
  }
  app.onLeave(() => {
    app.booksPlace = { scrollY: window.scrollY, shelves: Object.fromEntries(shelves.map((s) => [s.dataset.shelf, s.scrollLeft])) };
  });
  return view;
}

/** One row on Today; nothing when there are no books. */
export function todayBook(app) {
  const pick = bookPick(app.books, app.state.books, app.today);
  if (!pick) return null;
  const at = place(app, pick.book);
  return h('a', { class: 'today-book', href: pick.kind === 'continue' ? at.href : bookHref(pick.book.id) },
    cover(pick.book, { small: true, decorative: true }),
    h('span', { class: 'grow' },
      h('span', { class: 'title' }, pick.book.title),
      h('span', { class: 'muted small' }, pick.kind === 'continue' ? at.text : `${LEAD[pick.kind]}, ${at.text}`)),
    icon('next'));
}
