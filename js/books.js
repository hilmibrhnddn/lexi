// Which book, which idea, which question. Pure: views and state live elsewhere.
import { dayNumber, fnv1a, shuffled } from './daily.js';
import { dueIds } from './srs.js';
import { shuffleWith } from './quiz.js';

/** The book for the top of Books and the row on Today. `books` is state.books. */
export function bookPick(index, books, today) {
  if (!index.length) return null;
  const done = (b) => Boolean(books.progress[b.id]?.finished);
  const last = index.find((b) => b.id === books.last);
  if (last && !done(last)) return { book: last, kind: 'continue' };
  // Finishing one book goes back to another that is half read, the one read most recently first.
  const lastDay = (b) => Object.values(books.progress[b.id].read).sort().at(-1) || '';
  const [halfRead] = index.filter((b) => books.progress[b.id] && !done(b)).sort((a, b) => lastDay(b).localeCompare(lastDay(a)));
  if (halfRead) return { book: halfRead, kind: 'continue' };
  // Walking on from the day's book means finishing some other book never changes today's suggestion.
  const order = shuffled(index, fnv1a('lexi-books'));
  const start = dayNumber(today) % order.length;
  const fromToday = order.slice(start).concat(order.slice(0, start));
  const book = fromToday.find((b) => !done(b));
  return book ? { book, kind: 'suggested' } : { book: fromToday[0], kind: 'again' };
}

/** progress is state.books.progress[book.id], which may be missing. */
export function ideaToOpen(book, progress) {
  if (progress && book.ideas.some((i) => i.id === progress.at)) return progress.at;
  return (book.ideas.find((i) => !progress?.read[i.id]) || book.ideas[0]).id;
}

export function minutesLeft(book, progress) {
  const sec = book.ideas.filter((i) => !progress?.read[i.id]).reduce((n, i) => n + i.sec, 0);
  return Math.max(1, Math.ceil(sec / 60));
}

/** Read ideas to ask about: those due for review first, then the ones known least well, then the ones asked least. */
export function quizIdeas(index, books, today, n = 5) {
  const read = new Map(index.flatMap((b) => b.ideas
    .filter((i) => books.progress[b.id]?.read[i.id])
    .map((i) => [`${b.id}/${i.id}`, { bookId: b.id, ideaId: i.id }])));
  const due = dueIds(books.srs, today).filter((key) => read.has(key));
  const box = (key) => books.srs[key]?.box ?? 0;
  const asked = (key) => (books.srs[key] ? books.srs[key].right + books.srs[key].wrong : 0);
  const rest = [...read.keys()].filter((key) => !due.includes(key)).sort((a, b) => box(a) - box(b) || asked(a) - asked(b));
  return [...due, ...rest].slice(0, n).map((key) => read.get(key));
}

export function bookQuestion(book, ideaId, rng) {
  const { quiz } = book.ideas.find((i) => i.id === ideaId);
  const options = shuffleWith(quiz.options.map((label, i) => ({ id: String(i), label })), rng);
  return { type: 'book', bookId: book.id, ideaId, prompt: quiz.q, options, answerId: String(quiz.answer), why: quiz.why };
}

/** Matches t as a whole word, in any capitals. */
export function wholeWord(t) {
  return new RegExp(`(?<![\\p{L}\\p{N}])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'iu');
}

/**
 * The idea's paragraphs and sentences, cut where a tappable word is first used:
 * paragraph > sentence > { text, word? }. Longer phrases win over words inside them.
 */
export function markWords(idea) {
  const sentences = idea.text.flat();
  const marks = sentences.map(() => []);
  for (const word of idea.words.slice().sort((a, b) => b.t.length - a.t.length)) {
    const re = new RegExp(wholeWord(word.t).source, 'giu');
    search: for (let i = 0; i < sentences.length; i++) {
      for (const m of sentences[i].matchAll(re)) {
        const [start, end] = [m.index, m.index + m[0].length];
        if (marks[i].some((k) => start < k.end && end > k.start)) continue;
        marks[i].push({ start, end, word });
        break search;
      }
    }
  }
  let n = 0;
  return idea.text.map((paragraph) => paragraph.map((sentence) => {
    const out = [];
    let at = 0;
    for (const { start, end, word } of marks[n++].sort((a, b) => a.start - b.start)) {
      if (start > at) out.push({ text: sentence.slice(at, start) });
      out.push({ text: sentence.slice(start, end), word });
      at = end;
    }
    if (at < sentence.length) out.push({ text: sentence.slice(at) });
    return out;
  }));
}
