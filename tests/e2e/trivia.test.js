import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, FIXTURE } from './helpers.js';

const DAY = '2026-12-21';
const open = (extra = {}) => openApp({ state: { onboarded: true }, date: DAY, hash: '#/practice/trivia', facts: FIXTURE, ...extra });

test('Practice shows a Trivia card', async () => {
  const app = await open({ hash: '#/practice' });
  try {
    const card = app.page.locator('a.game-card[href="#/practice/trivia"]');
    await card.waitFor();
    assert.match(await card.textContent(), /Trivia/);
    assert.match(await card.textContent(), /10 questions about the facts/);
    assert.doesNotMatch(await card.textContent(), /Best/);
  } finally { await app.close(); }
});

test('Trivia: ten right answers give 10/10 and are saved', async () => {
  const app = await open();
  try {
    const { page } = app;
    for (let i = 0; i < 10; i++) {
      await page.locator(`.question[data-index="${i}"]`).waitFor();
      if (i === 0) assert.match(await page.textContent('.question'), /Pick the right answer\./);
      await page.click('.option[data-answer="true"]');
      assert.match(await page.textContent('.feedback'), /Right!/);
      await page.getByRole('button', { name: i < 9 ? 'Next' : 'See results' }).click();
    }
    await page.locator('.trivia-result').waitFor();
    const text = await page.textContent('.trivia-result');
    assert.match(text, /Trivia complete/);
    assert.match(text, /10\/10/);
    assert.match(text, /Best: 10/);
    assert.deepEqual((await app.stored()).games.trivia, { played: 1, best: 10 });
    await page.getByRole('button', { name: 'Play again' }).click();
    await page.locator('.question[data-index="0"]').waitFor();
    await page.goto(page.url().replace(/#.*$/, '#/practice'));
    await page.getByRole('link', { name: 'Trivia' }).waitFor();
    assert.match(await page.textContent('a.game-card[href="#/practice/trivia"]'), /Best: 10\/10/);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('Trivia: a wrong answer links to the fact', async () => {
  const app = await open();
  try {
    const { page } = app;
    const id = await page.getAttribute('.question', 'data-fact');
    const title = FIXTURE.facts.find((f) => f.id === id).title;
    await page.click('.option:not([data-answer="true"])');
    assert.equal(await page.locator('.option.wrong').count(), 1);
    assert.match(await page.textContent('.feedback'), /Not quite\./);
    const link = page.locator(`.feedback a[href="#/fact/${id}"]`);
    assert.equal((await link.textContent()), `Read the fact: ${title}`);
  } finally { await app.close(); }
});

test('Trivia: reading a fact mid-game and coming back resumes the game', async () => {
  const app = await open();
  try {
    const { page } = app;
    const played = (await app.stored()).games.trivia.played;
    const answer = async (i) => {
      await page.locator(`.question[data-index="${i}"]`).waitFor();
      await page.click('.option[data-answer="true"]');
    };
    const next = (i) => page.getByRole('button', { name: i < 9 ? 'Next' : 'See results' }).click();
    for (let i = 0; i < 3; i++) {
      await answer(i);
      if (i < 2) await next(i);
    }
    await page.click('.feedback a[href^="#/fact/"]');
    await page.waitForSelector('.fact-page');
    await page.goBack();
    await page.waitForSelector('#app[data-route="/practice/trivia"] .question');
    assert.match(await page.textContent('.question .eyebrow'), /4 of 10/);
    for (let i = 3; i < 10; i++) {
      await answer(i);
      await next(i);
    }
    await page.locator('.trivia-result').waitFor();
    assert.match(await page.textContent('.trivia-result'), /10\/10/);
    assert.equal((await app.stored()).games.trivia.played, played + 1);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('Progress shows fact tiles and the Trivia best', async () => {
  const id = FIXTURE.facts[0].id;
  const app = await open({
    hash: '#/progress',
    state: { onboarded: true, facts: { read: { [id]: DAY, 'gone-fact': DAY }, saved: { [id]: DAY } }, games: { hangman: { played: 0, won: 0 }, gaps: { best: 0 }, relay: { best: 0 }, trivia: { played: 2, best: 7 } } },
  });
  try {
    const { page } = app;
    await page.locator('.stat-grid').waitFor();
    const tile = async (label) => page.locator('.stat', { hasText: label }).locator('.n').textContent();
    assert.equal(await tile('Facts read'), '1');
    assert.equal(await tile('Facts saved'), '1');
    assert.equal(await page.locator('.stat').count(), 6);
    assert.match(await page.locator('.list-item', { hasText: 'Trivia' }).textContent(), /Best 7\/10/);
    assert.match(await page.textContent('#app'), /answered it right on four review days in a row/);
  } finally { await app.close(); }
});

test('Trivia says facts could not load when the facts file is missing', async () => {
  const app = await open({ facts: 404 });
  try {
    await app.page.waitForSelector('#app[data-route="/practice/trivia"]');
    assert.match(await app.page.textContent('#app'), /Facts couldn't load/);
    assert.equal(await app.page.locator('.option').count(), 0);
  } finally { await app.close(); }
});
