import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, WORDS } from './helpers.js';
import { dailyWord } from '../../js/daily.js';

const DAY = '2026-12-21';
const todays = dailyWord(WORDS, 1, [], DAY);

test("Today shows the day's word with its details", async () => {
  const app = await openApp({ state: { onboarded: true }, date: DAY });
  try {
    const card = app.page.locator('.word-card.today');
    assert.equal((await card.locator('.headword').textContent()).trim(), todays.w);
    assert.ok((await card.locator('.pron').textContent()).includes(todays.ipa.us || todays.ipa.gb));
    assert.equal((await card.locator('.definition').textContent()).trim(), todays.senses[0].def);
    assert.equal(await card.locator('.origin').count(), todays.origin ? 1 : 0);
    if (todays.senses[0].ex.length) assert.ok(await card.locator('.examples li').count() >= 1);
    const s = await app.stored();
    assert.deepEqual(s.history, [{ id: todays.id, date: DAY, kind: 'daily' }]);
    assert.equal(s.activity[DAY].viewed, true);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('Next word shows new words without limit', async () => {
  const app = await openApp({ state: { onboarded: true }, date: DAY });
  try {
    const seen = new Set([todays.w]);
    for (let i = 0; i < 3; i++) {
      await app.page.getByRole('button', { name: 'Next word' }).click();
      const w = (await app.page.locator('.word-card.extra .headword').textContent()).trim();
      assert.ok(!seen.has(w), `repeat ${w}`);
      seen.add(w);
    }
    const s = await app.stored();
    assert.equal(s.history.filter((h) => h.kind === 'daily').length, 1);
    assert.equal(s.history.filter((h) => h.kind === 'extra').length, 3);
  } finally { await app.close(); }
});

test('saving a word survives a reload', async () => {
  const app = await openApp({ state: { onboarded: true }, date: DAY });
  try {
    const btn = app.page.locator('.word-card.today .save-btn');
    await btn.click();
    assert.equal(await btn.getAttribute('aria-pressed'), 'true');
    assert.equal((await app.stored()).saved[todays.id], DAY);
    await app.page.reload();
    await app.page.waitForSelector('#app[data-ready]');
    assert.equal(await app.page.locator('.word-card.today .save-btn').getAttribute('aria-pressed'), 'true');
  } finally { await app.close(); }
});

test('the speaker button speaks the word', async () => {
  const app = await openApp({
    state: { onboarded: true }, date: DAY,
    setup: (page) => page.addInitScript(() => {
      window.__spoken = [];
      Object.defineProperty(window, 'speechSynthesis', {
        value: { speak: (u) => window.__spoken.push(u.text), cancel() {}, getVoices: () => [] },
      });
    }),
  });
  try {
    await app.page.locator('.word-card.today .pron button').click();
    assert.deepEqual(await app.page.evaluate(() => window.__spoken), [todays.w]);
  } finally { await app.close(); }
});

test('the app moves to the next day when left open overnight', async () => {
  const app = await openApp({ state: { onboarded: true }, clock: new Date(`${DAY}T23:59:30`) });
  try {
    assert.equal((await app.page.locator('.word-card.today .headword').textContent()).trim(), todays.w);
    await app.page.clock.runFor(120000);
    await app.page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    const next = dailyWord(WORDS, 1, [], '2026-12-22');
    await app.page.waitForFunction((w) => document.querySelector('.word-card.today .headword')?.textContent.trim() === w, next.w);
    const s = await app.stored();
    assert.equal(s.activity['2026-12-22'].viewed, true);
  } finally { await app.close(); }
});

test('a word with missing optional fields shows only what it has', async () => {
  const fixture = {
    id: 'zzfixture', w: 'zzfixture', pos: 'noun', ipa: { gb: 'zɪks' },
    senses: [{ def: 'a test word', ex: [] }], syn: [], origin: null, level: 1, topics: [],
  };
  const app = await openApp({
    state: { onboarded: true }, date: DAY, hash: '#/word/zzfixture',
    setup: (page) => page.route('**/data/words.json', async (route) => {
      const res = await route.fetch();
      const json = await res.json();
      json.words.push(fixture);
      await route.fulfill({ response: res, json });
    }),
  });
  try {
    const card = app.page.locator('.word-card');
    assert.equal((await card.locator('.headword').textContent()).trim(), 'zzfixture');
    assert.equal(await card.locator('.origin').count(), 0);
    assert.equal(await card.locator('.examples').count(), 0);
    assert.equal(await card.locator('.synonyms').count(), 0);
    assert.equal(await card.locator('.senses').count(), 0);
    assert.equal(await card.locator('.usage').count(), 0);
    assert.ok((await card.locator('.pron').textContent()).includes('zɪks'));
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('the word card shows How to use it', async () => {
  const fixture = {
    id: 'zzfixture', w: 'zzfixture', pos: 'noun', ipa: { gb: 'zɪks' },
    senses: [{ def: 'a test word', ex: [] }], syn: [], origin: null, level: 1, topics: [],
    use: ['She kept a zzfixture on her desk.', 'The zzfixture was easy to find.'],
  };
  const app = await openApp({
    state: { onboarded: true }, date: DAY, hash: '#/word/zzfixture',
    setup: (page) => page.route('**/data/words.json', async (route) => {
      const res = await route.fetch();
      const json = await res.json();
      json.words.push(fixture);
      await route.fulfill({ response: res, json });
    }),
  });
  try {
    const usage = app.page.locator('.word-card .usage');
    assert.equal((await usage.locator('.block-title').textContent()).trim(), 'How to use it');
    assert.equal(await usage.locator('li').count(), 2);
    assert.equal(await usage.locator('li b').count(), 2);
    assert.equal((await usage.locator('li b').first().textContent()), 'zzfixture');
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('an unknown word id shows a not-found message', async () => {
  const app = await openApp({ state: { onboarded: true }, date: DAY, hash: '#/word/nope-nope' });
  try {
    assert.match(await app.page.textContent('#app'), /Word not found/);
  } finally { await app.close(); }
});
