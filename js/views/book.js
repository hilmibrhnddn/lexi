// One book: cover, promise, its ideas, what critics say, and a link to the real book.
import { h, icon, toast } from '../ui.js';
import { toggleBookSaved, togglePlanStep } from '../store.js';
import { minutesLeft } from '../books.js';
import { toolAnswer } from '../tools/index.js';
import { booksFailed, place, readHref, retry } from './books.js';
import { cover } from './cover.js';

const backBtn = () => h('a', { class: 'icon-btn back', href: '#/books', 'aria-label': 'Back' }, icon('back'));

function saveButton(app, id) {
  const btn = h('button', { class: 'icon-btn', 'aria-label': 'Save this book' }, icon('words'));
  const saved = () => Object.hasOwn(app.state.books.saved, id);
  btn.setAttribute('aria-pressed', String(saved()));
  btn.addEventListener('click', () => {
    app.setState(toggleBookSaved(app.state, id, app.today), { render: false });
    btn.setAttribute('aria-pressed', String(saved()));
    toast(saved() ? 'Saved' : 'Removed from Saved');
  });
  return btn;
}

/** The book's three steps, to tick off. */
export function planList(app, book) {
  const done = app.state.books.plan[book.id] || [];
  return h('div', { class: 'list plan' }, book.plan.map((step, i) => h('label', { class: 'list-item' },
    h('input', { type: 'checkbox', checked: done[i] === true, onChange: () => app.setState(togglePlanStep(app.state, book.id, i), { render: false }) }),
    h('span', { class: 'grow' }, step))));
}

export function bookMissing(app) {
  return h('section', { class: 'view' },
    h('div', { class: 'view-header' }, backBtn(), h('h1', {}, app.booksError ? 'Books' : 'Book not found')),
    app.booksError ? booksFailed(app) : [
      h('p', { class: 'muted' }, 'That book is not in Lexi.'),
      h('a', { class: 'btn btn-soft', href: '#/books' }, 'Back to Books')]);
}

/** What the reader wrote in the book's tools. */
function answers(app, book) {
  const kept = app.state.books.answers[book.id] || {};
  const written = book.ideas.filter((i) => i.tool)
    .map((idea) => ({ idea, lines: toolAnswer(idea.tool, kept[idea.tool.id]) }))
    .filter(({ lines }) => lines.length);
  if (!written.length) return [];
  return [h('h2', { class: 'shelf-title' }, 'What you wrote'),
    h('div', { class: 'list answers' }, written.map(({ idea, lines }) => h('a', { class: 'list-item', href: readHref(book.id, idea.id) },
      h('span', { class: 'grow' }, h('span', { class: 'muted small' }, idea.tool.title), lines.map((l) => h('span', { class: 'plain' }, l))),
      icon('next'))))];
}

/** The parts that need the book's own file. */
function more(app, book) {
  const finished = app.state.books.progress[book.id]?.finished;
  return [
    finished ? [h('h2', { class: 'shelf-title' }, 'Your plan'), planList(app, book)] : [],
    answers(app, book),
    h('h2', { class: 'shelf-title' }, 'Worth knowing'),
    h('p', { class: 'plain worth' }, book.worth),
    h('p', { class: 'book-source' }, "This is Lexi's own summary, written from scratch. For the full book, see ",
      h('a', { class: 'source-link', href: book.link.url, target: '_blank', rel: 'noopener' }, book.link.label)),
  ].flat();
}

export function render(app, { id }) {
  const info = app.bookIndex.get(id);
  if (!info) return bookMissing(app);
  const at = place(app, info);
  const progress = app.state.books.progress[id];
  const rest = h('div', { class: 'book-more' });
  const load = () => {
    rest.replaceChildren();
    app.loadBook(id).then(
      (book) => rest.replaceChildren(...more(app, book)),
      () => rest.replaceChildren(retry("The rest of this page couldn't load. Check your internet connection, then try again.", load)),
    );
  };
  load();

  return h('section', { class: 'view book-page' },
    h('div', { class: 'view-header' }, backBtn(), saveButton(app, id)),
    h('div', { class: 'book-hero' }, cover(info, { decorative: true })),
    h('div', {}, h('h1', { class: 'book-title' }, info.title), h('p', { class: 'muted' }, `${info.author}, ${info.year}`)),
    h('p', { class: 'book-promise' }, info.promise),
    at.started ? h('p', { class: 'muted' }, at.text) : null,
    h('div', { class: 'card-actions' },
      h('a', { class: 'btn btn-primary', href: at.href },
        at.started ? 'Continue' : `${at.finished ? 'Read again' : 'Read'}, ${minutesLeft(info)} min`)),
    h('h2', { class: 'shelf-title' }, `The ${info.ideas.length} ideas`),
    h('div', { class: 'list idea-list' }, info.ideas.map((idea, i) => h('a', { class: 'list-item', href: readHref(id, idea.id) },
      h('span', { class: 'num' }, String(i + 1)),
      h('span', { class: 'grow title' }, idea.title),
      progress?.read[idea.id] ? h('span', { class: 'read-tick', role: 'img', 'aria-label': 'Read' }, icon('check')) : null))),
    rest);
}
