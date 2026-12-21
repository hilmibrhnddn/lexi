import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, WORDS } from './helpers.js';

const DAY = '2026-12-21';
const [a, b, c] = [WORDS[100], WORDS[200], WORDS[300]];
const learning = {
  onboarded: true,
  history: [
    { id: a.id, date: '2026-12-20', kind: 'daily' },
    { id: b.id, date: '2026-12-19', kind: 'daily' },
    { id: c.id, date: '2026-12-18', kind: 'daily' },
  ],
  srs: {
    a: undefined,
    [a.id]: { box: 1, due: '2026-12-20', right: 0, wrong: 0 },
    [b.id]: { box: 2, due: '2026-12-25', right: 1, wrong: 0 },
    [c.id]: { box: 2, due: '2026-12-25', right: 1, wrong: 0 },
  },
};
delete learning.srs.a;

test('the practice hub shows due words and the games', async () => {
  const app = await openApp({ state: learning, date: DAY, hash: '#/practice' });
  try {
    const text = await app.page.textContent('#app');
    assert.match(text, /1 word due for review/);
    for (const g of ['Hangman', 'Fill the Gap', 'Word Relay']) assert.match(text, new RegExp(g));
  } finally { await app.close(); }
});

test('the daily quiz: five right answers', async () => {
  const app = await openApp({ state: learning, date: DAY, hash: '#/practice' });
  try {
    const { page } = app;
    await page.getByRole('link', { name: /Start quiz/ }).click();
    for (let i = 0; i < 5; i++) {
      await page.locator(`.question[data-index="${i}"]`).waitFor();
      if (i === 0) assert.equal(await page.getAttribute('.question', 'data-word'), a.id);
      await page.click('.option[data-answer="true"]');
      assert.equal(await page.locator('.option.correct').count(), 1);
      await page.getByRole('button', { name: i < 4 ? 'Next' : 'See results' }).click();
    }
    await page.locator('.quiz-result').waitFor();
    assert.match(await page.textContent('.quiz-result'), /5\/5/);
    const s = await app.stored();
    assert.equal(s.activity[DAY].quiz, true);
    assert.deepEqual(s.quiz, { answered: 5, correct: 5 });
    assert.equal(s.srs[a.id].box, 2);
    await page.getByRole('link', { name: 'Done' }).click();
    await page.waitForSelector('#app[data-route="/practice"]');
    assert.match(await page.textContent('#app'), /Done today/);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('a wrong quiz answer is marked and sends the word back to box 1', async () => {
  const app = await openApp({ state: learning, date: DAY, hash: '#/practice/quiz' });
  try {
    const { page } = app;
    await page.click('.option:not([data-answer="true"])');
    assert.equal(await page.locator('.option.wrong').count(), 1);
    assert.equal(await page.locator('.option.correct').count(), 1);
    const s = await app.stored();
    assert.equal(s.srs[a.id].box, 1);
    assert.equal(s.srs[a.id].wrong, 1);
  } finally { await app.close(); }
});

test('hangman: guessing the word wins', async () => {
  const app = await openApp({ state: learning, date: DAY, hash: '#/practice/hangman' });
  try {
    const { page } = app;
    const word = await page.getAttribute('.hangman', 'data-word');
    assert.ok(word && word.length >= 4);
    for (const ch of new Set(word.toLowerCase())) await page.click(`.key[data-key="${ch}"]`);
    assert.match(await page.textContent('.hangman-result'), /You got it/);
    assert.deepEqual((await app.stored()).games.hangman, { played: 1, won: 1 });
  } finally { await app.close(); }
});

test('hangman: six misses lose and reveal the word', async () => {
  const app = await openApp({ state: learning, date: DAY, hash: '#/practice/hangman' });
  try {
    const { page } = app;
    const word = (await page.getAttribute('.hangman', 'data-word')).toLowerCase();
    const misses = 'abcdefghijklmnopqrstuvwxyz'.split('').filter((l) => !word.includes(l)).slice(0, 6);
    for (const l of misses) await page.click(`.key[data-key="${l}"]`);
    assert.match(await page.textContent('.hangman-result'), new RegExp(word));
    assert.deepEqual((await app.stored()).games.hangman, { played: 1, won: 0 });
  } finally { await app.close(); }
});

test('fill the gap: ten rounds then a score', async () => {
  const app = await openApp({
    state: learning, date: DAY, hash: '#/practice/gaps',
    setup: (page) => page.route('**/data/words.json', async (route) => {
      const res = await route.fetch();
      const json = await res.json();
      for (const w of json.words) w.use = [`Yesterday we talked about ${w.w} for a while.`, `Nobody expected ${w.w} to come up again.`];
      await route.fulfill({ response: res, json });
    }),
  });
  try {
    const { page } = app;
    for (let i = 0; i < 10; i++) {
      await page.locator(`.question[data-index="${i}"]`).waitFor();
      const prompt = await page.textContent('.question .prompt');
      assert.match(prompt, /_____/);
      assert.match(prompt.trim(), /[.!?]$/);
      await page.click('.option[data-answer="true"]');
      await page.getByRole('button', { name: i < 9 ? 'Next' : 'See results' }).click();
    }
    assert.match(await page.textContent('.gaps-result'), /10\/10/);
    assert.equal((await app.stored()).games.gaps.best, 10);
  } finally { await app.close(); }
});

test('word relay: the clock runs out and the best score is kept', async () => {
  const app = await openApp({ state: learning, clock: new Date(`${DAY}T09:00:00`), hash: '#/practice/relay' });
  try {
    const { page } = app;
    await page.getByRole('button', { name: 'Start' }).click();
    await page.click('.option[data-answer="true"]');
    assert.match(await page.textContent('.delta'), /\+2s/);
    await page.clock.runFor(61000);
    assert.equal(await page.locator('.relay-result').count(), 0);
    await page.clock.runFor(2000);
    await page.locator('.relay-result').waitFor();
    assert.match(await page.textContent('.relay-result'), /1/);
    assert.equal((await app.stored()).games.relay.best, 1);
  } finally { await app.close(); }
});
