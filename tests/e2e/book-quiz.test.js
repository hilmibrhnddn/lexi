import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers.js';
import { defaultState, finishIdea } from '../../js/store.js';
import { built } from '../fixtures/books.mjs';

const DAY = '2026-12-23';
const BOOKS = built();
const [ONE, TWO] = BOOKS.index.books;
const read = (s, b, n, day) => b.ideas.slice(0, n).reduce((a, i) => finishIdea(a, b.id, i, b.ideas.map((x) => x.id), day), s);
const start = () => ({ ...defaultState(), onboarded: true });
const some = () => read(read(start(), ONE, 3, '2026-12-20'), TWO, 3, '2026-12-22');

async function withApp(options, fn) {
  const app = await openApp({ date: DAY, books: BOOKS, hash: '#/practice/books', ...options, state: options.state || some() });
  try { await fn(app.page, app); if (!options.allowErrors) assert.deepEqual(app.errors, []); } finally { await app.close(); }
}

/** The question on screen, looked up in the fixture. */
async function current(page) {
  const [bookId, ideaId] = await page.locator('.question').evaluate((e) => [e.dataset.book, e.dataset.idea]);
  const { quiz } = BOOKS.books[bookId].ideas.find((i) => i.id === ideaId);
  return { key: `${bookId}/${ideaId}`, bookId, ideaId, quiz, right: quiz.options[quiz.answer], wrong: quiz.options[(quiz.answer + 1) % 4] };
}
const choose = (page, label) => page.locator('.option', { hasText: label }).click();

test('Practice opens the book quiz', () => withApp({ hash: '#/practice' }, async (page) => {
  await page.getByRole('link', { name: /Book quiz/ }).click();
  await page.waitForSelector('#app[data-route="/practice/books"] .question');
}));

test('with nothing read, it says to read an idea first', () => withApp({ state: start() }, async (page) => {
  assert.match(await page.textContent('.empty'), /Read an idea first/);
  await page.getByRole('link', { name: 'Go to Books' }).click();
  await page.waitForSelector('.book-continue');
}));

test('five questions, reasons, and missed ideas come back tomorrow', () => withApp({}, async (page, app) => {
  const seen = [];
  for (let i = 0; i < 5; i++) {
    await page.waitForSelector(`.question[data-index="${i}"]`);
    const q = await current(page);
    seen.push(q);
    assert.ok((await page.textContent('.question')).includes(q.quiz.q));
    await choose(page, i === 1 ? q.wrong : q.right);
    assert.ok((await page.textContent('.feedback')).includes(q.quiz.why));
    await page.getByRole('button', { name: i < 4 ? 'Next' : 'See results' }).click();
  }
  assert.equal(new Set(seen.map((q) => q.key)).size, 5);
  assert.match(await page.textContent('.quiz-result'), /4\/5/);
  assert.equal(await page.locator('.quiz-result a.chip').getAttribute('href'), `#/read/${seen[1].bookId}/${seen[1].ideaId}?look=1`);
  const s = await app.stored();
  assert.deepEqual([s.books.srs[seen[1].key].box, s.books.srs[seen[1].key].due], [1, '2026-12-24']);
  assert.equal(s.books.srs[seen[0].key].box, 2);
  assert.deepEqual(s.quiz, { answered: 0, correct: 0 }, 'word accuracy is untouched');
  assert.deepEqual(s.srs, {});
}));

test('leaving to read the idea does not lose the run or ask it again', () => withApp({}, async (page, app) => {
  await page.waitForSelector('.question[data-index="0"]');
  const q = await current(page);
  const before = (await app.stored()).books.progress;
  await choose(page, q.right);
  await page.getByRole('link', { name: 'Read the idea' }).click();
  await page.waitForSelector(`#app[data-route="/read/${q.bookId}/${q.ideaId}"]`);
  assert.deepEqual((await app.stored()).books.progress, before, 'looking does not move the place in the book');
  await page.getByRole('button', { name: 'Close' }).click();
  await page.waitForSelector('.question[data-index="1"]');
}));

test('a book that will not load is left out of the quiz', () => withApp({
  allowErrors: true, setup: (page) => page.route(`**/data/books/${ONE.id}.json`, (route) => route.abort()),
}, async (page) => {
  await page.waitForSelector('.question');
  for (let i = 0; i < 3; i++) {
    const q = await current(page);
    assert.equal(q.bookId, TWO.id);
    await choose(page, q.right);
    await page.locator('.btn-primary').click();
  }
  assert.match(await page.textContent('.quiz-result'), /3\/3/);
}));

test('when no book will load, the quiz offers Try again', () => withApp({
  allowErrors: true, setup: (page) => page.route('**/data/books/*.json', (route) => route.abort()),
}, async (page) => {
  await page.getByRole('button', { name: 'Try again' }).waitFor();
}));

test('Progress shows books, ideas and minutes', () => withApp({ hash: '#/progress', state: read(some(), ONE, 6, DAY) }, async (page) => {
  const mins = Math.round(ONE.sec / 60);
  const text = (await page.locator('.book-stats').innerText()).replace(/\s+/g, ' ');
  assert.match(text, /Books finished 1/);
  assert.match(text, /Ideas read 9/);
  assert.match(text, new RegExp(`Read today ${mins} of 15 min`));
}));
