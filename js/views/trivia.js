// Trivia: ten questions from the facts.
import { h, viewHeader } from '../ui.js';
import { buildTrivia } from '../trivia.js';
import { recordGame } from '../store.js';
import { choiceQuestion } from './choice.js';

const ROUNDS = 10;

export function render(app) {
  const header = viewHeader('Trivia', { back: '#/practice' });
  if (app.factsError) {
    return h('section', { class: 'view' }, header,
      h('p', { class: 'empty' }, "Facts couldn't load. Open Lexi with internet once, then try again."));
  }
  if (!app.facts.length) return h('section', { class: 'view' }, header, h('p', { class: 'empty' }, 'No facts yet.'));

  const body = h('div', { class: 'stack' });
  let questions = [];
  let score = 0;

  function start() {
    questions = buildTrivia(app.facts, Math.random, ROUNDS);
    score = 0;
    show(0);
  }

  function show(i) {
    if (i >= questions.length) return finish();
    body.replaceChildren(choiceQuestion(app, questions[i], i, questions.length, {
      title: 'Trivia',
      onAnswer: (correct) => { if (correct) score++; },
      onNext: () => show(i + 1),
    }));
    window.scrollTo(0, 0);
  }

  function finish() {
    app.setState(recordGame(app.state, 'trivia', { score }), { render: false });
    body.replaceChildren(h('div', { class: 'card stack trivia-result' },
      h('p', { class: 'eyebrow' }, 'Trivia complete'),
      h('p', { class: 'big-number' }, `${score}/${questions.length}`),
      h('p', { class: 'muted' }, `Best: ${app.state.games.trivia.best}`),
      h('button', { class: 'btn btn-primary btn-block', onClick: start }, 'Play again'),
      h('a', { class: 'btn btn-ghost btn-block', href: '#/practice' }, 'Done')));
  }

  start();
  return h('section', { class: 'view' }, header, body);
}
