// Fill the Gap: ten example sentences with the word blanked out.
import { h, viewHeader } from '../ui.js';
import { makeQuestion, gapSentence, shuffleWith } from '../quiz.js';
import { wordPool } from '../daily.js';
import { recordGame } from '../store.js';
import { choiceQuestion } from './choice.js';

const ROUNDS = 10;

function pickWords(app) {
  const ids = [];
  const add = (w) => { if (w && !ids.includes(w.id) && gapSentence(w)) ids.push(w.id); };
  shuffleWith(app.state.history.map((x) => app.byId.get(x.id)), Math.random).forEach(add);
  for (const w of shuffleWith(wordPool(app.words, app.state.level, app.state.topics), Math.random)) {
    if (ids.length >= ROUNDS * 3) break;
    add(w);
  }
  return shuffleWith(ids.slice(0, Math.max(ROUNDS * 2, ids.length)), Math.random).slice(0, ROUNDS)
    .map((id) => app.byId.get(id));
}

export function render(app) {
  const body = h('div', { class: 'stack' });
  let words = [];
  let score = 0;

  function start() {
    words = pickWords(app);
    score = 0;
    show(0);
  }

  function show(i) {
    if (i >= words.length) return finish();
    const q = makeQuestion('gap', words[i], app.words, Math.random);
    body.replaceChildren(choiceQuestion(app, q, i, words.length, {
      title: 'Fill the Gap',
      onAnswer: (correct) => { if (correct) score++; },
      onNext: () => show(i + 1),
    }));
    window.scrollTo(0, 0);
  }

  function finish() {
    app.setState(recordGame(app.state, 'gaps', { score }), { render: false });
    body.replaceChildren(h('div', { class: 'card stack gaps-result' },
      h('p', { class: 'eyebrow' }, 'Your score'),
      h('p', { class: 'big-number' }, `${score}/${words.length}`),
      h('p', { class: 'muted' }, `Best: ${app.state.games.gaps.best}/${ROUNDS}`),
      h('button', { class: 'btn btn-primary btn-block', onClick: start }, 'Play again'),
      h('a', { class: 'btn btn-ghost btn-block', href: '#/practice' }, 'Back to Practice')));
  }

  start();
  return h('section', { class: 'view' }, viewHeader('Fill the Gap', { back: '#/practice' }), body);
}
