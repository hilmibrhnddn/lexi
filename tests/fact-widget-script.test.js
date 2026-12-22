import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { buildWidgetScript } from '../js/widgetScript.js';
import { factWidgetConfig } from '../js/views/factWidget.js';
import { dailyFact, addDays } from '../js/daily.js';
import { defaultState } from '../js/store.js';
import { runScript } from './helpers/scriptable-mock.js';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');
const TEMPLATE = read('../widget/lexi-facts-widget.js');
const DAILY = read('../js/daily.js');
const FIXTURE = JSON.parse(read('./fixtures/facts.json'));
const FACTS = FIXTURE.facts;
const CACHE = 'lexi-facts.json';
const BASE = 'https://me.github.io/lexi/index.html#/settings/fact-widget';
const NOON = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, 10, 0); };
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const script = (patch = {}) => buildWidgetScript(TEMPLATE, DAILY, factWidgetConfig({ ...defaultState(), ...patch }, BASE));
const run = (opts) => runScript(script(), { cacheName: CACHE, ...opts });

test('factWidgetConfig gives the data address, accent and subject labels', () => {
  const cfg = factWidgetConfig({ ...defaultState(), accent: 'teal' }, BASE);
  assert.equal(cfg.dataUrl, 'https://me.github.io/lexi/data/facts.json');
  assert.equal(cfg.accent, '#0f766e');
  assert.equal(cfg.subjects.history, 'History');
  assert.equal(Object.keys(cfg.subjects).length, 7);
});

test('fact widget and app agree for 30 days', async () => {
  let day = '2027-03-01';
  for (let i = 0; i < 30; i++) {
    const r = await run({ family: 'medium', now: NOON(day), cachedWords: FIXTURE, cacheAgeDays: 0 });
    const expected = dailyFact(FACTS, day).title;
    assert.ok(r.texts.includes(expected), `${day}: ${expected} in ${r.texts.join('|')}`);
    day = addDays(day, 1);
  }
});

test('fact widget and app agree for 30 days under TZ=America/New_York', { skip: process.env.TZ !== undefined }, () => {
  const r = spawnSync(process.execPath, ['--test', '--test-name-pattern=agree for 30 days', 'tests/fact-widget-script.test.js'], {
    env: { ...process.env, TZ: 'America/New_York' }, cwd: new URL('..', import.meta.url), encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test('offline with a cache uses it', async () => {
  const r = await run({ family: 'small', now: NOON('2026-12-21'), cachedWords: FIXTURE, cacheAgeDays: 30 });
  assert.ok(r.texts.includes(dailyFact(FACTS, '2026-12-21').title));
});

test('offline without a cache shows the open-once message', async () => {
  const r = await run({ family: 'medium', now: NOON('2026-12-21') });
  assert.ok(r.widget);
  assert.ok(r.texts.some((t) => t.includes('Open Lexi Facts in Scriptable once with internet')), r.texts.join('|'));
});

test('a fresh cache is not refetched; a 2-day-old one is', async () => {
  const fresh = await run({ family: 'small', now: NOON('2026-12-21'), cachedWords: FIXTURE, cacheAgeDays: 0 });
  assert.deepEqual(fresh.requests, []);
  const old = await run({ family: 'small', now: NOON('2026-12-21'), cachedWords: FIXTURE, cacheAgeDays: 2, fetchResult: FIXTURE });
  assert.deepEqual(old.requests, ['https://me.github.io/lexi/data/facts.json']);
});

const FAMILIES = ['small', 'medium', 'large', 'accessoryRectangular', 'accessoryInline', 'accessoryCircular'];
for (const family of FAMILIES) {
  test(`${family} widget limits every text to some lines and refreshes after midnight`, async () => {
    const r = await run({ family, now: NOON('2026-12-21'), cachedWords: FIXTURE });
    const texts = [];
    const walk = (n) => n.children.forEach((c) => (c.children ? walk(c) : c.text !== undefined && texts.push(c)));
    walk(r.widget);
    assert.ok(texts.length > 0);
    for (const t of texts) assert.ok(t.lineLimit >= 1, `${family}: ${t.text}`);
    const fact = dailyFact(FACTS, '2026-12-21');
    if (family === 'accessoryCircular') assert.ok(r.texts.includes(fact.subject[0].toUpperCase()) && r.texts.includes('Fact'));
    else if (family === 'accessoryInline') assert.ok(r.texts.includes(`Fact · ${fact.title}`));
    else assert.ok(r.texts.includes(fact.title));
    if (family === 'medium' || family === 'large' || family === 'accessoryRectangular') assert.ok(r.texts.includes(fact.hook));
    if (family === 'large') { assert.ok(r.texts.includes(fact.what)); assert.ok(r.texts.some((t) => t.includes(fact.source.book))); }
    if (!family.startsWith('accessory') && family !== 'small') assert.ok(texts.find((t) => t.text === fact.title).minimumScaleFactor === 0.6);
    assert.ok(r.refreshAfter.getDate() === 22 && r.refreshAfter.getHours() === 0 && r.refreshAfter.getMinutes() === 1);
    assert.equal(r.pending.length, 0);
  });
}

test('the app run presents the escaped fact page with its source link', async () => {
  const day = '2026-12-21';
  const withAmp = { ...FIXTURE, facts: FACTS.map((f) => (f.id === dailyFact(FACTS, day).id ? { ...f, title: 'Trolley & <Ethics>' } : f)) };
  const r = await run({ family: null, now: NOON(day), cachedWords: withAmp });
  const fact = dailyFact(withAmp.facts, day);
  assert.ok(r.presentedHTML.includes('Trolley &amp; &lt;Ethics&gt;'));
  assert.ok(!r.presentedHTML.includes('<Ethics>'));
  assert.ok(r.presentedHTML.includes(esc(fact.what)));
  assert.ok(r.presentedHTML.includes(esc(fact.source.url)));
  assert.equal(r.widget, null);
});

test('the app run with no facts shows an alert', async () => {
  const r = await run({ family: null, now: NOON('2026-12-21') });
  assert.equal(r.alerts.length, 1);
  assert.match(r.alerts[0].message, /internet/);
});
