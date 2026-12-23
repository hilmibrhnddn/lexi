// Practice hub: daily quiz and games.
import { h, icon, viewHeader } from '../ui.js';
import { dueIds } from '../srs.js';
import { quizIdeas } from '../books.js';

export function render(app) {
  const done = Boolean(app.state.activity[app.today] && app.state.activity[app.today].quiz);
  const due = dueIds(app.state.srs, app.today).filter((id) => app.byId.has(id)).length;
  const { hangman, gaps, relay, trivia } = app.state.games;
  const { srs } = app.state.books;
  const dueIdeas = quizIdeas(app.books, app.state.books, app.today, Infinity).filter((i) => srs[`${i.bookId}/${i.ideaId}`]?.due <= app.today).length;

  const game = (href, badge, title, text, stat) => h('a', { class: 'card card-link game-card', href },
    h('span', { class: 'badge' }, badge),
    h('span', { class: 'grow' }, h('h3', {}, title), h('p', { class: 'muted small' }, text),
      stat ? h('p', { class: 'small', style: { marginTop: '4px', fontWeight: 600 } }, stat) : null),
    icon('next'));

  return h('section', { class: 'view' },
    viewHeader('Practice'),
    h('div', { class: 'card stack' },
      h('p', { class: 'eyebrow' }, done ? 'Done today ✓' : 'Daily quiz'),
      h('h2', { style: { font: '600 24px/1.2 var(--serif)' } }, done ? 'Nice work today' : 'About 1 minute'),
      h('p', { class: 'muted' }, due
        ? `${due} word${due === 1 ? '' : 's'} due for review. Words you miss come back sooner; words you know wait longer.`
        : 'Five quick questions on your words. Words you miss come back sooner; words you know wait longer.'),
      h('a', { class: `btn ${done ? 'btn-soft' : 'btn-primary'} btn-block`, href: '#/practice/quiz' },
        done ? 'Practise again' : 'Start quiz')),
    app.books.length ? game('#/practice/books', 'B', 'Book quiz', "Up to 5 questions on the ideas you've read.",
      dueIdeas ? `${dueIdeas} idea${dueIdeas === 1 ? '' : 's'} due for review` : null) : null,
    h('p', { class: 'section-title' }, 'Games'),
    game('#/practice/hangman', 'H', 'Hangman', 'Guess the word from its meaning, one letter at a time.',
      hangman.played ? `Won ${hangman.won} of ${hangman.played}` : null),
    game('#/practice/gaps', 'a_c', 'Fill the Gap', 'Pick the word that completes the sentence. 10 rounds.',
      gaps.best ? `Best: ${gaps.best}/10` : null),
    game('#/practice/relay', '60', 'Word Relay', '60 seconds. Each right answer buys you 2 more; a miss costs 3.',
      relay.best ? `Best: ${relay.best}` : null),
    game('#/practice/trivia', '?', 'Trivia', '10 questions about the facts. See how much you remember.',
      trivia.played ? `Best: ${trivia.best}/10` : null),
  );
}
