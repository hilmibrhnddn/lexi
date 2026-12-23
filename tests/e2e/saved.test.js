import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, FIXTURE, WORDS } from './helpers.js';
import { defaultState } from '../../js/store.js';
import { built } from '../fixtures/books.mjs';

const DAY = '2026-12-23';
const base = { onboarded: true };

async function withApp(options, fn) {
  const app = await openApp({ date: DAY, facts: FIXTURE, ...options, state: { ...base, ...options.state } });
  try { await fn(app.page, app); assert.deepEqual(app.errors, []); } finally { await app.close(); }
}

test('the flame shows 0 before the first day and opens Progress', () => withApp({ hash: '#/practice' }, async (page) => {
  const chip = page.locator('#streak-chip');
  assert.equal((await chip.textContent()).trim(), '0');
  assert.equal(await chip.getAttribute('aria-label'), 'Progress, 0 day streak');
  const box = await chip.boundingBox();
  assert.ok(box.height >= 44 && box.width >= 44, JSON.stringify(box));
  await chip.click();
  await page.waitForSelector('#app[data-route="/progress"]');
  assert.equal(await page.locator('nav.tabbar a[aria-current]').count(), 0);
  await page.click('.view-header .back');
  await page.waitForSelector('#app[data-route="/today"]');
  assert.equal((await chip.textContent()).trim(), '1', 'opening the word counts the day');
}));

test('Settings has a Progress row', () => withApp({ hash: '#/settings' }, async (page) => {
  await page.locator('#app').getByRole('link', { name: 'Progress', exact: true }).click();
  await page.waitForSelector('#app[data-route="/progress"]');
}));

test('Saved opens on words, exactly as before', () => withApp({
  hash: '#/words', state: { saved: { [WORDS[10].id]: '2026-12-20' }, history: [{ id: WORDS[20].id, date: '2026-12-21', kind: 'daily' }] },
}, async (page) => {
  assert.equal(await page.locator('.view-header h1').textContent(), 'Saved');
  assert.equal(await page.getAttribute('.saved-kinds [data-kind="words"]', 'aria-pressed'), 'true');
  assert.ok(await page.isVisible('input[type="search"]'));
  assert.deepEqual(await page.locator('.saved-list .title').allTextContents(), [WORDS[10].w]);
  await page.getByRole('button', { name: 'History' }).click();
  assert.deepEqual(await page.locator('.history-group .title').allTextContents(), [WORDS[20].w]);
}));

test('Saved shows saved facts newest first and opens them', () => {
  const [a, b] = FIXTURE.facts;
  return withApp({ hash: '#/words', state: { facts: { read: {}, saved: { [a.id]: '2026-12-20', [b.id]: '2026-12-22', gone: '2026-12-21' } } } }, async (page) => {
    await page.click('.saved-kinds [data-kind="facts"]');
    await page.waitForSelector('.saved-kinds [data-kind="facts"][aria-pressed="true"]');
    assert.equal(await page.evaluate(() => location.hash), '#/words?s=facts');
    assert.deepEqual(await page.locator('.fact-list .title').allTextContents(), [b.title, a.title]);
    assert.equal(await page.locator('input[type="search"]').count(), 0);
    assert.equal(await page.getAttribute('nav.tabbar a[data-tab="words"]', 'aria-current'), 'page');
    await page.click(`.fact-item[data-id="${a.id}"]`);
    await page.waitForSelector(`#app[data-route="/fact/${a.id}"]`);
  });
});

