import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers.js';
import { defaultState, finishIdea, saveAnswer } from '../../js/store.js';
import { built } from '../fixtures/books.mjs';

const DAY = '2026-12-23';
const BOOKS = built();
const [ONE] = BOOKS.index.books;
const ids = ONE.ideas.map((i) => i.id);
const start = () => ({ ...defaultState(), onboarded: true });

async function withApp(n, state, fn) {
  const app = await openApp({ date: DAY, books: BOOKS, hash: n === null ? `#/book/${ONE.id}` : `#/read/${ONE.id}/${ids[n]}`, state });
  try { await fn(app.page, app); assert.deepEqual(app.errors, []); } finally { await app.close(); }
}

test('the slider changes its result by touch and by keyboard', () => withApp(0, start(), async (page) => {
  const tool = page.locator('.tool');
  const slider = tool.getByRole('slider', { name: 'Get 1% better every day for' });
  assert.match(await tool.textContent(), /180 days/);
  assert.match(await tool.textContent(), /about 6\.0 times/);
  assert.equal(await slider.getAttribute('aria-valuetext'), '180 days');
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  assert.ok(box.height >= 43.5, `slider height ${box.height}`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 1, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  assert.match(await tool.textContent(), /365 days/);
  assert.match(await tool.textContent(), /about 37\.8 times/);
  await page.keyboard.press('ArrowLeft');
  assert.match(await tool.textContent(), /360 days/);
  assert.equal(await slider.getAttribute('aria-valuetext'), '360 days');
}));

test('what you type is kept, shown on the book page, and never treated as code', () => withApp(1, start(), async (page, app) => {
  await page.getByLabel('Something you already do').fill('<b>pour</b> tea');
  await page.getByLabel('Your new habit').fill('read one page');
  const want = 'After I <b>pour</b> tea, I will read one page.';
  assert.equal(await page.locator('.tool .made').textContent(), want);
  assert.deepEqual((await app.stored()).books.answers, { [ONE.id]: { stack: { a: '<b>pour</b> tea', b: 'read one page' } } });
  await page.reload();
  await page.waitForSelector('.tool .made');
  assert.equal(await page.getByLabel('Your new habit').inputValue(), 'read one page');
  assert.equal(await page.locator('.tool .made').textContent(), want);
  assert.equal(await page.locator('.tool b').count(), 0);
  await page.evaluate((id) => { location.hash = `#/book/${id}`; }, ONE.id);
  await page.waitForSelector('.answers');
  assert.ok((await page.textContent('.answers')).includes(want));
  assert.equal(await page.locator('.answers b').count(), 0);
}));

test('the typing fields do not make the iPhone zoom in', () => withApp(1, start(), async (page) => {
  const sizes = await page.locator('.tool input').evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
  assert.ok(sizes.length === 2 && sizes.every((s) => s >= 16), String(sizes));
}));

test('the book page shows no answers when there are none, or only blanks', () => {
  const s = saveAnswer(finishIdea(start(), ONE.id, ONE.ideas[0], ids, DAY), ONE.id, 'stack', 'a', '  ');
  return withApp(null, s, async (page) => {
    await page.waitForSelector('.worth');
    assert.equal(await page.locator('.answers').count(), 0);
  });
});
