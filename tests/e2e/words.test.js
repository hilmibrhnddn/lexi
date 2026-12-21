import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, WORDS } from './helpers.js';
import { dailyWord } from '../../js/daily.js';

const DAY = '2026-12-21';
const [a, b, c] = [WORDS[10], WORDS[20], WORDS[30]];

test('saved words are listed newest first', async () => {
  const app = await openApp({
    state: { onboarded: true, saved: { [a.id]: '2026-12-19', [b.id]: '2026-12-21' } },
    date: DAY, hash: '#/words',
  });
  try {
    const titles = await app.page.locator('.saved-list .title').allTextContents();
    assert.deepEqual(titles.map((t) => t.trim()), [b.w, a.w]);
    assert.ok((await app.page.locator('.saved-list').textContent()).includes(b.senses[0].def.slice(0, 20)));
  } finally { await app.close(); }
});

test('history is grouped by date, newest first', async () => {
  const app = await openApp({
    state: {
      onboarded: true,
      history: [
        { id: c.id, date: '2026-12-21', kind: 'extra' },
        { id: b.id, date: '2026-12-21', kind: 'daily' },
        { id: a.id, date: '2026-12-20', kind: 'daily' },
      ],
    },
    date: DAY, hash: '#/words',
  });
  try {
    await app.page.getByRole('button', { name: 'History' }).click();
    const groups = app.page.locator('.history-group');
    assert.equal(await groups.count(), 2);
    assert.deepEqual((await groups.nth(0).locator('.title').allTextContents()).map((t) => t.trim()), [c.w, b.w]);
    assert.match(await groups.nth(1).locator('.section-title').textContent(), /20 Dec/);
  } finally { await app.close(); }
});

test('search finds any word and opens it', async () => {
  const target = dailyWord(WORDS, 1, [], DAY);
  const app = await openApp({ state: { onboarded: true }, date: DAY, hash: '#/words' });
  try {
    await app.page.fill('input[type="search"]', target.w.slice(0, 3));
    const hit = app.page.locator(`.search-results .list-item[data-id="${target.id}"]`);
    await hit.click();
    await app.page.waitForSelector(`#app[data-route="/word/${target.id}"]`);
    assert.equal((await app.page.locator('.word-card .headword').textContent()).trim(), target.w);
  } finally { await app.close(); }
});

test('empty saved list shows a hint', async () => {
  const app = await openApp({ state: { onboarded: true }, date: DAY, hash: '#/words' });
  try {
    assert.match(await app.page.textContent('.empty'), /Tap the heart/);
  } finally { await app.close(); }
});
