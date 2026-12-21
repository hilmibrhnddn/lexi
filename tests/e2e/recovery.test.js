import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers.js';

const DAY = '2026-12-21';
const BROKEN = {
  onboarded: true, level: 4, history: [null], srs: { abc: null }, saved: { tacit: true }, topics: ['bogus'],
};

for (const hash of ['#/today', '#/practice', '#/words', '#/settings/widget', '#/progress']) {
  test(`broken saved values still open ${hash}`, async () => {
    const app = await openApp({ state: BROKEN, date: DAY, hash });
    try {
      assert.equal(await app.page.getAttribute('#app', 'data-route'), hash.slice(1));
      assert.doesNotMatch(await app.page.textContent('#app'), /couldn't start|went wrong/);
      assert.deepEqual(app.errors, []);
    } finally { await app.close(); }
  });
}

test('a screen that fails shows a way back instead of a dead end', async () => {
  const app = await openApp({
    state: { onboarded: true }, date: DAY, hash: '#/word/zzbroken',
    setup: (page) => page.route('**/data/words.json', async (route) => {
      const res = await route.fetch();
      const json = await res.json();
      json.words.push({ id: 'zzbroken', w: 'zzbroken', pos: 'noun', ipa: {}, senses: [], syn: [], origin: null, level: 1, topics: [] });
      await route.fulfill({ response: res, json });
    }),
  });
  try {
    const text = await app.page.textContent('#app');
    assert.match(text, /Something went wrong on this screen/);
    await app.page.getByRole('link', { name: 'Open Settings' }).click();
    await app.page.waitForSelector('#app[data-route="/settings"]');
    assert.ok(await app.page.getByRole('button', { name: 'Reset Lexi' }).isVisible());
  } finally { await app.close(); }
});
