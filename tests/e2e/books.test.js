import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers.js';
import { defaultState, finishIdea, openIdea } from '../../js/store.js';
import { authored, built } from '../fixtures/books.mjs';

const DAY = '2026-12-23';
const BOOKS = built();
const [ONE, TWO] = BOOKS.index.books;
const ids = (b) => b.ideas.map((i) => i.id);
const read = (s, b, n, day = DAY) => b.ideas.slice(0, n).reduce((a, i) => finishIdea(a, b.id, i, ids(b), day), s);
const start = () => ({ ...defaultState(), onboarded: true });

async function withApp(options, fn) {
  const app = await openApp({ date: DAY, books: BOOKS, ...options, state: options.state || start() });
  try { await fn(app.page, app); if (!options.allowErrors) assert.deepEqual(app.errors, []); } finally { await app.close(); }
}

test('a new user sees a suggested book, Start, and the goal', () => withApp({ hash: '#/books' }, async (page) => {
  const card = page.locator('.book-continue');
  assert.match(await card.textContent(), /Suggested for today/);
  const title = await card.locator('h2').textContent();
  const book = [ONE, TWO].find((b) => b.title === title);
  assert.ok(book);
  assert.match(await card.textContent(), new RegExp(`${Math.ceil(book.sec / 60)} min`));
  const button = card.getByRole('link', { name: 'Start' });
  assert.equal(await button.getAttribute('href'), `#/read/${book.id}/${book.ideas[0].id}`);
  assert.equal(await page.locator('.goal-line').textContent(), '0 of 15 min today');
}));

test('Continue shows the right idea, minutes and place', () => {
  const s = openIdea(read(start(), TWO, 2), TWO.id, TWO.ideas[2].id);
  return withApp({ hash: '#/books', state: s }, async (page) => {
    const card = page.locator('.book-continue');
    const left = Math.ceil(TWO.ideas.slice(2).reduce((n, i) => n + i.sec, 0) / 60);
    assert.match(await card.textContent(), /Carry on reading/);
    assert.match(await card.textContent(), new RegExp(`Idea 3 of 6, about ${left} min left`));
    assert.equal(await card.getByRole('link', { name: 'Continue' }).getAttribute('href'), `#/read/${TWO.id}/${TWO.ideas[2].id}`);
    assert.equal(await card.getByRole('progressbar').getAttribute('aria-valuenow'), '2');
    const mins = Math.round((TWO.ideas[0].sec + TWO.ideas[1].sec) / 60);
    assert.equal(await page.locator('.goal-line').textContent(), `${mins} of 15 min today`);
  });
});

test('shelves appear in order, empty ones do not, and a finished book is marked', () => withApp({ hash: '#/books', state: read(start(), ONE, 6) }, async (page) => {
  assert.deepEqual(await page.locator('.shelf').evaluateAll((els) => els.map((e) => e.dataset.shelf)), ['habits', 'money']);
  assert.deepEqual(await page.locator('.shelf-title').allTextContents(), ['Habits and time', 'Money']);
  assert.match(await page.locator('[data-shelf="habits"] .book-tile').textContent(), /Finished/);
  assert.doesNotMatch(await page.locator('[data-shelf="money"] .book-tile').textContent(), /Finished/);
  assert.equal(await page.locator('[data-shelf="money"] img').getAttribute('alt'), 'The Second Fixture by Author 2');
  const box = await page.locator('[data-shelf="money"] .cover').boundingBox();
  assert.ok(Math.abs(box.width - 118) < 1 && Math.abs(box.height - 177) < 1, JSON.stringify(box));
  await page.click('[data-shelf="money"] .book-tile');
  await page.waitForSelector(`#app[data-route="/book/${TWO.id}"]`);
}));

