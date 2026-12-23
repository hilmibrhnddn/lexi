// One book: cover, promise, its ideas, what critics say, and a link to the real book.
import { h, icon, toast } from '../ui.js';
import { toggleBookSaved, togglePlanStep } from '../store.js';
import { ideaToOpen, minutesLeft } from '../books.js';
import { audioStatus, canSaveAudio, isSaving, removeAudio, saveAudio } from '../audioStore.js';
import { toolAnswer } from '../tools/index.js';
import { booksFailed, place, readHref, retry } from './books.js';
import { cover } from './cover.js';
import { startListening } from './listen.js';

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

/** Keeping the recording on the phone, so it plays without internet. */
function audioBox(info) {
  const box = h('div', { class: 'audio-box' });
  const size = `about ${Math.max(1, Math.round(info.audio.bytes / 1e6))} MB`;
  const show = (...parts) => box.replaceChildren(...parts);

  async function refresh(note = '') {
    const status = await audioStatus(info).catch(() => 'none');
    if (status === 'saved') {
      show(h('span', { class: 'muted small' }, 'Audio saved for offline'),
        h('button', { class: 'btn', onClick: () => removeAudio(info).then(() => refresh(), () => refresh()) }, 'Remove audio'));
      return;
    }
    show(h('button', { class: 'btn', onClick: save }, icon('download'), `${status === 'outdated' ? 'Update audio' : 'Save audio for offline'} (${size})`),
      h('p', { class: 'muted small', role: 'status' }, note));
  }
  function save() {
    const btn = h('button', { class: 'btn', disabled: true }, 'Saving audio');
    show(btn);
    saveAudio(info, (part) => { btn.textContent = `Saving audio, ${Math.round(part * 100)}%`; }).then(() => refresh(),
      () => refresh("The audio couldn't be saved. Check your internet connection and the free space on your phone, then try again."));
  }
  if (isSaving(info)) save();
  else refresh();
  return box;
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
    h('div', { class: 'book-source' }, h('p', {}, "This is Lexi's own summary, written from scratch."),
      h('p', {}, 'For the full book, see ', h('a', { class: 'source-link', href: book.link.url, target: '_blank', rel: 'noopener' }, book.link.label))),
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
  const note = h('p', { class: 'listen-note muted small', role: 'status' });
  const listen = () => app.loadBook(id).then((book) => {
    if (!rest.isConnected) return;
    const ideaId = ideaToOpen(book, progress);
    startListening(app, book, ideaId);
    app.go(readHref(id, ideaId));
  }, () => {
    note.textContent = "This book couldn't load, so it can't play yet. Check your internet connection, then try again.";
    load();
    note.scrollIntoView({ block: 'center' });
  });

  return h('section', { class: 'view book-page' },
    h('div', { class: 'view-header' }, backBtn(), saveButton(app, id)),
    h('div', { class: 'book-hero' }, cover(info, { decorative: true })),
    h('div', {}, h('h1', { class: 'book-title' }, info.title), h('p', { class: 'muted' }, `${info.author}, ${info.year}`)),
    h('p', { class: 'book-promise' }, info.promise),
    at.started ? h('p', { class: 'muted' }, at.text) : null,
    h('div', {}, h('div', { class: 'card-actions' },
      h('a', { class: 'btn btn-primary', href: at.href },
        at.started ? 'Continue' : `${at.finished ? 'Read again' : 'Read'}, ${minutesLeft(info)} min`),
      info.audio ? h('button', { class: 'btn btn-soft', onClick: () => listen() }, icon('speaker'), 'Listen') : null), note),
    info.audio && canSaveAudio() ? audioBox(info) : null,
    h('h2', { class: 'shelf-title' }, `The ${info.ideas.length} ideas`),
    h('div', { class: 'list idea-list' }, info.ideas.map((idea, i) => h('a', { class: 'list-item', href: readHref(id, idea.id) },
      h('span', { class: 'num' }, String(i + 1)),
      h('span', { class: 'grow title' }, idea.title),
      progress?.read[idea.id] ? h('span', { class: 'read-tick', role: 'img', 'aria-label': 'Read' }, icon('check')) : null))),
    rest);
}
