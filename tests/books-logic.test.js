import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookPick, ideaToOpen, minutesLeft, quizIdeas, bookQuestion, markWords } from '../js/books.js';
import { defaultState, finishIdea, openIdea, recordBookAnswer } from '../js/store.js';
import { addDays } from '../js/daily.js';
import { authored, built } from './fixtures/books.mjs';

const TODAY = '2026-12-23';
const index = Array.from({ length: 6 }, (_, i) => ({ id: `b${i}`, ideas: [{ id: 'x', sec: 90 }, { id: 'y', sec: 91 }] }));
const ids = ['x', 'y'];
const finish = (s, id, day = TODAY) => ids.reduce((a, i) => finishIdea(a, id, { id: i, sec: 90 }, ids, day), s);
const fresh = () => defaultState().books;

test('an unfinished book you opened last is the one to continue', () => {
  const s = openIdea(defaultState(), 'b3', 'x');
  assert.deepEqual(bookPick(index, s.books, TODAY), { book: index[3], kind: 'continue' });
  const gone = openIdea(defaultState(), 'removed', 'x');
  assert.equal(bookPick(index, gone.books, TODAY).kind, 'suggested');
});

test('after finishing or losing a book, the half-read one read last is the one to continue', () => {
  let s = openIdea(defaultState(), 'b1', 'x');
  s = finishIdea(s, 'b4', { id: 'x', sec: 90 }, ids, '2026-12-20');
  s = finishIdea(s, 'b2', { id: 'x', sec: 90 }, ids, '2026-12-22');
  for (const now of [finish(s, 'b0'), openIdea(s, 'removed', 'x')]) {
    for (let i = 0; i < 6; i += 1) assert.deepEqual(bookPick(index, now.books, addDays(TODAY, i)), { book: index[2], kind: 'continue' });
  }
  assert.equal(bookPick(index, finish(openIdea(defaultState(), 'b1', 'x'), 'b0').books, TODAY).book.id, 'b1', 'opened but nothing read yet');
});

test('the suggestion stays all day, moves with the days, and skips finished books', () => {
  const first = bookPick(index, fresh(), TODAY);
  assert.equal(first.kind, 'suggested');
  assert.equal(bookPick(index, fresh(), TODAY).book.id, first.book.id);
  const five = new Set(Array.from({ length: 5 }, (_, i) => bookPick(index, fresh(), addDays(TODAY, i)).book.id));
  assert.equal(five.size, 5);
  const done = finish(defaultState(), first.book.id);
  assert.notEqual(bookPick(index, done.books, TODAY).book.id, first.book.id);
});

test('finishing another book does not change today\'s suggestion', () => {
  const { book } = bookPick(index, fresh(), TODAY);
  for (const other of index.filter((b) => b.id !== book.id)) {
    assert.equal(bookPick(index, finish(defaultState(), other.id).books, TODAY).book.id, book.id);
  }
});

test('all finished suggests one to read again, and no books gives null', () => {
  const s = index.reduce((a, b) => finish(a, b.id), defaultState());
  assert.equal(bookPick(index, s.books, TODAY).kind, 'again');
  assert.equal(bookPick([], fresh(), TODAY), null);
});

test('ideaToOpen: the place you left, else the first unread, else the first', () => {
  const [book] = index;
  assert.equal(ideaToOpen(book, undefined), 'x');
  assert.equal(ideaToOpen(book, { at: 'y', read: {}, finished: '' }), 'y');
  assert.equal(ideaToOpen(book, { at: 'renamed', read: { x: TODAY }, finished: '' }), 'y');
  assert.equal(ideaToOpen(book, { at: '', read: { x: TODAY, y: TODAY }, finished: TODAY }), 'x');
});

test('minutesLeft counts unread ideas, rounds up, and is at least 1', () => {
  const [book] = index;
  assert.equal(minutesLeft(book, undefined), 4);
  assert.equal(minutesLeft(book, { at: 'y', read: { x: TODAY }, finished: '' }), 2);
  assert.equal(minutesLeft(book, { at: 'y', read: { x: TODAY, y: TODAY }, finished: TODAY }), 1);
});

