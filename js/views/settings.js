import { h, viewHeader } from '../ui.js';

export function render() {
  return h('section', { class: 'view' }, viewHeader('Settings'), h('p', { class: 'muted' }, 'Coming soon.'));
}
