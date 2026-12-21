import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers.js';

test('widget setup explains the steps and copies a configured script', async () => {
  const app = await openApp({
    state: { onboarded: true, level: 2, reminder: { on: true, time: '06:45' } },
    date: '2026-12-21', hash: '#/settings',
    contextOptions: { permissions: ['clipboard-read', 'clipboard-write'] },
  });
  try {
    const { page } = app;
    await page.getByRole('link', { name: /Set up widget/ }).click();
    await page.waitForSelector('#app[data-route="/settings/widget"]');
    assert.equal(await page.locator('ol.steps > li').count(), 6);
    assert.match(await page.textContent('ol.steps'), /Scriptable/);
    const copy = page.getByRole('button', { name: 'Copy widget script' });
    await copy.click();
    await page.locator('.toast', { hasText: 'Copied' }).waitFor();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(text, /const CONFIG = /);
    assert.ok(text.includes(`${app.base}/data/words.json`), 'absolute data URL');
    assert.match(text, /"level":2/);
    assert.match(text, /"time":"06:45"/);
    assert.match(text, /function dailyWord/);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('when copying fails the script is shown for manual copy', async () => {
  const app = await openApp({
    state: { onboarded: true }, date: '2026-12-21', hash: '#/settings/widget',
    setup: (page) => page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('denied')) } });
    }),
  });
  try {
    const { page } = app;
    await page.getByRole('button', { name: 'Copy widget script' }).click();
    const box = page.locator('textarea.code-box');
    await box.waitFor();
    assert.match(await box.inputValue(), /const CONFIG = /);
  } finally { await app.close(); }
});
