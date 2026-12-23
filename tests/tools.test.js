import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compound, savings, sliderResult } from '../js/tools/slider.js';
import { fillSentence } from '../js/tools/fillin.js';
import { clockText, resume, timerAt } from '../js/tools/timer.js';
import { authored } from './fixtures/books.mjs';

const [SLIDER, FILLIN] = authored()[0].ideas.map((i) => i.tool);

test('1% a day for a year is about 37.8 times', () => {
  assert.equal(compound(0.01, 365).toFixed(1), '37.8');
  assert.equal(compound(0.01, 0), 1);
});

test('savings add up a monthly amount with interest', () => {
  assert.ok(Math.abs(savings(100, 0.07, 40) - 262481) < 1);
  assert.equal(savings(100, 0, 10), 12000);
  assert.equal(savings(100, 0.07, 0), 0);
});

test('the slider sentence rounds the way a person would say it', () => {
  assert.equal(sliderResult(SLIDER, 365), 'You end up about 37.8 times better.');
  assert.equal(sliderResult(SLIDER, 0), 'You end up about 1.0 times better.');
  const money = { ...SLIDER, formula: 'savings', amount: 100, rate: 0.07, result: 'You would have about {x}.' };
  assert.equal(sliderResult(money, 40), 'You would have about 262,000.');
  assert.equal(sliderResult(money, 1), 'You would have about 1,240.');
});

test('the fill-in sentence shows what is typed and a blank for the rest', () => {
  assert.equal(fillSentence(FILLIN, { a: ' pour my coffee ', b: 'read one page' }), 'After I pour my coffee, I will read one page.');
  assert.equal(fillSentence(FILLIN, { a: 'pour my coffee', b: '  ' }), 'After I pour my coffee, I will ____.');
  assert.equal(fillSentence(FILLIN, {}), 'After I ____, I will ____.');
  assert.equal(fillSentence(FILLIN, { a: '{b}', b: '$&' }), 'After I {b}, I will $&.');
});

test('timerAt says which step it is and how much of it is left', () => {
  const steps = [{ minutes: 20 }, { minutes: 5 }];
  const min = 60000;
  assert.deepEqual(timerAt(steps, 0), { step: 0, left: 20 * min, done: false });
  assert.deepEqual(timerAt(steps, 19.5 * min), { step: 0, left: 0.5 * min, done: false });
  assert.deepEqual(timerAt(steps, 20 * min), { step: 1, left: 5 * min, done: false });
  assert.deepEqual(timerAt(steps, 25 * min), { step: 1, left: 0, done: true });
  assert.deepEqual(timerAt(steps, 999 * min), { step: 1, left: 0, done: true });
});

test('clockText counts down in whole seconds and never shows 0:00 early', () => {
  assert.equal(clockText(20 * 60000), '20:00');
  assert.equal(clockText(61001), '1:02');
  assert.equal(clockText(1), '0:01');
  assert.equal(clockText(0), '0:00');
});

test('resume brings a timer back as it was left, until it is too old to go back to', () => {
  const min = 60000;
  const steps = [{ label: 'A', minutes: 20 }, { label: 'B', minutes: 5 }];
  const now = Date.parse('2026-12-23T09:00:00Z');
  const fresh = { before: 0, at: now, on: false };
  const running = { before: 3 * min, at: now - 10 * min, on: true };
  assert.deepEqual(resume(steps, JSON.stringify(running), now), running);
  const paused = { before: 3 * min, at: now - 80 * min, on: false };
  assert.deepEqual(resume(steps, JSON.stringify(paused), now), paused);
  assert.deepEqual(resume(steps, JSON.stringify({ ...running, at: now - 84 * min }), now).on, true, 'just finished');
  assert.deepEqual(resume(steps, JSON.stringify({ ...running, at: now - 86 * min }), now), fresh, 'an hour after it could have ended');
  for (const bad of [undefined, '', 'x', 'null', '{}', '{"before":"5","at":1,"on":true}', JSON.stringify({ ...running, at: now + min }), JSON.stringify({ ...running, before: -1 })]) {
    assert.deepEqual(resume(steps, bad, now), fresh, String(bad));
  }
});
