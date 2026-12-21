import { h, viewHeader } from '../ui.js';

export function render() {
  return h('section', { class: 'view' }, viewHeader('Widget & reminder'), h('p', { class: 'muted' }, 'Coming soon.'));
}
