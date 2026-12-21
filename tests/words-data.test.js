import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TOPICS } from '../js/constants.js';

const data = JSON.parse(readFileSync(new URL('../data/words.json', import.meta.url), 'utf8'));
const words = data.words;
const TOPIC_IDS = new Set(TOPICS.map((t) => t.id));
const POS = new Set(['adjective', 'verb', 'noun', 'adverb']);

test('word list has 1,800 to 2,200 words and at least 600 per level', () => {
  assert.ok(words.length >= 1800 && words.length <= 2200, `count ${words.length}`);
  for (const level of [1, 2, 3]) {
    const n = words.filter((w) => w.level === level).length;
    assert.ok(n >= 600, `level ${level}: ${n}`);
  }
});

test('ids are unique, sorted and equal to the headword', () => {
  const ids = words.map((w) => w.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(ids, ids.slice().sort());
  assert.ok(words.every((w) => w.id === w.w));
});

test('every word has the required fields', () => {
  for (const w of words) {
    assert.ok(POS.has(w.pos), `${w.id} pos ${w.pos}`);
    assert.ok(w.ipa && (w.ipa.us || w.ipa.gb), `${w.id} ipa`);
    assert.ok(w.senses.length >= 1 && w.senses[0].def.length > 0, `${w.id} def`);
    assert.ok([1, 2, 3].includes(w.level), `${w.id} level`);
    assert.ok(Array.isArray(w.topics) && w.topics.length <= 1 && w.topics.every((t) => TOPIC_IDS.has(t)), `${w.id} topics`);
    assert.ok(Array.isArray(w.syn) && w.syn.length <= 6, `${w.id} syn`);
    assert.ok(w.origin === null || typeof w.origin === 'string', `${w.id} origin`);
  }
});

test('at least 60% have an origin and 90% an example', () => {
  const withOrigin = words.filter((w) => w.origin).length / words.length;
  const withExample = words.filter((w) => w.senses[0].ex.length >= 1).length / words.length;
  assert.ok(withOrigin >= 0.6, `origin ${withOrigin}`);
  assert.ok(withExample >= 0.9, `example ${withExample}`);
});

test('every example contains its word', () => {
  for (const w of words) {
    const stem = w.w.replace(/[ey]$/, '');
    for (const s of w.senses) {
      for (const ex of s.ex) assert.ok(ex.toLowerCase().includes(stem), `${w.id}: ${ex}`);
    }
  }
});

test('credits name the data sources', () => {
  const text = data.credits.join(' ');
  assert.match(text, /Open English WordNet/);
  assert.match(text, /Etymological Wordnet/);
});