test('the book page tells you what is inside', () => withApp({ hash: `#/book/${ONE.id}`, state: read(start(), ONE, 1) }, async (page) => {
  await page.waitForSelector('.worth');
  const text = await page.textContent('#app');
  const src = authored()[0];
  for (const want of [src.title, 'Author 1, 2001', src.promise, 'The 6 ideas', 'Worth knowing', src.worth, "Lexi's own summary"]) assert.ok(text.includes(want), want);
  assert.deepEqual(await page.locator('.idea-list .title').allTextContents(), ONE.ideas.map((i) => i.title));
  assert.equal(await page.locator('.idea-list .read-tick').count(), 1);
  assert.equal(await page.locator('.idea-list a').nth(2).getAttribute('href'), `#/read/${ONE.id}/${ONE.ideas[2].id}`);
  const link = page.locator('.book-source a');
  assert.deepEqual([await link.getAttribute('href'), await link.getAttribute('target'), await link.getAttribute('rel')],
    [src.link.url, '_blank', 'noopener']);
  assert.match(await page.textContent('.book-source'), new RegExp(`To find out more, see ${src.link.label}`));
  assert.equal(await page.getAttribute('nav.tabbar a[data-tab="books"]', 'aria-current'), 'page');
}));

test('a book can be saved and unsaved', () => withApp({ hash: `#/book/${ONE.id}` }, async (page, app) => {
  const save = page.getByRole('button', { name: 'Save this book' });
  await save.click();
  assert.equal(await save.getAttribute('aria-pressed'), 'true');
  assert.deepEqual((await app.stored()).books.saved, { [ONE.id]: DAY });
  await save.click();
  assert.deepEqual((await app.stored()).books.saved, {});
}));

test('an unknown book says so', () => withApp({ hash: '#/book/gone' }, async (page) => {
  assert.equal(await page.textContent('#app h1'), 'Book not found');
  await page.getByRole('link', { name: 'Back to Books' }).click();
  await page.waitForSelector('.book-continue');
}));

test('the goal can be changed and turned off', () => withApp({ hash: '#/settings' }, async (page, app) => {
  await page.selectOption('#goal', '30');
  assert.equal((await app.stored()).books.goal, 30);
  await page.click('nav.tabbar a[data-tab="books"]');
  assert.equal(await page.locator('.goal-line').textContent(), '0 of 30 min today');
  await page.evaluate(() => { location.hash = '#/settings'; });
  await page.selectOption('#goal', '0');
  await page.click('nav.tabbar a[data-tab="books"]');
  await page.waitForSelector('.book-continue');
  assert.equal(await page.locator('.goal-line').count(), 0);
}));

test('Today has one book row that opens it', () => withApp({ hash: '#/today', state: openIdea(read(start(), ONE, 1), ONE.id, ONE.ideas[1].id) }, async (page) => {
  const row = page.locator('.today-book');
  assert.equal(await row.count(), 1);
  assert.match(await row.textContent(), /The First Fixture/);
  assert.match(await row.textContent(), /Idea 2 of 6/);
  assert.equal(await row.getAttribute('href'), `#/read/${ONE.id}/${ONE.ideas[1].id}`);
}));

