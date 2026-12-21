// A single word, opened from search, lists or synonyms.
import { h, icon } from '../ui.js';
import { wordCard } from './wordCard.js';

function back(app) {
  if (window.history.length > 1) window.history.back();
  else app.go('#/today');
}

export function render(app, { id }) {
  const word = app.byId.get(id);
  const header = h('div', { class: 'view-header' },
    h('button', { class: 'icon-btn back', 'aria-label': 'Back', onClick: () => back(app) }, icon('back')),
    h('h1', {}, word ? '' : 'Word not found'));
  if (!word) {
    return h('section', { class: 'view' }, header,
      h('p', { class: 'muted' }, 'That word is not in Lexi.'),
      h('a', { class: 'btn btn-soft', href: '#/today' }, "Go to today's word"));
  }
  return h('section', { class: 'view' }, header, wordCard(app, word));
}
