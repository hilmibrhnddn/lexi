// The reader: one idea per page, full screen. Tap a dotted word for its meaning, or a sentence to highlight it.
import { h, icon } from '../ui.js';
import { fnv1a, isoDate, shuffled } from '../daily.js';
import { ideaToOpen, markWords } from '../books.js';
import { finishIdea, isHighlight, openIdea, saveAnswer, setReading, SIZES, toggleHighlight, toggleSaved } from '../store.js';
import { speak } from '../speech.js';
import { renderTool } from '../tools/index.js';
import { bookHref, readHref, retry, turnTo } from './books.js';
import { bookMissing, planList } from './book.js';
import { leaveReader, moveTo, playerBar, startListening, stopListening } from './listen.js';

const SIZE_NAMES = ['small', 'medium', 'large'];

function close(app, bookId) {
  if (window.history.length > 1) window.history.back();
  else app.go(bookHref(bookId));
}

function topRow(app, bookId, { place = '', on = 0, of = 0, tools = null } = {}) {
  return h('div', { class: 'reader-top' },
    of ? h('div', { class: 'segs', 'aria-hidden': 'true' }, Array.from({ length: of }, (_, i) => h('i', { class: i < on ? 'on' : '' }))) : null,
    h('div', { class: 'reader-row' },
      h('button', { class: 'icon-btn', 'aria-label': 'Close', onClick: () => close(app, bookId) }, icon('close')),
      h('span', { class: 'reader-place muted small' }, place),
      h('span', { class: 'reader-tools' }, tools)));
}

function sizeButton(app, article) {
  const btn = h('button', { class: 'icon-btn size-btn' }, 'Aa');
  const paint = () => {
    const { size } = app.state.books;
    article.dataset.size = size;
    btn.setAttribute('aria-label', `Text size: ${SIZE_NAMES[size]}`);
  };
  btn.addEventListener('click', () => {
    app.setState(setReading(app.state, { size: (app.state.books.size + 1) % SIZES.length }), { render: false });
    paint();
  });
  paint();
  return btn;
}

/** The meaning of a dotted word. Words from Lexi's own list can be saved here too. */
function wordSheet(app, word, { onClose, onMore }) {
  const lexi = word.lexi ? app.byId.get(word.lexi) : null;
  const name = lexi ? lexi.w : word.t;
  const save = lexi ? h('button', { class: 'btn' }) : null;
  const paint = () => {
    const on = Object.hasOwn(app.state.saved, lexi.id);
    save.setAttribute('aria-pressed', String(on));
    save.replaceChildren(icon('heart'), on ? 'Saved' : 'Save');
  };
  if (lexi) {
    save.classList.add('save-btn');
    save.addEventListener('click', () => {
      app.setState(toggleSaved(app.state, lexi.id, app.today), { render: false });
      paint();
    });
    paint();
  }
  const sheet = h('div', { class: 'word-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': name, tabindex: -1 },
    h('div', { class: 'row spread' },
      h('div', { class: 'row' }, h('strong', { class: 'sheet-word' }, name),
        h('button', { class: 'icon-btn', 'aria-label': `Hear ${name}`, onClick: () => { if (app.listening?.playing) app.player.toggle(); speak(name, app.state.voice); } }, icon('speaker'))),
      h('button', { class: 'icon-btn', 'aria-label': 'Close', onClick: onClose }, icon('close'))),
    h('p', { class: 'definition' }, lexi ? [h('span', { class: 'pos' }, `${lexi.pos}. `), lexi.senses[0].def] : word.d),
    lexi ? h('div', { class: 'card-actions' }, save, h('a', { class: 'btn btn-soft', href: `#/word/${encodeURIComponent(lexi.id)}`, onClick: onMore }, 'See more')) : null);
  sheet.addEventListener('keydown', (e) => { if (e.key === 'Escape') onClose(); });
  return [h('div', { class: 'sheet-back', onClick: onClose }), sheet];
}

/** One question after the idea. It can be ignored, and it keeps no score. */
function askBlock(book, idea) {
  const { q, options, answer, why } = idea.ask;
  const feedback = h('div', { role: 'status' });
  const order = shuffled(options.map((label, i) => ({ label, right: i === answer })), fnv1a(`${book.id}/${idea.id}`));
  const buttons = order.map((o) => h('button', { class: 'option', onClick: () => pick(o) }, o.label));
  function pick(o) {
    buttons.forEach((btn, i) => {
      btn.disabled = true;
      btn.classList.add(order[i].right ? 'correct' : order[i] === o ? 'wrong' : 'dim');
    });
    feedback.replaceChildren(h('div', { class: `feedback ${o.right ? 'good' : 'bad'}` }, h('strong', {}, o.right ? 'Right. ' : 'Not quite. '), why));
  }
  return h('div', { class: 'ask stack' },
    h('h2', { class: 'ask-label' }, 'Quick question'), h('p', { class: 'ask-q' }, q), h('div', { class: 'options' }, buttons), feedback);
}

