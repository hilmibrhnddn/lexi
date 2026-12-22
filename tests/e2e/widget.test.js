import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, FIXTURE } from './helpers.js';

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

test('Settings opens the fact widget page and copies a fact script', async () => {
  const app = await openApp({
    state: { onboarded: true }, date: '2026-12-21', hash: '#/settings', facts: FIXTURE,
    contextOptions: { permissions: ['clipboard-read', 'clipboard-write'] },
  });
  try {
    const { page } = app;
    await page.getByRole('link', { name: 'Set up fact widget' }).click();
    await page.waitForSelector('#app[data-route="/settings/fact-widget"]');
    assert.match(await page.textContent('h1'), /Fact widget/);
    assert.match(await page.textContent('ol.steps'), /Lexi Facts/);
    const copy = page.getByRole('button', { name: 'Copy widget script' });
    await page.waitForFunction(() => !document.querySelector('.btn-primary').disabled);
    await copy.click();
    await page.locator('.toast', { hasText: 'Copied' }).waitFor();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    assert.match(text, /const CONFIG = /);
    assert.match(text, /function dailyFact/);
    assert.ok(text.includes(`${app.base}/data/facts.json`), 'absolute data URL');
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('About lists the fact credits', async () => {
  const app = await openApp({ state: { onboarded: true }, date: '2026-12-21', hash: '#/settings', facts: FIXTURE });
  try {
    const about = await app.page.textContent('.about');
    assert.match(about, /Facts adapted from:/);
    for (const c of FIXTURE.credits) assert.ok(about.includes(c), c);
    assert.match(about, /CC BY-NC-SA 4\.0/);
  } finally { await app.close(); }
});
