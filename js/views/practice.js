import { h, viewHeader } from '../ui.js';

export function render() {
  return h('section', { class: 'view' }, viewHeader('Practice'), h('p', { class: 'muted' }, 'Coming soon.'));
}
