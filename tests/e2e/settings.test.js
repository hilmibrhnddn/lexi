import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openApp, WORDS } from './helpers.js';
import { dailyWord } from '../../js/daily.js';

const DAY = '2026-12-21';
const on = (...days) => Object.fromEntries(days.map((d) => [d, { viewed: true }]));

test('Progress shows the streak, stats and 30 days', async () => {
  const app = await openApp({
    state: {
      onboarded: true, activity: on('2026-12-19', '2026-12-20', '2026-12-21'),
      quiz: { answered: 4, correct: 3 }, saved: { [WORDS[0].id]: DAY },
      history: [{ id: WORDS[0].id, date: DAY, kind: 'daily' }],
    },
    date: DAY, hash: '#/progress',
  });
  try {
    const { page } = app;
    assert.equal((await page.textContent('.streak .big-number')).trim(), '3');
    assert.match(await page.textContent('.stat-grid'), /75%/);
    assert.equal(await page.locator('.days .day').count(), 30);
    assert.equal(await page.locator('.days .day.on').count(), 3);
    assert.equal(await page.locator('.days .day.today').count(), 1);
  } finally { await app.close(); }
});

test('accent and appearance change the page and are saved', async () => {
  const app = await openApp({ state: { onboarded: true }, date: DAY, hash: '#/settings' });
  try {
    const { page } = app;
    await page.click('[data-accent="teal"]');
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()), '#0f766e');
    await page.getByRole('button', { name: 'Dark' }).click();
    assert.equal(await page.getAttribute('html', 'data-theme'), 'dark');
    const s = await app.stored();
    assert.equal(s.accent, 'teal');
    assert.equal(s.theme, 'dark');
  } finally { await app.close(); }
});

test('changing level changes the daily word; topics and voice are saved', async () => {
  const app = await openApp({ state: { onboarded: true }, date: DAY, hash: '#/settings' });
  try {
    const { page } = app;
    await page.selectOption('#level', '3');
    await page.getByRole('button', { name: 'Nature & Science' }).click();
    await page.selectOption('#voice', 'gb');
    const s = await app.stored();
    assert.equal(s.level, 3);
    assert.deepEqual(s.topics, ['nature']);
    assert.equal(s.voice, 'gb');
    await page.click('nav.tabbar a[data-tab="today"]');
    await page.waitForSelector('#app[data-route="/today"]');
    const expected = dailyWord(WORDS, 3, ['nature'], DAY);
    assert.equal((await page.textContent('.word-card.today .headword')).trim(), expected.w);
  } finally { await app.close(); }
});

test('reminder settings are saved', async () => {
  const app = await openApp({ state: { onboarded: true }, date: DAY, hash: '#/settings' });
  try {
    const { page } = app;
    await page.fill('#reminder-time', '07:15');
    await page.locator('#reminder-time').dispatchEvent('change');
    await page.click('#reminder-on');
    assert.deepEqual((await app.stored()).reminder, { on: false, time: '07:15' });
  } finally { await app.close(); }
});

test('export then import restores the backup', async () => {
  const app = await openApp({ state: { onboarded: true, accent: 'rose', saved: { [WORDS[5].id]: DAY } }, date: DAY, hash: '#/settings' });
  try {
    const { page } = app;
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Export backup' }).click(),
    ]);
    assert.equal(download.suggestedFilename(), `lexi-backup-${DAY}.json`);
    const file = await download.path();
    const backup = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(backup.app, 'lexi');
    await page.click('[data-accent="amber"]');
    assert.equal((await app.stored()).accent, 'amber');
    await page.setInputFiles('#import-file', file);
    await page.locator('.toast', { hasText: 'Backup restored' }).waitFor();
    const s = await app.stored();
    assert.equal(s.accent, 'rose');
    assert.equal(s.saved[WORDS[5].id], DAY);
  } finally { await app.close(); }
});

test('importing a file that is not a backup says so', async () => {
  const app = await openApp({ state: { onboarded: true }, date: DAY, hash: '#/settings' });
  try {
    await app.page.setInputFiles('#import-file', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"foo":1}') });
    await app.page.locator('.toast', { hasText: 'Not a Lexi backup' }).waitFor();
  } finally { await app.close(); }
});

test('reset returns to onboarding with fresh data', async () => {
  const app = await openApp({ state: { onboarded: true, level: 3, saved: { [WORDS[1].id]: DAY } }, date: DAY, hash: '#/settings' });
  try {
    const { page } = app;
    let asked = '';
    page.once('dialog', (d) => { asked = d.message(); d.accept(); });
    await page.getByRole('button', { name: 'Reset Lexi' }).click();
    await page.waitForFunction(() => location.hash === '#/onboarding');
    for (const lost of ['words', 'facts', 'books', 'highlights', 'answers', 'progress']) assert.ok(asked.includes(lost), `${lost}: ${asked}`);
    const s = await app.stored();
    assert.equal(s.onboarded, false);
    assert.deepEqual(s.saved, {});
  } finally { await app.close(); }
});

test('About credits the word sources', async () => {
  const app = await openApp({ state: { onboarded: true }, date: DAY, hash: '#/settings' });
  try {
    const text = await app.page.textContent('.about');
    assert.match(text, /Open English WordNet/);
    assert.match(text, /Etymological Wordnet/);
    assert.match(text, /not affiliated/);
  } finally { await app.close(); }
});
