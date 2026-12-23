// Today: the daily word, unlimited extra words, and the last few daily words.
import { h, icon, formatDate } from '../ui.js';
import { dailyWord, recentDailyWords, pickExtraWord } from '../daily.js';
import { recordView } from '../store.js';
import { wordCard } from './wordCard.js';
import { todayBook } from './books.js';

export function render(app) {
  const { level, topics } = app.state;
  const word = dailyWord(app.words, level, topics, app.today);
  app.setState(recordView(app.state, word.id, app.today, 'daily'), { render: false });

  const extraSlot = h('div', { class: 'extra-slot' });
  const next = () => {
    const seen = new Set(app.state.history.map((x) => x.id));
    const extra = pickExtraWord(app.words, level, topics, seen, Math.random);
    app.setState(recordView(app.state, extra.id, app.today, 'extra'), { render: false });
    extraSlot.replaceChildren(wordCard(app, extra, { headline: 'Another word', kind: 'extra' }));
    extraSlot.firstChild.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const recent = recentDailyWords(app.words, level, topics, app.today, 4).slice(1);

  return h('section', { class: 'view' },
    wordCard(app, word, { headline: `Word of the day · ${formatDate(app.today)}`, kind: 'today' }),
    h('button', { class: 'btn btn-soft btn-block', onClick: next }, icon('shuffle'), 'Next word'),
    extraSlot,
    todayBook(app),
    h('p', { class: 'section-title' }, 'Recent words'),
    h('div', { class: 'recent' }, recent.map((r) => h('a', { href: `#/word/${encodeURIComponent(r.word.id)}` },
      h('div', { class: 'd' }, formatDate(r.date, { weekday: 'short', day: 'numeric' })),
      h('div', { class: 'w' }, r.word.w)))),
  );
}