test('Saved facts: empty and failed lists say so', async () => {
  await withApp({ hash: '#/words?s=facts' }, async (page) => {
    assert.match(await page.textContent('.empty'), /No saved facts yet/);
  });
  const app = await openApp({ date: DAY, state: base, facts: 404, hash: '#/words?s=facts' });
  try { assert.match(await app.page.textContent('.empty'), /couldn't load/); } finally { await app.close(); }
});

test('saving a word says Saved', () => withApp({ hash: '#/today' }, async (page) => {
  await page.click('.word-card.today .save-btn');
  assert.equal(await page.locator('.toast').textContent(), 'Saved');
}));

const BOOKS = built();
const [ONE, TWO] = BOOKS.index.books;
const withBooks = (patch) => ({ books: { ...defaultState().books, ...patch } });
const line = (book, i, date) => ({ book: book.id, idea: book.ideas[i].id, text: BOOKS.books[book.id].ideas[i].text[1][0], date });

test('Saved lists saved books newest first', () => withApp({
  hash: '#/words?s=books', books: BOOKS, state: withBooks({ saved: { [ONE.id]: '2026-12-20', gone: '2026-12-21', [TWO.id]: '2026-12-22' } }),
}, async (page) => {
  assert.deepEqual(await page.locator('.saved-books .title').allTextContents(), [TWO.title, ONE.title]);
  await page.locator('.saved-books .list-item').nth(1).click();
  await page.waitForSelector(`#app[data-route="/book/${ONE.id}"]`);
}));

test('highlights are grouped by book, open their idea, and can be removed', () => {
  const lost = { book: 'gone', idea: 'x', text: 'A line from a book that left.', date: '2026-12-01' };
  return withApp({
    hash: '#/words?s=highlights', books: BOOKS, state: withBooks({ highlights: [line(TWO, 1, '2026-12-22'), line(ONE, 0, '2026-12-21'), line(TWO, 0, '2026-12-20'), lost] }),
  }, async (page, app) => {
    assert.deepEqual(await page.locator('.hl-group h2').allTextContents(), [TWO.title, ONE.title, 'No longer in Lexi']);
    assert.equal(await page.locator('.hl-group').nth(0).locator('.hl-item').count(), 2);
    const gone = page.locator('.hl-group').nth(2);
    assert.ok((await gone.textContent()).includes(lost.text));
    assert.equal(await gone.getByRole('link').count(), 0);
    await page.getByRole('button', { name: 'Remove highlight' }).nth(1).click();
    assert.equal(await page.locator('.hl-item').count(), 3);
    assert.deepEqual((await app.stored()).books.highlights.map((h) => h.date), ['2026-12-22', '2026-12-21', '2026-12-01']);
    await page.locator('.hl-group').nth(1).getByRole('link').click();
    await page.waitForSelector(`#app[data-route="/read/${ONE.id}/${ONE.ideas[0].id}"]`);
  });
});

test('looking at a highlight does not move the place in the book', () => {
  const ids = ONE.ideas.map((i) => i.id);
  const place = { [ONE.id]: { at: ids[4], read: { [ids[0]]: DAY }, finished: '' } };
  return withApp({
    hash: '#/words?s=highlights', books: BOOKS,
    state: withBooks({ highlights: [line(ONE, 0, '2026-12-21')], progress: place, last: TWO.id }),
  }, async (page, app) => {
    await page.locator('.hl-item').getByRole('link').click();
    await page.waitForSelector(`#app[data-route="/read/${ONE.id}/${ids[0]}"]`);
    let { books } = await app.stored();
    assert.deepEqual([books.progress, books.last], [place, TWO.id]);
    await page.getByRole('button', { name: 'Close' }).click();
    await page.locator('.hl-item').getByRole('link').click();
    await page.getByRole('button', { name: 'Next idea' }).click();
    await page.waitForSelector(`#app[data-route="/read/${ONE.id}/${ids[1]}"]`);
    ({ books } = await app.stored());
    assert.deepEqual([books.progress[ONE.id].at, books.last], [ids[1], ONE.id], 'turning the page is reading again');
  });
});

test('empty saved books and highlights say how to add some', () => withApp({ hash: '#/words?s=books', books: BOOKS }, async (page) => {
  assert.match(await page.textContent('.empty'), /No saved books yet/);
  await page.click('.saved-kinds [data-kind="highlights"]');
  await page.waitForSelector('.saved-kinds [data-kind="highlights"][aria-pressed="true"]');
  assert.match(await page.textContent('.empty'), /No highlights yet/);
}));

test('highlights are still there when books cannot load', async () => {
  const app = await openApp({ date: DAY, books: 404, hash: '#/words?s=highlights', state: { ...base, ...withBooks({ highlights: [line(ONE, 0, '2026-12-21')] }) } });
  try {
    assert.ok((await app.page.textContent('.hl-item')).includes(line(ONE, 0).text));
    await app.page.click('.saved-kinds [data-kind="books"]');
    await app.page.getByRole('button', { name: 'Try again' }).waitFor();
  } finally { await app.close(); }
});
