import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, WORDS } from './helpers.js';
import { dailyWord } from '../../js/daily.js';

const DAY = '2026-12-21';

test('after one online visit, Lexi opens and quizzes offline', async () => {
  const app = await openApp({ state: { onboarded: true }, date: DAY });
  try {
    const { page, context } = app;
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.reload();
    await page.waitForSelector('#app[data-ready]');
    assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'page is controlled');

    await context.setOffline(true);
    await page.reload();
    await page.waitForSelector('#app[data-ready]');
    const head = (await page.locator('.word-card.today .headword').textContent()).trim();
    assert.equal(head, dailyWord(WORDS, 1, [], DAY).w);

    await page.goto(`${app.base}/index.html?test=1#/practice/quiz`);
    await page.waitForSelector('#app[data-route="/practice/quiz"] .option');
    assert.ok(await page.locator('.option').count() >= 2);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('a page outside the cache falls back to the app offline', async () => {
  const app = await openApp({ state: { onboarded: true }, date: DAY });
  try {
    const { page, context } = app;
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.reload();
    await page.waitForSelector('#app[data-ready]');
    await context.setOffline(true);
    await page.goto(`${app.base}/some/old/link`);
    await page.waitForSelector('#app[data-ready]');
    assert.equal(new URL(page.url()).pathname, '/');
    assert.equal(await page.locator('.word-card.today .headword').count(), 1);
  } finally { await app.close(); }
});
