// Progress: streak, counts, last 30 days, game bests.
import { h, viewHeader, formatDate } from '../ui.js';
import { summary } from '../stats.js';

export function render(app) {
  const s = summary(app.state, app.today);
  const { hangman, gaps, relay } = app.state.games;
  const stat = (n, label) => h('div', { class: 'stat' }, h('div', { class: 'n' }, n), h('div', { class: 'l' }, label));

  return h('section', { class: 'view' },
    viewHeader('Progress'),
    h('div', { class: 'card streak row' },
      h('div', { class: 'big-number' }, String(s.streak)),
      h('div', {},
        h('p', { style: { fontWeight: 600, fontSize: '18px' } }, 'day streak'),
        h('p', { class: 'muted small' }, `Best: ${s.best} ${s.best === 1 ? 'day' : 'days'}`),
        h('p', { class: 'muted small' }, s.streak ? 'Open today\'s word or do the quiz to keep it going.' : 'Open today\'s word to start a streak.'))),
    h('div', { class: 'stat-grid' },
      stat(String(s.seen), 'Words seen'),
      stat(String(s.learned), 'Learned'),
      stat(String(s.saved), 'Saved'),
      stat(s.accuracy === null ? '—' : `${s.accuracy}%`, 'Quiz accuracy')),
    h('div', { class: 'card stack' },
      h('p', { class: 'block-title' }, 'Last 30 days'),
      h('div', { class: 'days' }, s.last30.map((d) => h('span', {
        class: `day${d.active ? ' on' : ''}${d.date === app.today ? ' today' : ''}`,
        title: formatDate(d.date), 'aria-label': `${formatDate(d.date)}${d.active ? ', active' : ''}`,
      })))),
    h('p', { class: 'section-title' }, 'Games'),
    h('div', { class: 'list' },
      h('div', { class: 'list-item' }, h('span', { class: 'grow' }, 'Hangman'), h('span', { class: 'trail' }, `Won ${hangman.won} of ${hangman.played}`)),
      h('div', { class: 'list-item' }, h('span', { class: 'grow' }, 'Fill the Gap'), h('span', { class: 'trail' }, `Best ${gaps.best}/10`)),
      h('div', { class: 'list-item' }, h('span', { class: 'grow' }, 'Word Relay'), h('span', { class: 'trail' }, `Best ${relay.best}`))),
    h('p', { class: 'muted small' }, 'A word counts as learned once you have answered it right in the quiz four times in a row.'),
  );
}
