import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, FIXTURE, WORDS } from './helpers.js';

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
