// Listening to a book: one sound for the whole app. The reader shows where it is and turns its pages.
import { h, icon } from '../ui.js';
import { isoDate } from '../daily.js';
import { createPlayer } from '../player.js';
import { finishIdea, setReading, SPEEDS } from '../store.js';
import { readHref, turnTo } from './books.js';

// app.listening: { book, ideaId, sentence, playing, waiting, error } while a book is being listened to, or null.
// app.readerView: { ideaId, paint() } for the idea on screen, or null.

const OFFLINE = 'Connect to the internet to listen, or save the audio first.';
const BROKEN = "The audio couldn't load. Check your internet connection, then try again.";

function lockScreen(app, action) {
  const media = navigator.mediaSession;
  if (media) action(media);
}

function showOnLockScreen(app, { book, ideaId }) {
  lockScreen(app, (media) => {
    const n = book.ideas.findIndex((i) => i.id === ideaId) + 1;
    media.metadata = new MediaMetadata({
      title: book.title,
      artist: `Idea ${n} of ${book.ideas.length}`,
      album: 'Lexi',
      artwork: [{ src: new URL(app.bookIndex.get(book.id).cover, document.baseURI).href, sizes: '480x720', type: 'image/png' }],
    });
  });
}

function lockScreenButtons(app, on) {
  const actions = {
    play: () => { if (!app.listening?.playing) playPause(app); },
    pause: () => { if (app.listening?.playing) playPause(app); },
    previoustrack: () => app.player.skip(-1),
    nexttrack: () => app.player.skip(1),
  };
  lockScreen(app, (media) => Object.entries(actions).forEach(([name, run]) => {
    try { media.setActionHandler(name, on ? run : null); } catch { /* this phone has no such button */ }
  }));
}

function playerFor(app) {
  if (app.player) return app.player;
  const during = (fn) => (...args) => { if (app.listening) fn(app.listening, ...args); };
  const paint = () => app.readerView?.paint();
  app.player = createPlayer({
    audio: new Audio(),
    onIdea: during((now, ideaId) => {
      Object.assign(now, { ideaId, sentence: -1 });
      showOnLockScreen(app, now);
      if (app.readerView && app.readerView.ideaId !== ideaId) turnTo(now.book.id, ideaId);
      paint();
    }),
    onSentence: during((now, _, i) => { now.sentence = i; paint(); }),
    onFinish: during(({ book }, ideaId) => {
      const ids = book.ideas.map((i) => i.id);
      app.setState(finishIdea(app.state, book.id, book.ideas[ids.indexOf(ideaId)], ids, isoDate(app.now())), { render: false });
      if (ideaId === ids.at(-1)) {
        stopListening(app);
        turnTo(book.id, 'end');
      }
    }),
    onState: during((now, state) => {
      Object.assign(now, state);
      lockScreen(app, (media) => { media.playbackState = state.playing ? 'playing' : 'paused'; });
      paint();
    }),
  });
  return app.player;
}

/** Call this from a tap: iPhone only lets sound start from one. Without a sentence, the idea's title is read first. */
export function startListening(app, book, ideaId, sentence) {
  const player = playerFor(app);
  if (app.listening?.book.id !== book.id) {
    stopListening(app);
    app.listening = { book, ideaId: '', sentence: -1, playing: false, waiting: false, error: false };
    lockScreenButtons(app, true);
  }
  player.load(book);
  player.setSpeed(app.state.books.speed);
  player.play(ideaId, sentence);
}

export function stopListening(app) {
  if (!app.listening) return;
  app.listening = null;
  app.player.stop();
  lockScreenButtons(app, false);
  lockScreen(app, (media) => { media.metadata = null; media.playbackState = 'none'; });
  app.readerView?.paint();
}

/** Play reads the idea on screen, which may not be the one that was paused. */
export function playPause(app) {
  const { playing, ideaId } = app.listening;
  const shown = app.readerView?.ideaId;
  if (!playing && shown && shown !== ideaId) app.player.play(shown);
  else app.player.toggle();
}

/** Moves to another idea's page, and the sound with it if it is on. */
export function moveTo(app, bookId, ideaId) {
  if (app.listening?.playing) app.player.play(ideaId);
  turnTo(bookId, ideaId);
}

/** Called when a reader page is replaced. Turning a page keeps the sound; going anywhere else stops it. */
export function leaveReader(app, bookId) {
  app.readerView = null;
  const pages = readHref(bookId, '');
  if (!location.hash.startsWith(pages) || location.hash === `${pages}end`) stopListening(app);
}

/** The line of controls at the bottom of the reader. */
export function playerBar(app) {
  const speed = h('button', {
    class: 'icon-btn speed',
    onClick: () => {
      const next = SPEEDS[(SPEEDS.indexOf(app.state.books.speed) + 1) % SPEEDS.length];
      app.setState(setReading(app.state, { speed: next }), { render: false });
      app.player.setSpeed(next);
      paint();
    },
  });
  const toggle = h('button', { class: 'icon-btn play', onClick: () => playPause(app) });
  const note = h('p', { class: 'player-note small', role: 'status' });
  const node = h('div', { class: 'player', role: 'group', 'aria-label': 'Listening' },
    note, speed,
    h('div', { class: 'row' },
      h('button', { class: 'icon-btn', 'aria-label': 'Go back one idea', onClick: () => app.player.skip(-1) }, icon('skipBack')),
      toggle,
      h('button', { class: 'icon-btn', 'aria-label': 'Skip to the next idea', onClick: () => app.player.skip(1) }, icon('skipNext'))));

  function paint() {
    const { playing, waiting, error } = app.listening;
    const { speed: x } = app.state.books;
    speed.textContent = `${x}×`;
    speed.setAttribute('aria-label', `Speed: ${x} times`);
    if (toggle.getAttribute('aria-label') !== (playing ? 'Pause' : 'Play')) {
      toggle.setAttribute('aria-label', playing ? 'Pause' : 'Play');
      toggle.replaceChildren(icon(playing ? 'pause' : 'play'));
    }
    const offline = navigator.onLine === false;
    const text = error ? (offline ? OFFLINE : BROKEN) : waiting ? (offline ? OFFLINE : 'Loading…') : '';
    if (note.textContent !== text) note.textContent = text;
    note.classList.toggle('late', waiting && !offline);
  }
  paint();
  return { node, paint };
}
