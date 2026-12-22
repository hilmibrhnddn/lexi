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
  // The run lives on app, so leaving to read a fact does not lose it.
  let run = null;

  function start() {
    run = { questions: buildTrivia(app.facts, Math.random, ROUNDS), index: 0, score: 0, answered: false };
    app.triviaRun = run;
    show(0);
  }

  // An answered question is not asked again, so it cannot score twice.
  function resume() {
    run = app.triviaRun;
    show(run.answered ? run.index + 1 : run.index);
  }

  function show(i) {
    const { questions } = run;
    if (i >= questions.length) return finish();
    run.index = i;
    run.answered = false;
    body.replaceChildren(choiceQuestion(app, questions[i], i, questions.length, {
      title: 'Trivia',
      onAnswer: (correct) => {
        run.answered = true;
        if (correct) run.score++;
      },
      onNext: () => show(i + 1),
    }));
    window.scrollTo(0, 0);
  }

  function finish() {
    const { questions, score } = run;
    app.triviaRun = null;
    app.setState(recordGame(app.state, 'trivia', { score }), { render: false });
    body.replaceChildren(h('div', { class: 'card stack trivia-result' },
      h('p', { class: 'eyebrow' }, 'Trivia complete'),
      h('p', { class: 'big-number' }, `${score}/${questions.length}`),
      h('p', { class: 'muted' }, `Best: ${app.state.games.trivia.best}`),
      h('button', { class: 'btn btn-primary btn-block', onClick: start }, 'Play again'),
      h('a', { class: 'btn btn-ghost btn-block', href: '#/practice' }, 'Done')));
  }

  if (app.triviaRun?.questions.every((q) => app.factById.has(q.factId))) resume();
  else start();
  return h('section', { class: 'view' }, header, body);
}