test('when books cannot load, Lexi works, says why, and recovers', () => {
  let broken = true;
  return withApp({
    hash: '#/today', allowErrors: true,
    setup: (page) => page.route('**/data/books.json', (route) => (broken ? route.fulfill({ status: 404, body: 'no' }) : route.fallback())),
  }, async (page) => {
    assert.equal(await page.locator('.word-card.today').count(), 1);
    assert.equal(await page.locator('.today-book').count(), 0);
    await page.click('nav.tabbar a[data-tab="books"]');
    assert.match(await page.textContent('.empty'), /Books couldn't load/);
    await page.getByRole('button', { name: 'Try again' }).click();
    assert.match(await page.textContent('.empty'), /Books couldn't load/);
    broken = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await page.waitForSelector('.book-continue');
  });
});

test('a broken entry in the list of books is left out, and the rest of Lexi works', () => withApp({
  hash: '#/today', books: { ...BOOKS, index: { ...BOOKS.index, books: [{ id: 'bad', shelf: 'habits', title: 'Bad' }, null, { id: 'none', shelf: 'mind', title: 'None', ideas: [] }, ...BOOKS.index.books] } },
}, async (page) => {
  assert.equal(await page.locator('.word-card.today').count(), 1);
  assert.equal(await page.locator('.today-book').count(), 1);
  await page.click('nav.tabbar a[data-tab="books"]');
  await page.waitForSelector('.book-continue');
  assert.deepEqual(await page.locator('.book-tile').evaluateAll((all) => all.map((t) => t.dataset.id)), [ONE.id, TWO.id]);
  await page.click('nav.tabbar a[data-tab="practice"]');
  await page.waitForSelector('#app[data-route="/practice"]');
  assert.doesNotMatch(await page.textContent('#app'), /couldn't open/);
}));

test('one broken book file leaves its page usable and the others fine', () => {
  let broken = true;
  return withApp({
    hash: `#/book/${ONE.id}`, allowErrors: true,
    setup: (page) => page.route(`**/data/books/${ONE.id}.json`, (route) => (broken ? route.fulfill({ body: '{oops' }) : route.fallback())),
  }, async (page) => {
    const retry = page.getByRole('button', { name: 'Try again' });
    await retry.waitFor();
    assert.equal(await page.locator('.idea-list a').count(), 6);
    broken = false;
    await retry.click();
    await page.waitForSelector('.worth');
    broken = true;
    await page.evaluate((id) => { location.hash = `#/book/${id}`; }, TWO.id);
    await page.waitForSelector('.worth');
    assert.equal(await page.textContent('#app h1'), TWO.title);
  });
});

test('a missing cover shows the title and author instead', () => withApp({
  hash: '#/books', allowErrors: true, setup: (page) => page.route('**/covers/*.png', (route) => route.fulfill({ status: 404, body: 'no' })),
}, async (page) => {
  await page.waitForSelector('[data-shelf="money"] .cover.text');
  assert.equal((await page.locator('[data-shelf="money"] .cover.text').innerText()).replace(/\s+/g, ' ').trim(), 'The Second Fixture Author 2');
}));

test('no sideways scrolling on a small phone, even with long names', () => {
  const list = authored();
  list[0].title = 'An Extraordinarily Long Title About Incomprehensibilities'; list[0].author = 'Wolfeschlegelsteinhausenbergerdorff the Younger';
  const books = built({ list });
  return withApp({ hash: '#/books', books, contextOptions: { viewport: { width: 320, height: 640 } } }, async (page) => {
    for (const hash of ['#/books', `#/book/${ONE.id}`, '#/today']) {
      await page.evaluate((x) => { location.hash = x; }, hash);
      await page.waitForSelector(`#app[data-route="${hash.slice(1)}"]`);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.equal(over, 0, hash);
    }
  });
});

test('coming back to Books keeps your place on the page and on each shelf', async () => {
  // The real books: the shelves have to be longer than the screen.
  const app = await openApp({ date: DAY, hash: '#/books', state: start(), contextOptions: { serviceWorkers: 'block' } });
  try {
    const { page } = app;
    const place = () => page.evaluate(() => [window.scrollY, ...[...document.querySelectorAll('.shelf')].map((s) => s.scrollLeft)].map(Math.round));
    await page.locator('.shelf').first().evaluate((s) => { s.scrollLeft = 60; });
    const tile = page.locator('.shelf').last().locator('.book-tile').last();
    await tile.scrollIntoViewIfNeeded();
    const before = await place();
    assert.ok(before[0] > 100 && before[1] === 60 && before.at(-1) > 100, String(before));
    await tile.tap();
    await page.locator('.worth').waitFor();
    assert.equal(await page.evaluate(() => window.scrollY), 0);
    await page.getByRole('link', { name: 'Back' }).tap();
    await page.locator('.shelf').first().waitFor();
    assert.deepEqual(await place(), before, "the app's Back");
    await page.locator('.shelf').last().locator('.book-tile').last().tap();
    await page.locator('.worth').waitFor();
    await page.goBack();
    await page.locator('.shelf').first().waitFor();
    assert.deepEqual(await place(), before, "the phone's Back");
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});
