// Word Relay: 60 seconds; each right answer adds 2s, each miss costs 3s.
import { h, viewHeader } from '../ui.js';
import { RELAY, newRelay, relayAnswer, relayOver } from '../games.js';
import { makeQuestion, shuffleWith } from '../quiz.js';
import { wordPool } from '../daily.js';
import { recordGame } from '../store.js';
import { optionButton } from './choice.js';

export function render(app) {
  const body = h('div', { class: 'stack' });
  let run = null;
  let deadline = 0;
  let paused = null;
  let timer = null;
  let queue = [];
  let deltaText = '';

  const remaining = () => Math.max(0, (deadline - Date.now()) / 1000);

  function stop() {
    clearInterval(timer);
    timer = null;
  }

  function intro() {
    stop();
    body.replaceChildren(h('div', { class: 'card stack' },
      h('p', { class: 'eyebrow' }, 'How to play'),
      h('p', {}, `Read the meaning and tap the word. You start with ${RELAY.start} seconds. A right answer adds ${RELAY.bonus}, a miss takes ${RELAY.penalty}.`),
      app.state.games.relay.best ? h('p', { class: 'muted' }, `Your best: ${app.state.games.relay.best}`) : null,
      h('button', { class: 'btn btn-primary btn-block', onClick: start }, 'Start')));
  }

  function start() {
    run = newRelay();
    deadline = Date.now() + run.timeLeft * 1000;
    queue = shuffleWith(wordPool(app.words, app.state.level, app.state.topics), Math.random);
    deltaText = '';
    timer = setInterval(tick, 200);
    ask();
  }

  function tick() {
    if (!run) return;
    run = { ...run, timeLeft: remaining() };
    const clock = body.querySelector('.timer');
    if (clock) {
      clock.textContent = `${Math.ceil(run.timeLeft)}s`;
      clock.classList.toggle('low', run.timeLeft <= 10);
    }
    if (relayOver(run)) finish();
  }

  function ask() {
    if (!queue.length) queue = shuffleWith(wordPool(app.words, app.state.level, app.state.topics), Math.random);
    const q = makeQuestion('word', queue.pop(), app.words, Math.random);
    const answer = (id) => {
      run = relayAnswer({ ...run, timeLeft: remaining() }, id === q.answerId);
      deadline = Date.now() + run.timeLeft * 1000;
      deltaText = id === q.answerId ? `+${RELAY.bonus}s` : `−${RELAY.penalty}s`;
      if (relayOver(run)) finish();
      else ask();
    };
    const left = Math.ceil(remaining());
    body.replaceChildren(
      h('div', { class: 'score-line' },
        h('span', { class: `timer${left <= 10 ? ' low' : ''}` }, `${left}s`),
        h('span', { class: `delta ${deltaText.startsWith('+') ? 'good' : 'bad'}`, 'aria-live': 'polite' }, deltaText),
        h('span', {}, `Score ${run.score}`)),
      h('div', { class: 'question stack', 'data-word': q.wordId },
        h('p', { class: 'muted' }, 'Which word has this meaning?'),
        h('p', { class: 'prompt def' }, q.prompt),
        h('div', { class: 'options' }, q.options.map((o) => optionButton(app, q, o, () => answer(o.id))))));
  }

  function finish() {
    stop();
    const score = run.score;
    run = null;
    app.setState(recordGame(app.state, 'relay', { score }), { render: false });
    body.replaceChildren(h('div', { class: 'card stack relay-result' },
      h('p', { class: 'eyebrow' }, "Time's up"),
      h('p', { class: 'big-number' }, String(score)),
      h('p', { class: 'muted' }, `Best: ${app.state.games.relay.best}`),
      h('button', { class: 'btn btn-primary btn-block', onClick: start }, 'Play again'),
      h('a', { class: 'btn btn-ghost btn-block', href: '#/practice' }, 'Back to Practice')));
  }

  const onVisibility = () => {
    if (!run) return;
    if (document.visibilityState === 'hidden') {
      paused = remaining();
      stop();
    } else if (paused !== null) {
      deadline = Date.now() + paused * 1000;
      paused = null;
      timer = setInterval(tick, 200);
    }
  };
  document.addEventListener('visibilitychange', onVisibility);
  app.onLeave(() => {
    stop();
    document.removeEventListener('visibilitychange', onVisibility);
  });

  intro();
  return h('section', { class: 'view' }, viewHeader('Word Relay', { back: '#/practice' }), body);
}
