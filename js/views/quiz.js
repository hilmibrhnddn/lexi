// Daily quiz: five questions; answers feed spaced repetition.
import { h, viewHeader } from '../ui.js';
import { buildDailyQuiz } from '../quiz.js';
import { recordQuizAnswer, markQuizDone } from '../store.js';
import { choiceQuestion } from './choice.js';

export function render(app) {
  const questions = buildDailyQuiz(app.words, app.state, app.today, Math.random);
  const body = h('div', { class: 'stack' });
  let score = 0;
  const missed = [];

  function show(i) {
    if (i >= questions.length) return finish();
    const q = questions[i];
    body.replaceChildren(choiceQuestion(app, q, i, questions.length, {
      title: 'Daily quiz',
      onAnswer: (correct) => {
        if (correct) score++;
        else missed.push(q.wordId);
        app.setState(recordQuizAnswer(app.state, q.wordId, correct, app.today), { render: false });
      },
      onNext: () => show(i + 1),
    }));
    window.scrollTo(0, 0);
  }

  function finish() {
    app.setState(markQuizDone(app.state, app.today), { render: false });
    const n = questions.length;
    body.replaceChildren(h('div', { class: 'card stack quiz-result' },
      h('p', { class: 'eyebrow' }, 'Quiz complete'),
      h('p', { class: 'big-number' }, `${score}/${n}`),
      h('p', {}, score === n ? 'Perfect! Words that were due for review will now wait longer.'
        : 'Missed words come back tomorrow so they stick.'),
      missed.length ? h('div', {},
        h('p', { class: 'block-title' }, 'Words to review'),
        h('div', { class: 'wrap' }, missed.map((id) => h('a', { class: 'chip', href: `#/word/${encodeURIComponent(id)}` }, app.byId.get(id).w)))) : null,
      h('a', { class: 'btn btn-primary btn-block', href: '#/practice' }, 'Done')));
  }

  show(0);
  return h('section', { class: 'view' }, viewHeader('Daily quiz', { back: '#/practice' }), body);
}
