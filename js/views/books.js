// Books: the book to read next and every book, by shelf.
import { h, viewHeader } from '../ui.js';

export function render() {
  return h('section', { class: 'view' }, viewHeader('Books'), h('p', { class: 'empty' }, 'No books yet.'));
}
