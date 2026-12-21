import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers.js';

async function answerAll(page, decide) {
  for (let i = 0; i < 18; i++) {
    const q = page.locator('.question');
    await q.waitFor();
    assert.equal(await q.getAttribute('data-index'), String(i));
    const level = Number(await q.getAttribute('data-level'));
    if (decide(level)) await page.click('.option[data-answer="true"]');
    else await page.click('.option:has-text("I don\'t know")');
  }
}

test('level test, picking another level and one topic', async () => {
  const app = await openApp();
  try {
    const { page } = app;
    await page.getByRole('button', { name: 'Start' }).click();
    await answerAll(page, () => false);
    await page.locator('.result').waitFor();
    assert.match(await page.textContent('.result'), /Intermediate/);
    await page.getByRole('button', { name: /^Advanced/ }).click();
    await page.getByRole('button', { name: 'Use this level' }).click();
    await page.getByRole('button', { name: 'Mind & Ideas' }).click();
    await page.getByRole('button', { name: 'Finish' }).click();
    await page.waitForFunction(() => location.hash === '#/today');
    const s = await app.stored();
    assert.equal(s.level, 2);
    assert.deepEqual(s.topics, ['mind']);
    assert.equal(s.onboarded, true);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('knowing level 1 and 2 words suggests Advanced', async () => {
  const app = await openApp();
  try {
    const { page } = app;
    await page.getByRole('button', { name: 'Start' }).click();
    await answerAll(page, (level) => level <= 2);
    await page.locator('.result').waitFor();
    assert.match(await page.textContent('.result h1'), /Advanced/);
  } finally { await app.close(); }
});

test('skipping the test and keeping all topics', async () => {
  const app = await openApp();
  try {
    const { page } = app;
    await page.getByRole('button', { name: /Skip/ }).click();
    await page.getByRole('button', { name: /^Expert/ }).click();
    await page.getByRole('button', { name: 'Use this level' }).click();
    assert.equal(await page.getAttribute('button:has-text("All topics")', 'aria-pressed'), 'true');
    await page.getByRole('button', { name: 'Finish' }).click();
    await page.waitForFunction(() => location.hash === '#/today');
    const s = await app.stored();
    assert.equal(s.level, 3);
    assert.deepEqual(s.topics, []);
  } finally { await app.close(); }
});

test('choosing a topic then All topics clears the topics', async () => {
  const app = await openApp();
  try {
    const { page } = app;
    await page.getByRole('button', { name: /Skip/ }).click();
    await page.getByRole('button', { name: 'Use this level' }).click();
    await page.getByRole('button', { name: 'Talk & Writing' }).click();
    assert.equal(await page.getAttribute('button:has-text("All topics")', 'aria-pressed'), 'false');
    await page.getByRole('button', { name: 'All topics' }).click();
    assert.equal(await page.getAttribute('button:has-text("Talk & Writing")', 'aria-pressed'), 'false');
    await page.getByRole('button', { name: 'Finish' }).click();
    await page.waitForFunction(() => location.hash === '#/today');
    assert.deepEqual((await app.stored()).topics, []);
  } finally { await app.close(); }
});

test('retaking the test keeps topics and returns to Settings', async () => {
  const app = await openApp({ state: { onboarded: true, level: 3, topics: ['talk'] }, hash: '#/onboarding?retake=1' });
  try {
    const { page } = app;
    await page.getByRole('button', { name: 'Start' }).click();
    await answerAll(page, () => false);
    await page.getByRole('button', { name: 'Use this level' }).click();
    await page.waitForFunction(() => location.hash === '#/settings');
    const s = await app.stored();
    assert.equal(s.level, 1);
    assert.deepEqual(s.topics, ['talk']);
  } finally { await app.close(); }
});
