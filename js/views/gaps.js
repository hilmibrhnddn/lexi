import { h, viewHeader } from '../ui.js';

export function render() {
  return h('section', { class: 'view' }, viewHeader('Fill the Gap'), h('p', { class: 'muted' }, 'Coming soon.'));
}
