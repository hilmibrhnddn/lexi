// Hangman: guess the word from its meaning.
import { h, viewHeader } from '../ui.js';
import { newHangman, guessLetter, hangmanStatus, maskedWord, pickHangmanWord } from '../games.js';
import { wordPool } from '../daily.js';
import { recordGame } from '../store.js';

const PARTS = [
  '<circle cx="104" cy="44" r="12"/>',
  '<path d="M104 56v40"/>',
  '<path d="M104 66l-18 16"/>',
  '<path d="M104 66l18 16"/>',
  '<path d="M104 96l-16 26"/>',
  '<path d="M104 96l16 26"/>',
];

function figure(lives) {
  const shown = PARTS.slice(0, 6 - lives).join('');
  return `<svg viewBox="0 0 150 150" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" aria-hidden="true">
    <path d="M20 140h70M40 140V14h64v18"/>${shown}</svg>`;
}

function pickWord(app, previous) {
  const seen = app.state.history.map((x) => app.byId.get(x.id));
  return pickHangmanWord(seen, wordPool(app.words, app.state.level, app.state.topics), previous && previous.id);
}

export function render(app) {
  const body = h('div', { class: 'stack' });
  let word;
  let game;
  let recorded = false;

  function start() {
    word = pickWord(app, word);
    game = newHangman(word);
    recorded = false;
    paint();
  }

  function guess(letter) {
    if (hangmanStatus(game) !== 'playing') return;
    game = guessLetter(game, letter);
    paint();
  }

  function paint() {
    const status = hangmanStatus(game);
    if (status !== 'playing' && !recorded) {
      recorded = true;
      app.setState(recordGame(app.state, 'hangman', { won: status === 'won' }), { render: false });
    }
    const fig = h('div', { class: 'hangman-figure' });
    fig.innerHTML = figure(game.lives);
    const key = (l) => {
      const used = game.guessed.includes(l);
      const hit = used && game.answer.includes(l);
      return h('button', {
        class: `key${used ? (hit ? ' hit' : ' miss') : ''}`, 'data-key': l, disabled: used || status !== 'playing',
        'aria-label': l, onClick: () => guess(l),
      }, l);
    };
    const keys = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map((row) => h('div', { class: 'key-row' }, row.split('').map(key)));
    const letters = maskedWord(game).map((ch, i) => h('span', {}, status === 'lost' ? game.answer[i] : ch || '\u00a0'));
    body.replaceChildren(
      h('div', { class: 'hangman stack', 'data-word': app.testMode ? game.answer : null },
        fig,
        h('div', { class: 'masked', 'aria-label': 'Word' }, letters),
        h('div', { class: 'hint' },
          h('p', { class: 'eyebrow' }, `Hint · ${word.pos}`),
          h('p', { class: 'definition', style: { fontSize: '18px' } }, word.senses[0].def)),
        status === 'playing'
          ? h('p', { class: 'muted', style: { textAlign: 'center' } }, `${game.lives} ${game.lives === 1 ? 'try' : 'tries'} left`)
          : h('div', { class: 'card stack hangman-result' },
            h('p', { class: 'eyebrow' }, status === 'won' ? 'You got it!' : 'Out of tries'),
            h('p', {}, status === 'won' ? 'Nicely done. ' : 'The word was ',
              h('a', { href: `#/word/${encodeURIComponent(word.id)}`, style: { fontWeight: 700 } }, word.w), '.'),
            h('button', { class: 'btn btn-primary btn-block', onClick: start }, 'Play again')),
        h('div', { class: 'keyboard' }, keys)));
  }

  const onKey = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^[a-z]$/i.test(e.key)) guess(e.key.toLowerCase());
  };
  window.addEventListener('keydown', onKey);
  app.onLeave(() => window.removeEventListener('keydown', onKey));

  start();
  return h('section', { class: 'view' }, viewHeader('Hangman', { back: '#/practice' }), body);
}
