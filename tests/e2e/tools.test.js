import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './helpers.js';
import { defaultState, finishIdea, saveAnswer } from '../../js/store.js';
import { built } from '../fixtures/books.mjs';

const DAY = '2026-12-23';
const BOOKS = built();
const [ONE] = BOOKS.index.books;
const ids = ONE.ideas.map((i) => i.id);
const start = () => ({ ...defaultState(), onboarded: true });

async function withApp(n, state, fn) {
  const app = await openApp({ date: DAY, books: BOOKS, hash: n === null ? `#/book/${ONE.id}` : `#/read/${ONE.id}/${ids[n]}`, state });
  try { await fn(app.page, app); assert.deepEqual(app.errors, []); } finally { await app.close(); }
}

test('the slider changes its result by touch and by keyboard', () => withApp(0, start(), async (page) => {
  const tool = page.locator('.tool');
  const slider = tool.getByRole('slider', { name: 'Get 1% better every day for' });
  assert.match(await tool.textContent(), /180 days/);
  assert.match(await tool.textContent(), /about 6\.0 times/);
  assert.equal(await slider.getAttribute('aria-valuetext'), '180 days');
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  assert.ok(box.height >= 43.5, `slider height ${box.height}`);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width - 1, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  assert.match(await tool.textContent(), /365 days/);
  assert.match(await tool.textContent(), /about 37\.8 times/);
  await page.keyboard.press('ArrowLeft');
  assert.match(await tool.textContent(), /360 days/);
  assert.equal(await slider.getAttribute('aria-valuetext'), '360 days');
}));

test('what you type is kept, shown on the book page, and never treated as code', () => withApp(1, start(), async (page, app) => {
  await page.getByLabel('Something you already do').fill('<b>pour</b> tea');
  await page.getByLabel('Your new habit').fill('read one page');
  const want = 'After I <b>pour</b> tea, I will read one page.';
  assert.equal(await page.locator('.tool .made').textContent(), want);
  assert.deepEqual((await app.stored()).books.answers, { [ONE.id]: { stack: { a: '<b>pour</b> tea', b: 'read one page' } } });
  await page.reload();
  await page.waitForSelector('.tool .made');
  assert.equal(await page.getByLabel('Your new habit').inputValue(), 'read one page');
  assert.equal(await page.locator('.tool .made').textContent(), want);
  assert.equal(await page.locator('.tool b').count(), 0);
  await page.evaluate((id) => { location.hash = `#/book/${id}`; }, ONE.id);
  await page.waitForSelector('.answers');
  assert.ok((await page.textContent('.answers')).includes(want));
  assert.equal(await page.locator('.answers b').count(), 0);
}));

test('the typing fields do not make the iPhone zoom in', () => withApp(1, start(), async (page) => {
  const sizes = await page.locator('.tool input').evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
  assert.ok(sizes.length === 2 && sizes.every((s) => s >= 16), String(sizes));
}));

test('the book page shows no answers when there are none, or only blanks', () => {
  const s = saveAnswer(finishIdea(start(), ONE.id, ONE.ideas[0], ids, DAY), ONE.id, 'stack', 'a', '  ');
  return withApp(null, s, async (page) => {
    await page.waitForSelector('.worth');
    assert.equal(await page.locator('.answers').count(), 0);
  });
});

test('the sorter gives a reason for every card and a total, by tapping only', () => withApp(2, start(), async (page) => {
  const tool = page.locator('.tool-sorter');
  const { cards, groups } = BOOKS.books[ONE.id].ideas[2].tool;
  const label = (id) => groups.find((g) => g.id === id).label;
  for (const [i, card] of cards.entries()) {
    assert.equal(await tool.locator('.tool-prompt').textContent(), card.text);
    assert.equal(await tool.locator('.tool-count').textContent(), `Card ${i + 1} of ${cards.length}`);
    // The first card goes to the wrong group on purpose.
    const pick = i ? card.group : groups.find((g) => g.id !== card.group).id;
    await tool.getByRole('button', { name: label(pick), exact: true }).tap();
    const said = await tool.locator('.feedback').textContent();
    assert.ok(said.includes(card.why), said);
    assert.equal(said.includes(`It goes under "${label(card.group)}".`), i === 0, said);
    await tool.getByRole('button', { name: i + 1 < cards.length ? 'Next card' : 'See how you did' }).tap();
  }
  assert.match(await tool.textContent(), /You put 4 of 5 in the right group\./);
  await tool.getByRole('button', { name: 'Sort again' }).tap();
  assert.equal(await tool.locator('.tool-prompt').textContent(), cards[0].text);
}));

test('better reply explains a poor choice and a good one, then goes on', () => withApp(3, start(), async (page) => {
  const tool = page.locator('.tool-reply');
  const [first, second] = BOOKS.books[ONE.id].ideas[3].tool.scenes;
  assert.equal(await tool.locator('.tool-prompt').textContent(), first.scene);
  assert.equal(await tool.locator('.option').count(), 3);
  await tool.getByRole('button', { name: 'Mine is worse.' }).tap();
  assert.ok((await tool.locator('.feedback').textContent()).includes('Now the talk is about you.'));
  assert.equal(await tool.getByRole('button', { name: 'Next scene' }).count(), 0, 'try another reply first');
  assert.equal(await tool.getByRole('button', { name: 'Mine is worse.' }).isDisabled(), true);
  await tool.getByRole('button', { name: 'What part of it is hardest?' }).tap();
  assert.ok((await tool.locator('.feedback').textContent()).includes('It lets your friend choose'));
  await tool.getByRole('button', { name: 'Next scene' }).tap();
  assert.equal(await tool.locator('.tool-prompt').textContent(), second.scene);
  await tool.getByRole('button', { name: 'How did you sleep?' }).tap();
  assert.equal(await tool.getByRole('button', { name: 'Next scene' }).count(), 0);
  await tool.getByRole('button', { name: 'Start again' }).tap();
  assert.equal(await tool.locator('.tool-prompt').textContent(), first.scene);
}));

