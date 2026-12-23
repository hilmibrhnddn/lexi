import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, FIXTURE } from './helpers.js';
import { built } from '../fixtures/books.mjs';

const ROUTES = ['#/onboarding', '#/today', '#/books', '#/facts', `#/fact/${FIXTURE.facts[0].id}`, '#/words', '#/practice', '#/practice/quiz', '#/practice/hangman',
  '#/practice/gaps', '#/practice/relay', '#/practice/trivia', '#/practice/books', '#/words?s=books', '#/words?s=highlights', '#/book/fixture-one', '#/read/fixture-one/start-small', '#/read/fixture-one/end', '#/progress', '#/settings', '#/settings/widget', '#/settings/fact-widget'];

test('a fresh visit goes to onboarding', async () => {
  const app = await openApp();
  try {
    await app.page.waitForFunction(() => location.hash === '#/onboarding');
    assert.equal(await app.page.isVisible('nav.tabbar'), false);
  } finally { await app.close(); }
});

test('unknown routes land on Today with five tall tabs', async () => {
  const app = await openApp({ state: { onboarded: true }, hash: '#/nowhere' });
  try {
    await app.page.waitForFunction(() => location.hash === '#/today');
    const tabs = app.page.locator('nav.tabbar a');
    assert.deepEqual(await tabs.evaluateAll((as) => as.map((a) => a.dataset.tab)), ['today', 'books', 'facts', 'practice', 'words']);
    assert.deepEqual((await tabs.allTextContents()).map((t) => t.trim()), ['Today', 'Books', 'Facts', 'Practice', 'Saved']);
    for (let i = 0; i < 5; i++) {
      assert.ok(await tabs.nth(i).isVisible());
      const box = await tabs.nth(i).boundingBox();
      assert.ok(box.height >= 44, `tab ${i} height ${box.height}`);
    }
  } finally { await app.close(); }
});

test('theme and accent apply to the page', async () => {
  const app = await openApp({ state: { onboarded: true, theme: 'dark', accent: 'rose' } });
  try {
    const { theme, accent } = await app.page.evaluate(() => ({
      theme: document.documentElement.dataset.theme,
      accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),
    }));
    assert.equal(theme, 'dark');
    assert.equal(accent, '#e11d48');
  } finally { await app.close(); }
});

test('the current tab is marked', async () => {
  const app = await openApp({ state: { onboarded: true } });
  try {
    await app.page.click('nav.tabbar a[data-tab="books"]');
    await app.page.waitForSelector('#app[data-route="/books"]');
    assert.equal(await app.page.getAttribute('nav.tabbar a[data-tab="books"]', 'aria-current'), 'page');
    assert.equal(await app.page.getAttribute('nav.tabbar a[data-tab="today"]', 'aria-current'), null);
  } finally { await app.close(); }
});

test('every route renders without console errors', async () => {
  const app = await openApp({ state: { onboarded: true }, facts: FIXTURE, books: built() });
  try {
    for (const r of ROUTES) {
      await app.page.evaluate((h) => { location.hash = h; }, r);
      await app.page.waitForFunction((h) => document.querySelector('#app').dataset.route === h.slice(1).split('?')[0], r);
      assert.ok((await app.page.textContent('#app')).trim().length > 0, r);
    }
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});