test('quizIdeas: due first, then the least known, never unread or unknown ideas', () => {
  let s = defaultState();
  for (const [b, i] of [['b0', 'x'], ['b0', 'y'], ['b1', 'x'], ['gone', 'x'], ['b2', 'old']]) s = finishIdea(s, b, { id: i, sec: 90 }, ids, '2026-12-20');
  s = recordBookAnswer(s, 'b0/x', true, '2026-12-22');
  s = recordBookAnswer(s, 'b0/x', true, '2026-12-24');
  s = recordBookAnswer(s, 'b1/x', false, TODAY);
  assert.deepEqual(quizIdeas(index, s.books, TODAY), [
    { bookId: 'b0', ideaId: 'y' }, { bookId: 'b1', ideaId: 'x' }, { bookId: 'b0', ideaId: 'x' }]);
  assert.equal(quizIdeas(index, s.books, TODAY, 2).length, 2);
  assert.deepEqual(quizIdeas(index, fresh(), TODAY), []);
});

test('quizIdeas: a second quiz on the same day asks about other ideas', () => {
  let s = defaultState();
  for (const { id } of index) s = finish(s, id);
  const seen = [];
  for (let run = 0; run < 2; run++) {
    for (const { bookId, ideaId } of quizIdeas(index, s.books, TODAY)) {
      seen.push(`${bookId}/${ideaId}`);
      s = recordBookAnswer(s, `${bookId}/${ideaId}`, seen.length % 2 === 0, TODAY);
    }
  }
  assert.equal(seen.length, 10);
  assert.equal(new Set(seen).size, 10);
});

test('bookQuestion keeps the right answer after shuffling', () => {
  const book = built().books['fixture-one'];
  const { quiz } = book.ideas[1];
  for (const r of [0, 0.3, 0.7, 0.99]) {
    const q = bookQuestion(book, book.ideas[1].id, () => r);
    assert.deepEqual([q.type, q.bookId, q.ideaId, q.prompt, q.why], ['book', 'fixture-one', book.ideas[1].id, quiz.q, quiz.why]);
    assert.equal(q.options.length, 4);
    assert.equal(q.options.find((o) => o.id === q.answerId).label, quiz.options[quiz.answer]);
    assert.ok(q.options.every((o) => typeof o.id === 'string'));
  }
});

test('markWords marks each word once and keeps every sentence intact', () => {
  const idea = {
    text: [['Habits matter.', 'A habit stack joins one habit to another.'], ['Your habit stack can be short.', 'Inhabitants have habits.']],
    words: [{ t: 'habit', d: 'something you often do' }, { t: 'habit stack', d: 'habits joined in a row' }],
  };
  const out = markWords(idea);
  assert.deepEqual(out.map((p) => p.map((s) => s.map((x) => x.text).join(''))), idea.text);
  const marked = out.flat(2).filter((x) => x.word);
  assert.deepEqual(marked.map((x) => [x.text, x.word.t]), [['habit stack', 'habit stack'], ['habit', 'habit']]);
  assert.deepEqual(out[0][1].map((x) => x.text), ['A ', 'habit stack', ' joins one ', 'habit', ' to another.']);
});

test('markWords finds a word whatever its capitals, and copes with none', () => {
  const [[[a, b]]] = markWords({ text: [['Steady work wins.']], words: [{ t: 'steady', d: 'at the same rate' }] });
  assert.deepEqual([a.text, a.word.t, b.text], ['Steady', 'steady', ' work wins.']);
  assert.deepEqual(markWords({ text: [['Steady work wins.']], words: [] }), [[[{ text: 'Steady work wins.' }]]]);
  for (const idea of authored()[0].ideas) assert.equal(markWords(idea).flat(2).filter((x) => x.word).length, idea.words.filter((w) => idea.text.flat().some((s) => s.toLowerCase().includes(w.t))).length);
});
