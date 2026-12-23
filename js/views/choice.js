// A multiple-choice question with right/wrong feedback, shared by the quizzes and Fill the Gap.
import { h } from '../ui.js';
import { lookHref } from './books.js';

const ASK = {
  meaning: 'What does this word mean?',
  word: 'Which word has this meaning?',
  gap: 'Which word fills the gap?',
  trivia: 'Pick the right answer.',
};

export function promptNode(q) {
  if (q.type === 'book') return h('h2', { class: 'prompt def' }, q.prompt);
  return q.type === 'meaning' || q.type === 'trivia' ? h('h2', { class: 'prompt' }, q.prompt) : h('p', { class: 'prompt def' }, q.prompt);
}

export function optionButton(app, q, o, onPick) {
  return h('button', {
    class: 'option',
    'data-id': o.id,
    'data-answer': app.testMode && o.id === q.answerId ? 'true' : null,
    onClick: onPick,
  }, o.label);
}

/**
 * Renders question `q` (index i of total). onAnswer(correct) runs once when an option is picked;
 * onNext runs from the Next button shown after answering.
 */
export function choiceQuestion(app, q, i, total, { onAnswer, onNext, title }) {
  const word = q.wordId ? app.byId.get(q.wordId) : null;
  const fact = q.factId ? app.factById.get(q.factId) : null;
  const explain = () => {
    if (q.type === 'book') return [`${q.why} `, h('a', { href: lookHref(q.bookId, q.ideaId) }, 'Read the idea')];
    if (fact) return h('a', { href: `#/fact/${encodeURIComponent(fact.id)}` }, `Read the fact: ${fact.title}`);
    return [h('a', { href: `#/word/${encodeURIComponent(word.id)}` }, word.w), ` — ${word.senses[0].def}`];
  };
  const feedback = h('div', { class: 'stack' });
  const buttons = q.options.map((o) => optionButton(app, q, o, () => pick(o.id)));
  let answered = false;

  function pick(id) {
    if (answered) return;
    answered = true;
    const correct = id === q.answerId;
    buttons.forEach((btn) => {
      btn.disabled = true;
      if (btn.dataset.id === q.answerId) btn.classList.add('correct');
      else if (btn.dataset.id === id) btn.classList.add('wrong');
      else btn.classList.add('dim');
    });
    onAnswer(correct);
    feedback.replaceChildren(
      h('div', { class: `feedback ${correct ? 'good' : 'bad'}` },
        h('strong', {}, correct ? 'Right! ' : 'Not quite. '),
        explain()),
      h('button', { class: 'btn btn-primary btn-block', onClick: onNext }, i + 1 < total ? 'Next' : 'See results'),
    );
  }

  return h('div', { class: 'stack' },
    h('div', { class: 'progress-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': i },
      h('span', { style: { width: `${(i / total) * 100}%` } })),
    h('div', { class: 'question stack', 'data-index': i, 'data-word': q.wordId, 'data-fact': q.factId, 'data-book': q.bookId, 'data-idea': q.ideaId },
      h('p', { class: 'eyebrow' }, `${title} · ${i + 1} of ${total}`),
      h('p', { class: 'muted' }, q.type === 'book' ? `From ${app.bookIndex.get(q.bookId).title}` : ASK[q.type]),
      promptNode(q),
      h('div', { class: 'options' }, buttons)),
    feedback);
}
