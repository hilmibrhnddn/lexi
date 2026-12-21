import { h, viewHeader } from '../ui.js';

export function render() {
  return h('section', { class: 'view' }, viewHeader('Daily quiz'), h('p', { class: 'muted' }, 'Coming soon.'));
}
