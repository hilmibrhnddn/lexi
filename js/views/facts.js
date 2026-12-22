// Facts: the fact of the day and a scrolling list, filtered by subject or Saved.
import { h, icon, viewHeader } from '../ui.js';
import { SUBJECTS } from '../constants.js';
import { dailyFact } from '../daily.js';
import { factFeed } from '../facts.js';

const PAGE = 20;

export const subjectLabel = (id) => SUBJECTS.find((s) => s.id === id)?.label || '';

const factHref = (id) => `#/fact/${encodeURIComponent(id)}`;

function row(app, fact) {
  return h('a', { class: 'list-item fact-item', href: factHref(fact.id), 'data-id': fact.id },
    h('span', { class: 'grow' },
      h('span', { class: 'eyebrow', style: { display: 'block' } }, subjectLabel(fact.subject)),
      h('span', { class: 'title', style: { display: 'block' } }, fact.title),
      h('span', { class: 'sub fact-hook', style: { display: 'block' } }, fact.hook)),
    Object.hasOwn(app.state.facts.read, fact.id)
      ? h('span', { class: 'read-tick', role: 'img', 'aria-label': 'Read' }, icon('check'))
      : null);
}

export function render(app, { query }) {
  const header = viewHeader('Facts');
  if (app.factsError) {
    return h('section', { class: 'view' }, header,
      h('p', { class: 'empty' }, "Facts couldn't load. Open Lexi with internet once, then try again."));
  }
  if (!app.facts.length) {
    return h('section', { class: 'view' }, header, h('p', { class: 'empty' }, 'No facts yet.'));
  }

  const asked = query.get('s');
  const filter = asked === 'saved' || SUBJECTS.some((s) => s.id === asked && app.facts.some((f) => f.subject === s.id)) ? asked : 'all';
  const have = new Set(app.facts.map((f) => f.subject));
  const chips = [['all', 'All'], ...SUBJECTS.filter((s) => have.has(s.id)).map((s) => [s.id, s.label]), ['saved', 'Saved']];
  const chipRow = h('div', { class: 'wrap fact-chips', role: 'group', 'aria-label': 'Subject' },
    chips.map(([id, label]) => h('button', {
      class: 'chip', 'data-subject': id, 'aria-pressed': String(id === filter),
      onClick: () => app.go(id === 'all' ? '#/facts' : `#/facts?s=${id}`),
    }, label)));

  const daily = dailyFact(app.facts, app.today);
  const showDaily = filter !== 'saved' && daily && (filter === 'all' || filter === daily.subject);
  const dailyCard = showDaily
    ? h('a', { class: 'card card-link fact-card daily', href: factHref(daily.id), 'data-id': daily.id },
      h('p', { class: 'eyebrow' }, `Fact of the day · ${subjectLabel(daily.subject)}`),
      h('h2', {}, daily.title),
      h('p', { class: 'fact-hook' }, daily.hook))
    : null;

  const feed = factFeed(app.facts, {
    subject: filter,
    read: app.state.facts.read,
    saved: app.state.facts.saved,
    date: app.today,
    excludeId: showDaily ? daily.id : null,
  });

  let body;
  if (!feed.length) {
    body = h('p', { class: 'empty' }, filter === 'saved'
      ? 'No saved facts yet. Tap the bookmark on a fact to save it.'
      : 'No facts here yet.');
  } else {
    let shown = 0;
    const list = h('div', { class: 'list fact-list' });
    const sentinel = h('div', { class: 'fact-sentinel', 'aria-hidden': 'true' });
    const moreBtn = h('button', { class: 'btn btn-soft btn-block fact-more' }, 'Show more facts');
    let observer = null;
    const more = () => {
      const next = feed.slice(shown, shown + PAGE);
      shown += next.length;
      list.append(...next.map((f) => row(app, f)));
      if (shown >= feed.length) {
        moreBtn.remove();
        sentinel.remove();
        if (observer) observer.disconnect();
      } else if (observer) {
        // It only reports changes, and a fast scroll can put the sentinel back in view before it
        // sees it leave. Observing afresh reports where the sentinel is now.
        observer.unobserve(sentinel);
        observer.observe(sentinel);
      }
    };
    moreBtn.addEventListener('click', more);
    more();
    body = h('div', { class: 'stack' }, list, shown < feed.length ? [moreBtn, sentinel] : null);
    if (shown < feed.length && typeof IntersectionObserver === 'function') {
      observer = new IntersectionObserver((entries) => {
        if (entries.some((e) => e.isIntersecting) && shown < feed.length) more();
      });
      observer.observe(sentinel);
      app.onLeave(() => observer.disconnect());
    }
  }

  return h('section', { class: 'view' }, header, chipRow, dailyCard, body);
}
