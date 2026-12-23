// Progress: streak, counts, last 30 days, game bests.
import { h, viewHeader, formatDate } from '../ui.js';
import { summary } from '../stats.js';

export function render(app) {
  const s = summary(app.state, app.today, new Set(app.facts.map((f) => f.id)), app.booksError ? undefined : app.bookIndex);
  const { goal } = app.state.books;
  const line = (label, value) => h('div', { class: 'list-item' }, h('span', { class: 'grow' }, label), h('span', { class: 'trail' }, value));
  const { hangman, gaps, relay, trivia } = app.state.games;
  const stat = (n, label) => h('div', { class: 'stat' }, h('div', { class: 'n' }, n), h('div', { class: 'l' }, label));

  return h('section', { class: 'view' },
    viewHeader('Progress', { back: '#/today' }),
    h('div', { class: 'card streak row' },
      h('div', { class: 'big-number' }, String(s.streak)),
      h('div', {},
        h('p', { style: { fontWeight: 600, fontSize: '18px' } }, 'day streak'),
        h('p', { class: 'muted small' }, `Best: ${s.best} ${s.best === 1 ? 'day' : 'days'}`),
        h('p', { class: 'muted small' }, s.streak ? 'Open today\'s word, do the quiz or read an idea to keep it going.' : 'Open today\'s word to start a streak.'))),
    h('div', { class: 'stat-grid' },
      stat(String(s.seen), 'Words seen'),
      stat(String(s.learned), 'Learned'),
      stat(String(s.saved), 'Saved'),
      stat(s.accuracy === null ? '—' : `${s.accuracy}%`, 'Quiz accuracy'),
      stat(String(s.factsRead), 'Facts read'),
      stat(String(s.factsSaved), 'Facts saved')),
    h('div', { class: 'card stack' },
      h('p', { class: 'block-title' }, 'Last 30 days'),
      h('div', { class: 'days' }, s.last30.map((d) => h('span', {
        class: `day${d.active ? ' on' : ''}${d.date === app.today ? ' today' : ''}`,
        title: formatDate(d.date), 'aria-label': `${formatDate(d.date)}${d.active ? ', active' : ''}`,
      })))),
    h('p', { class: 'section-title' }, 'Books'),
    h('div', { class: 'list book-stats' },
      line('Books finished', String(s.booksFinished)),
      line('Ideas read', String(s.ideasRead)),
      line('Read today', goal ? `${s.minutesToday} of ${goal} min` : `${s.minutesToday} min`)),
    h('p', { class: 'section-title' }, 'Games'),
    h('div', { class: 'list' },
      line('Hangman', `Won ${hangman.won} of ${hangman.played}`),
      line('Fill the Gap', `Best ${gaps.best}/10`),
      line('Word Relay', `Best ${relay.best}`),
      line('Trivia', `Best ${trivia.best}/10`)),
    h('p', { class: 'muted small' }, "A word counts as learned once you've answered it right on four review days in a row."),
  );
}
