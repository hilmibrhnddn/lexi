import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, FIXTURE } from './helpers.js';
import { dailyFact } from '../../js/daily.js';

const DAY = '2026-12-21';
const daily = dailyFact(FIXTURE.facts, DAY);
const open = (extra = {}) => openApp({ state: { onboarded: true }, date: DAY, hash: '#/facts', facts: FIXTURE, ...extra });

test('the Facts tab shows the daily card and the other 13 facts', async () => {
  const app = await open();
  try {
    await app.page.waitForSelector('.fact-list');
    assert.equal(await app.page.textContent('.fact-card.daily h2'), daily.title);
    assert.match(await app.page.textContent('.fact-card.daily'), /Fact of the day/);
    assert.equal(await app.page.locator('.fact-item').count(), 13);
    assert.equal(await app.page.locator(`.fact-item[data-id="${daily.id}"]`).count(), 0);
    const tabs = app.page.locator('nav.tabbar a');
    assert.equal(await tabs.count(), 5);
    for (let i = 0; i < 5; i++) assert.ok((await tabs.nth(i).boundingBox()).height >= 44);
    assert.equal(await app.page.getAttribute('nav.tabbar a[data-tab="facts"]', 'aria-current'), 'page');
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('a subject chip filters the list', async () => {
  const app = await open();
  try {
    await app.page.click('.chip[data-subject="psychology"]');
    await app.page.waitForSelector('.chip[data-subject="psychology"][aria-pressed="true"]');
    const ids = await app.page.$$eval('.fact-item', (els) => els.map((e) => e.dataset.id));
    const expected = FIXTURE.facts.filter((f) => f.subject === 'psychology' && f.id !== daily.id).map((f) => f.id);
    assert.deepEqual(ids.sort(), expected.sort());
    assert.equal(await app.page.locator('.fact-card.daily').count(), daily.subject === 'psychology' ? 1 : 0);
    assert.match(await app.page.evaluate(() => location.hash), /s=psychology/);
  } finally { await app.close(); }
});

test('opening a fact shows every part and marks it read; it keeps its row until the list is fresh', async () => {
  const app = await open();
  try {
    await app.page.waitForSelector('.fact-item');
    const id = await app.page.getAttribute('.fact-item', 'data-id');
    const fact = FIXTURE.facts.find((f) => f.id === id);
    await app.page.click(`.fact-item[data-id="${id}"]`);
    await app.page.waitForSelector('.fact-page');
    assert.equal(await app.page.textContent('.fact-page h1'), fact.title);
    const text = await app.page.textContent('.fact-page');
    for (const part of ['What it is', 'Key points', 'Example', 'Did you know?', fact.hook, fact.what, fact.example, fact.didYouKnow, ...fact.points]) {
      assert.ok(text.includes(part), part);
    }
    assert.equal(await app.page.locator('.fact-page ul li').count(), fact.points.length);
    const link = app.page.locator('a.source-link');
    assert.equal(await link.getAttribute('href'), fact.source.url);
    assert.equal(await link.getAttribute('target'), '_blank');
    assert.equal(await link.getAttribute('rel'), 'noopener');
    assert.ok(text.includes(fact.source.book));
    assert.equal((await app.stored()).facts.read[id], DAY);
    await app.page.goBack();
    await app.page.waitForSelector('.fact-list');
    const readRows = () => app.page.$$eval('.fact-item', (els) => els.map((e) => [e.dataset.id, !!e.querySelector('.read-tick')]));
    const rows = await readRows();
    assert.equal(rows.length, 13);
    assert.deepEqual(rows[0], [id, true]);
    assert.equal(rows.filter((r) => r[1]).length, 1);
    await app.page.click('.chip[data-subject="saved"]');
    await app.page.waitForSelector('.chip[data-subject="saved"][aria-pressed="true"]');
    await app.page.click('.chip[data-subject="all"]');
    await app.page.waitForSelector('.chip[data-subject="all"][aria-pressed="true"]');
    const fresh = await readRows();
    assert.equal(fresh.length, 13);
    assert.deepEqual(fresh[12], [id, true]);
    assert.equal(fresh.filter((r) => r[1]).length, 1);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('saving a fact lists it under Saved', async () => {
  const app = await open({ hash: `#/fact/${FIXTURE.facts[1].id}` });
  try {
    await app.page.waitForSelector('.fact-page');
    await app.page.click('.fact-page .save-btn');
    assert.equal(await app.page.getAttribute('.fact-page .save-btn', 'aria-pressed'), 'true');
    assert.equal((await app.stored()).facts.saved[FIXTURE.facts[1].id], DAY);
    await app.page.evaluate(() => { location.hash = '#/facts'; });
    await app.page.click('.chip[data-subject="saved"]');
    await app.page.waitForSelector('.chip[data-subject="saved"][aria-pressed="true"]');
    const ids = await app.page.$$eval('.fact-item', (els) => els.map((e) => e.dataset.id));
    assert.deepEqual(ids, [FIXTURE.facts[1].id]);
    assert.equal(await app.page.locator('.fact-card.daily').count(), 0);
  } finally { await app.close(); }
});

test('Saved with nothing saved says so', async () => {
  const app = await open({ hash: '#/facts?s=saved' });
  try {
    await app.page.waitForSelector('.empty');
    assert.match(await app.page.textContent('.empty'), /No saved facts yet\. Tap the bookmark on a fact to save it\./);
  } finally { await app.close(); }
});

test('an unknown fact says so', async () => {
  const app = await open({ hash: '#/fact/nope' });
  try {
    await app.page.waitForSelector('#app[data-route="/fact/nope"]');
    assert.match(await app.page.textContent('#app'), /Fact not found/);
    assert.equal(await app.page.locator('#app a[href="#/facts"]').count() > 0, true);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('a long list loads 20 at a time as it scrolls', async () => {
  const template = FIXTURE.facts[0];
  const facts = Array.from({ length: 45 }, (_, i) => ({ ...template, id: `history-gen-${String(i).padStart(2, '0')}`, title: `Generated ${i}` }));
  const app = await open({ facts: { ...FIXTURE, facts } });
  try {
    await app.page.waitForSelector('.fact-item');
    assert.equal(await app.page.locator('.fact-item').count(), 20);
    assert.equal(await app.page.locator('.fact-more').count(), 1);
    const toBottom = () => app.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await toBottom();
    await app.page.waitForFunction(() => document.querySelectorAll('.fact-item').length === 40);
    await toBottom();
    await app.page.waitForFunction(() => document.querySelectorAll('.fact-item').length === 44);
    assert.equal(await app.page.locator('.fact-more').count(), 0);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('a list scrolled back to the bottom as soon as it grows still loads to the end', async () => {
  const template = FIXTURE.facts[0];
  const facts = Array.from({ length: 45 }, (_, i) => ({ ...template, id: `history-gen-${String(i).padStart(2, '0')}`, title: `Generated ${i}` }));
  const app = await open({ facts: { ...FIXTURE, facts } });
  try {
    await app.page.waitForSelector('.fact-item');
    // Scrolls in the same task as each append, so no frame ever shows the sentinel out of view.
    await app.page.evaluate(() => {
      const toBottom = () => window.scrollTo(0, document.body.scrollHeight);
      new MutationObserver(toBottom).observe(document.querySelector('.fact-list'), { childList: true });
      toBottom();
    });
    await app.page.waitForFunction(() => document.querySelectorAll('.fact-item').length === 44);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('Back from a fact deep in the list keeps the rows loaded and the scroll position', async () => {
  const template = FIXTURE.facts[0];
  const facts = Array.from({ length: 45 }, (_, i) => ({ ...template, id: `history-gen-${String(i).padStart(2, '0')}`, title: `Generated ${i}` }));
  const app = await open({ facts: { ...FIXTURE, facts } });
  try {
    const { page } = app;
    await page.waitForSelector('.fact-item');
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForFunction(() => document.querySelectorAll('.fact-item').length >= 40);
    const row = page.locator('.fact-item').nth(30);
    await row.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    const id = await row.getAttribute('data-id');
    const count = await page.locator('.fact-item').count();
    const before = await page.evaluate(() => window.scrollY);
    await row.click();
    await page.waitForSelector('.fact-page');
    assert.equal(await page.evaluate(() => window.scrollY), 0);
    await page.goBack();
    await page.waitForSelector('.fact-list');
    assert.ok(await page.locator('.fact-item').count() >= count, `rows ${await page.locator('.fact-item').count()} < ${count}`);
    const after = await page.evaluate(() => window.scrollY);
    assert.ok(Math.abs(after - before) <= 50, `scrollY ${after}, was ${before}`);
    assert.equal(await page.locator(`.fact-item[data-id="${id}"] .read-tick`).count(), 1);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('leaving the list with Back still remembers its scroll position', async () => {
  const template = FIXTURE.facts[0];
  const facts = Array.from({ length: 45 }, (_, i) => ({ ...template, id: `history-gen-${String(i).padStart(2, '0')}`, title: `Generated ${i}` }));
  const app = await open({ facts: { ...FIXTURE, facts }, hash: '#/today' });
  try {
    const { page } = app;
    await page.click('nav.tabbar a[data-tab="facts"]');
    await page.waitForSelector('.fact-item');
    await page.evaluate(() => window.scrollTo(0, 900));
    await page.goBack();
    await page.waitForSelector('#app[data-route="/today"]');
    await page.click('nav.tabbar a[data-tab="facts"]');
    await page.waitForSelector('#app[data-route="/facts"]');
    const after = await page.evaluate(() => window.scrollY);
    assert.ok(Math.abs(after - 900) <= 50, `scrollY ${after}, was 900`);
    assert.deepEqual(app.errors, []);
  } finally { await app.close(); }
});

test('when facts cannot load, words still work and Facts says so', async () => {
  const app = await open({ facts: 404, hash: '#/today' });
  try {
    assert.ok((await app.page.textContent('.word-card .headword')).length > 0);
    await app.page.click('nav.tabbar a[data-tab="facts"]');
    await app.page.waitForSelector('#app[data-route="/facts"]');
    assert.match(await app.page.textContent('#app'), /Facts couldn't load\. Open Lexi with internet once, then try again\./);
    assert.deepEqual(app.errors.filter((e) => !/404/.test(e)), []);
  } finally { await app.close(); }
});

test('only subjects that have facts get a chip', async () => {
  const facts = FIXTURE.facts.filter((f) => f.subject === 'history' || f.subject === 'science');
  const app = await open({ facts: { ...FIXTURE, facts } });
  try {
    await app.page.waitForSelector('.fact-chips .chip');
    const chips = await app.page.$$eval('.fact-chips .chip', (els) => els.map((e) => e.dataset.subject));
    assert.deepEqual(chips, ['all', 'history', 'science', 'saved']);
  } finally { await app.close(); }
});
