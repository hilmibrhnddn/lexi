// A single fact: what it is, key points, an example, a source link and a save button.
import { h, icon, toast } from '../ui.js';
import { markFactRead, toggleFactSaved } from '../store.js';
import { subjectLabel } from './facts.js';

function back(app) {
  if (window.history.length > 1) window.history.back();
  else app.go('#/facts');
}

function part(title, ...content) {
  return h('div', { class: 'fact-part' }, h('p', { class: 'block-title' }, title), ...content);
}

export function render(app, { id }) {
  const fact = app.factById.get(id);
  const header = h('div', { class: 'view-header' },
    h('button', { class: 'icon-btn back', 'aria-label': 'Back', onClick: () => back(app) }, icon('back')),
    fact ? null : h('h1', {}, 'Fact not found'));
  if (!fact) {
    return h('section', { class: 'view' }, header,
      h('p', { class: 'muted' }, 'That fact is not in Lexi.'),
      h('a', { class: 'btn btn-soft', href: '#/facts' }, 'Back to Facts'));
  }
  app.setState(markFactRead(app.state, fact.id, app.today), { render: false });

  const saveBtn = h('button', { class: 'btn save-btn' });
  const paintSave = () => {
    const on = Object.hasOwn(app.state.facts.saved, fact.id);
    saveBtn.setAttribute('aria-pressed', String(on));
    saveBtn.replaceChildren(icon('words'), on ? 'Saved' : 'Save');
  };
  saveBtn.addEventListener('click', () => {
    app.setState(toggleFactSaved(app.state, fact.id, app.today), { render: false });
    paintSave();
    toast(Object.hasOwn(app.state.facts.saved, fact.id) ? 'Saved to Facts' : 'Removed from Saved facts');
  });
  paintSave();

  const src = fact.source || {};
  const place = [src.chapter, src.section, src.heading && src.heading !== src.section ? src.heading : null].filter(Boolean).join(' · ');
  const from = [src.book, place].filter(Boolean).join(', ');
  const credit = [src.publisher, src.licence].filter(Boolean).join(' · ');

  return h('section', { class: 'view' }, header,
    h('article', { class: 'card fact-page', 'data-id': fact.id },
      h('p', { class: 'eyebrow' }, subjectLabel(fact.subject)),
      h('h1', { class: 'fact-title' }, fact.title),
      h('p', { class: 'definition' }, fact.hook),
      part('What it is', h('p', { class: 'fact-text' }, fact.what)),
      part('Key points', h('ul', { class: 'fact-points' }, fact.points.map((p) => h('li', {}, p)))),
      part('Example', h('p', { class: 'fact-text' }, fact.example)),
      part('Did you know?', h('p', { class: 'fact-text' }, fact.didYouKnow)),
      h('div', { class: 'fact-source' },
        h('p', { class: 'block-title' }, 'Source'),
        from ? h('p', {}, `From ${from}`) : null,
        credit ? h('p', { class: 'muted small' }, credit) : null,
        src.url ? h('a', { class: 'source-link', href: src.url, target: '_blank', rel: 'noopener' }, 'Read the original section') : null),
      h('div', { class: 'card-actions' }, saveBtn)));
}
