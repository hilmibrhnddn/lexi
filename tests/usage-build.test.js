import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BATCHES, batchWords, validateUsage, mergeUsage } from '../tools/usage.mjs';

const word = (id, extra = {}) => ({
  id, w: id, pos: 'verb', ipa: '', syn: [], origin: '', level: 2, topics: [],
  senses: [{ def: 'to flow', ex: ['The water billowed out.'] }], ...extra,
});
const S1 = 'The thick smoke began to billow from the old kitchen window.';
const S2 = 'Her long skirt billowed behind her as she ran down the hill.';
const byId = () => new Map([['billow', word('billow')]]);
const check = (entry, id = 'billow') => validateUsage({ [id]: entry }, byId());
const ok = { use: [S1, S2], checked: true };

test('a valid entry has no problems', () => assert.deepEqual(check(ok), []));

const bad = {
  'too short': { use: ['Smoke will billow now.', S2], checked: true },
  'too long': { use: [`The smoke billow ${'very '.repeat(24)}end.`, S2], checked: true },
  'lowercase start': { use: [S1.toLowerCase(), S2], checked: true },
  'no final punctuation': { use: [S1.slice(0, -1), S2], checked: true },
  'word missing': { use: ['The thick smoke began to rise from the old kitchen window.', S2], checked: true },
  'word twice': { use: ['The smoke began to billow and billow from the old kitchen window.', S2], checked: true },
  'word inside another word': { use: ['The smoke began to billow over the rooftops of Billowtown that night.', S2], checked: true },
  'same twice': { use: [S1, S1.toUpperCase()], checked: true },
  'dictionary copy': { use: ['the water billowed out', S2], checked: true },
  'three sentences': { use: [S1, S2, S1 + ' '], checked: true },
  'checked missing': { use: [S1, S2] },
};
for (const [name, entry] of Object.entries(bad)) {
  test(`rejects: ${name}`, () => {
    const p = check(entry);
    assert.ok(p.length > 0, name);
    assert.ok(p.every((m) => m.startsWith('billow')), p.join('\n'));
  });
}
test('rejects an unknown id', () => {
  const p = check(ok, 'nope');
  assert.ok(p.length && p[0].startsWith('nope'));
});
test('accepts closing quotes and digits', () => {
  assert.deepEqual(check({ use: ['"The smoke will billow soon," she said to us.', '2 clouds of smoke billowed over the town this morning.'], checked: true }), []);
});

test('batchWords splits a level at 350', () => {
  const words = [];
  for (let l = 1; l <= 3; l++) for (let i = 0; i < 700; i++) words.push(word(`w${l}${String(i).padStart(3, '0')}`, { level: l }));
  const a = batchWords(words, 'advanced-1');
  const b = batchWords(words, 'advanced-2');
  assert.equal(a.length, 350);
  assert.equal(b.length, 350);
  assert.ok(a.concat(b).every((w) => w.level === 2));
  assert.equal(new Set([...a, ...b].map((w) => w.id)).size, 700);
  assert.equal(batchWords(words, 'intermediate-1')[0].level, 1);
  assert.equal(batchWords(words, 'expert-2')[0].level, 3);
  assert.equal(BATCHES.length, 6);
});

const data = () => ({ version: '2026-12-21.2', credits: ['c'], words: [word('billow'), word('cope'), word('dwell')] });
test('mergeUsage adds use for checked entries only and keeps everything else', () => {
  const d = data();
  const out = mergeUsage(d, { billow: ok, cope: { ...ok, checked: false } });
  assert.deepEqual(out.words.map((w) => w.id), ['billow', 'cope', 'dwell']);
  assert.deepEqual(out.words[0].use, [S1, S2]);
  assert.equal('use' in out.words[1], false);
  const { use, ...rest } = out.words[0];
  assert.deepEqual(rest, d.words[0]);
  assert.deepEqual(out.credits, d.credits);
  assert.match(out.version, /^2026-12-21\.2\+u[0-9a-f]{6}$/);
  assert.equal(d.words[0].use, undefined, 'input not mutated');
});
test('mergeUsage replaces stale use and is idempotent', () => {
  const once = mergeUsage(data(), { billow: ok });
  const twice = mergeUsage(once, { billow: ok });
  assert.deepEqual(twice, once);
  const gone = mergeUsage(once, { billow: { ...ok, checked: false } });
  assert.equal('use' in gone.words[0], false);
  assert.equal(gone.version, '2026-12-21.2');
});
