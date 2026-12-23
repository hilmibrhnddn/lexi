// A book's cover. If the picture can't load, the title and author stand in for it.
import { h } from '../ui.js';

/** decorative: the title is already written next to the cover, so a screen reader can skip it. */
export function cover(book, { small = false, decorative = false } = {}) {
  const box = h('span', { class: `cover${small ? ' small' : ''}` });
  box.append(h('img', {
    src: book.cover, alt: decorative ? '' : `${book.title} by ${book.author}`, width: 480, height: 720, decoding: 'async',
    onError: () => {
      box.classList.add('text');
      box.replaceChildren(h('b', {}, book.title), h('span', {}, book.author));
    },
  }));
  return box;
}
