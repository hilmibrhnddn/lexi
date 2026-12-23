import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compound, savings, sliderResult } from '../js/tools/slider.js';
import { fillSentence } from '../js/tools/fillin.js';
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