function wordNode(word, text) {
  return h('span', { class: 'w', role: 'button', tabindex: 0, 'aria-haspopup': 'dialog', 'data-word': word.t }, text);
}

function ideaPage(app, book, index, look) {
  const idea = book.ideas[index];
  const ids = book.ideas.map((i) => i.id);
  const keepPlace = () => app.setState(openIdea(app.state, book.id, idea.id), { render: false });
  if (!look) keepPlace();
  const listenHere = (sentence) => { keepPlace(); startListening(app, book, idea.id, sentence); };
  // Back from a word's own page returns to the same line.
  const key = `${book.id}/${idea.id}`;
  if (app.readerLeft?.key === key) app.scrollTo = app.readerLeft.y;
  app.readerLeft = null;

  const words = new Map(idea.words.map((w) => [w.t, w]));
  const sentences = [];
  const text = markWords(idea).map((p) => h('p', { class: 'rt' }, p.map((parts, i) => {
    const s = h('span', { class: 's', 'data-i': sentences.length }, parts.map((x) => (x.word ? wordNode(x.word, x.text) : x.text)));
    sentences.push(s);
    return [i ? ' ' : null, s];
  })));
  const flat = idea.text.flat();
  const mark = (i) => ({ book: book.id, idea: idea.id, text: flat[i] });
  const isMarked = (i) => app.state.books.highlights.some((x) => isHighlight(x, mark(i)));
  sentences.forEach((s, i) => s.classList.toggle('hl', isMarked(i)));

  const bar = h('div', {});
  const controls = h('div', {});
  const dock = h('div', { class: 'reader-dock' }, bar, controls);
  let picked = -1;
  function pick(i) {
    if (picked >= 0) sentences[picked].classList.remove('picked');
    picked = i === picked ? -1 : i;
    if (picked < 0) return bar.replaceChildren();
    sentences[picked].classList.add('picked');
    bar.replaceChildren(h('div', { class: 'sentence-bar', role: 'group', 'aria-label': 'This sentence' },
      h('button', {
        class: 'btn btn-soft', 'aria-label': isMarked(i) ? 'Remove highlight' : null,
        onClick: () => {
          app.setState(toggleHighlight(app.state, mark(i), app.today), { render: false });
          sentences[i].classList.toggle('hl', isMarked(i));
          pick(i);
        },
      }, icon('highlight'), isMarked(i) ? 'Remove' : 'Highlight'),
      book.audio ? h('button', { class: 'btn btn-soft', 'aria-label': 'Listen from here', onClick: () => { pick(i); listenHere(i); } }, icon('speaker'), 'Listen') : ' ',
      h('button', { class: 'icon-btn', 'aria-label': 'Close', onClick: () => pick(i) }, icon('close'))));
  }

  const title = h('h1', { class: 'book-title', tabindex: -1 }, idea.title);
  const next = () => {
    // The clock, not app.today: the day may have changed since the last check.
    app.setState(finishIdea(app.state, book.id, idea, ids, isoDate(app.now())), { render: false });
    if (index + 1 < ids.length) moveTo(app, book.id, ids[index + 1]);
    else turnTo(book.id, 'end');
  };
  const { tool } = idea;
  const article = h('article', { class: 'reader-page' }, title, text,
    tool ? renderTool(tool, {
      values: app.state.books.answers[book.id]?.[tool.id],
      onSave: (field, value) => app.setState(saveAnswer(app.state, book.id, tool.id, field, value), { render: false }),
    }) : null,
    askBlock(book, idea),
    h('div', { class: 'reader-foot' },
      index ? h('button', { class: 'btn', onClick: () => moveTo(app, book.id, ids[index - 1]) }, 'Back') : null,
      h('button', { class: 'btn btn-primary', onClick: next }, index + 1 < ids.length ? 'Next idea' : 'Finish')));
  const listen = book.audio ? h('button', {
    class: 'icon-btn',
    'aria-label': 'Listen',
    onClick: () => (app.listening ? stopListening(app) : listenHere()),
  }, icon('speaker')) : null;
  const top = topRow(app, book.id, {
    place: `Idea ${index + 1} of ${ids.length}`, on: index + 1, of: ids.length, tools: [listen, sizeButton(app, article)],
  });
  const view = h('section', { class: 'view reader' }, top, article, dock);

  function openWord(el) {
    if (picked >= 0) pick(picked);
    const parts = wordSheet(app, words.get(el.dataset.word), {
      onClose: () => {
        parts.forEach((p) => p.remove());
        article.inert = top.inert = false;
        el.focus({ preventScroll: true });
      },
      onMore: () => { app.readerLeft = { key, y: window.scrollY }; },
    });
    article.inert = top.inert = true;
    view.append(...parts);
    parts[1].focus({ preventScroll: true });
  }
  article.addEventListener('click', (e) => {
    const word = e.target.closest('.w');
    if (word) return openWord(word);
    const s = e.target.closest('.s');
    // A long press selects text on the phone; that is not a tap on the sentence.
    if (s && !String(window.getSelection())) pick(Number(s.dataset.i));
  });
  article.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.w')) { e.preventDefault(); openWord(e.target); }
  });

  // ---- the sentence being read aloud ----
  let spoken = -1;
  const between = (el, whole) => {
    const { top: a, bottom: b } = el.getBoundingClientRect();
    const [from, to] = [top.getBoundingClientRect().bottom, dock.getBoundingClientRect().top];
    return whole ? a >= from && b <= to : b > from && a < to;
  };
  function showSpoken(i) {
    if (i === spoken) return;
    // Keep the voice on screen, unless the reader has scrolled somewhere else.
    const following = view.isConnected && (spoken < 0 ? window.scrollY < 40 : between(sentences[spoken]));
    sentences[spoken]?.classList.remove('now');
    spoken = i;
    if (i < 0) return;
    sentences[i].classList.add('now');
    if (following && !between(sentences[i], true)) {
      window.scrollBy({
        top: sentences[i].getBoundingClientRect().top - window.innerHeight * 0.25,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
    }
  }
  let player = null;
  function paint() {
    const now = app.listening;
    if (!now) player = null;
    else player ||= playerBar(app);
    if (player?.node !== (controls.firstChild || undefined)) controls.replaceChildren(...(player ? [player.node] : []));
    player?.paint();
    listen?.setAttribute('aria-pressed', String(Boolean(now)));
    showSpoken(now?.ideaId === idea.id ? now.sentence : -1);
  }
  app.readerView = { ideaId: idea.id, paint };
  app.onLeave(() => leaveReader(app, book.id));
  paint();

  queueMicrotask(() => title.focus({ preventScroll: true }));
  return view;
}

function endPage(app, book) {
  // An empty place means "start with the first unread idea, or the first one".
  app.setState(openIdea(app.state, book.id, ''), { render: false });
  const progress = app.state.books.progress[book.id];
  const read = book.ideas.filter((i) => progress.read[i.id]).length;
  const all = read === book.ideas.length;
  const unread = ideaToOpen(book, progress);
  const turnBack = (e) => { e.preventDefault(); turnTo(book.id, unread); };
  return h('section', { class: 'view reader' },
    topRow(app, book.id, { on: read, of: book.ideas.length }),
    h('article', { class: 'reader-page' },
      h('h1', { class: 'book-title' }, all ? `You finished ${book.title}` : 'Your plan'),
      all ? null : h('p', { class: 'plain' }, `You've read ${read} of ${book.ideas.length} ideas. `,
        h('a', { class: 'source-link', href: readHref(book.id, unread), onClick: turnBack }, 'Go to the next unread idea')),
      h('p', { class: 'plain' }, 'Three small steps to try. Tick them off as you go; they are also on the book\'s page.'),
      planList(app, book),
      h('h2', { class: 'shelf-title' }, 'Worth knowing'),
      h('p', { class: 'plain' }, book.worth),
      h('div', { class: 'reader-foot' }, h('button', { class: 'btn btn-primary', onClick: () => close(app, book.id) }, 'Done'))));
}

export function render(app, { bookId, ideaId, query }) {
  if (!app.bookIndex.has(bookId)) return bookMissing(app);
  const book = app.bookTexts.get(bookId);
  if (!book) {
    const slot = h('div', {}, h('p', { class: 'loading' }, 'Loading…'));
    const view = h('section', { class: 'view reader' }, topRow(app, bookId), slot);
    const again = () => { if (view.isConnected) app.go(location.hash); };
    app.loadBook(bookId).then(again, () => slot.replaceChildren(
      retry("This book couldn't load. Check your internet connection, then try again.", again)));
    return view;
  }
  if (ideaId === 'end') return endPage(app, book);
  const asked = book.ideas.findIndex((i) => i.id === ideaId);
  // An idea that was renamed or removed: open where the reader left off instead.
  const index = asked >= 0 ? asked : book.ideas.findIndex((i) => i.id === ideaToOpen(book, app.state.books.progress[bookId]));
  return ideaPage(app, book, index, query.has('look'));
}
