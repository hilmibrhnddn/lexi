import { h, viewHeader } from '../ui.js';

export function render() {
  return h('section', { class: 'view' }, viewHeader('Today'), h('p', { class: 'muted' }, 'Coming soon.'));
}
