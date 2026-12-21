import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { batchWords, validateUsage } from '../tools/usage.mjs';
import { gapSentence } from '../js/quiz.js';

const SHIPPED = ['intermediate-1', 'intermediate-2', 'advanced-1', 'advanced-2', 'expert-1', 'expert-2'];

const { words } = JSON.parse(readFileSync(new URL('../data/words.json', import.meta.url), 'utf8'));
const byId = new Map(words.map((w) => [w.id, w]));
const shipped = SHIPPED.flatMap((batch) => batchWords(words, batch).map((w) => ({ batch, word: w })));

test('every word of every shipped batch has exactly 2 use sentences', () => {
  const missing = shipped.filter(({ word }) => !Array.isArray(word.use) || word.use.length !== 2).map(({ word }) => word.id);
  assert.deepEqual(missing, []);
});

test('the shipped sentences pass the usage rules', () => {
  const entries = {};
  for (const { word } of shipped) entries[word.id] = { use: word.use, checked: true };
  assert.deepEqual(validateUsage(entries, byId), []);
});

test('gapSentence gives a blank for every word with use', () => {
  const noBlank = words.filter((w) => w.use).filter((w) => !(gapSentence(w) || '').includes('_____')).map((w) => w.id);
  assert.deepEqual(noBlank, []);
});

test('every word in data/words.json has 2 use sentences (after a build_words.py rebuild, run `npm run usage`)', () => {
  const missing = words.filter((w) => !Array.isArray(w.use) || w.use.length !== 2).map((w) => w.id);
  assert.equal(
    missing.length,
    0,
    `${missing.length} word(s) have no "use" sentences, e.g. ${missing.slice(0, 10).join(', ')}. ` +
      'If you rebuilt data/words.json with build_words.py, run `npm run usage` to merge the checked sentences back in.',
  );
});