test('the timer pauses, skips, and is right after the phone was asleep', async () => {
  const app = await openApp({ clock: new Date(`${DAY}T09:00:00`), books: BOOKS, hash: `#/read/${ONE.id}/${ids[4]}`, state: start() });
  try {
    const { page } = app;
    const tool = page.locator('.tool-timer');
    const left = () => tool.locator('.tool-value').textContent();
    const tap = (name) => tool.getByRole('button', { name, exact: true }).tap();
    assert.equal(await left(), '20:00');
    assert.match(await tool.textContent(), /keeps the time if your phone locks or you leave this page/);
    await page.clock.pauseAt(new Date(`${DAY}T09:01:00`));
    await tap('Start');
    await page.clock.runFor(61000);
    assert.equal(await left(), '18:59');
    await page.clock.fastForward(5 * 60000);
    assert.equal(await left(), '13:59');
    await tap('Pause');
    await page.clock.runFor(60000);
    assert.equal(await left(), '13:59');
    await tap('Go on');
    await page.clock.runFor(1000);
    assert.equal(await left(), '13:58');
    await tap('Skip');
    assert.equal(await left(), '5:00');
    assert.equal(await tool.locator('.tool-prompt').textContent(), 'Rest');
    assert.match(await tool.textContent(), /look out of the window/);
    await page.clock.fastForward(30 * 60000);
    assert.match(await tool.textContent(), /All done/);
    await tap('Start again');
    assert.equal(await left(), '20:00');
    await page.getByRole('button', { name: 'Next idea' }).tap();
    await page.clock.runFor(5000);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('a timer that ran out while the phone slept is at the right step', async () => {
  const app = await openApp({ clock: new Date(`${DAY}T09:00:00`), books: BOOKS, hash: `#/read/${ONE.id}/${ids[4]}`, state: start() });
  try {
    const { page } = app;
    await page.clock.pauseAt(new Date(`${DAY}T09:01:00`));
    await page.locator('.tool-timer').getByRole('button', { name: 'Start', exact: true }).tap();
    await page.clock.fastForward(22 * 60000);
    assert.equal(await page.locator('.tool-timer .tool-value').textContent(), '3:00');
    assert.equal(await page.locator('.tool-timer .tool-prompt').textContent(), 'Rest');
  } finally { await app.close(); }
});

test('the new tools fit a small phone, with buttons of at least 44px', async () => {
  for (const n of [2, 3, 4]) {
    await withApp(n, start(), async (page) => {
      await page.setViewportSize({ width: 320, height: 640 });
      const small = await page.locator('.tool button').evaluateAll((all) => all.map((b) => b.getBoundingClientRect()).filter((r) => r.height < 43.5 || r.width < 43.5).length);
      assert.equal(small, 0, `idea ${n + 1}`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false);
    });
  }
});

test('a running timer goes on after midnight, after leaving the page, and after a reload', async () => {
  const app = await openApp({ clock: new Date(`${DAY}T23:40:00`), books: BOOKS, hash: `#/read/${ONE.id}/${ids[4]}`, state: start() });
  try {
    const { page } = app;
    const tool = page.locator('.tool-timer');
    const left = () => tool.locator('.tool-value').textContent();
    await page.clock.pauseAt(new Date(`${DAY}T23:45:00`));
    await tool.getByRole('button', { name: 'Start', exact: true }).tap();
    await page.clock.runFor(16 * 60000);
    assert.equal(await left(), '4:00', 'after midnight');
    assert.equal(await tool.getByRole('button', { name: 'Pause' }).count(), 1);
    await page.getByRole('button', { name: 'Next idea' }).tap();
    await page.clock.runFor(60000);
    await page.evaluate((h) => { location.hash = h; }, `#/read/${ONE.id}/${ids[4]}`);
    await page.clock.runFor(1000);
    assert.equal(await left(), '2:59', 'after another page');
    await page.reload();
    await tool.waitFor();
    await page.clock.runFor(1000);
    const [min] = (await left()).split(':').map(Number);
    assert.ok(min === 2 && await tool.getByRole('button', { name: 'Pause' }).count() === 1, `after a reload: ${await left()}`);
    await tool.getByRole('button', { name: 'Pause' }).tap();
    const paused = await left();
    await page.reload();
    await tool.waitFor();
    assert.equal(await left(), paused, 'paused, after a reload');
    assert.equal(await tool.getByRole('button', { name: 'Go on' }).count(), 1);
    await page.evaluate((h) => { location.hash = h; }, `#/book/${ONE.id}`);
    await page.locator('.worth').waitFor();
    assert.doesNotMatch(await page.textContent('#app'), /What you wrote/);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});
