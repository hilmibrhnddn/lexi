import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildTrivia } from '../js/trivia.js';
import { mulberry32 } from '../js/daily.js';

const { facts } = JSON.parse(readFileSync(new URL('./fixtures/facts.json', import.meta.url), 'utf8'));
const byId = new Map(facts.map((f) => [f.id, f]));

test('buildTrivia: 10 questions on 10 distinct facts, each answer matches its fact', () => {
  const qs = buildTrivia(facts, mulberry32(5));
  assert.equal(qs.length, 10);
  assert.equal(new Set(qs.map((q) => q.factId)).size, 10);
  for (const q of qs) {
    const fact = byId.get(q.factId);
    const src = fact.questions.find((x) => x.q === q.prompt);
    assert.ok(src, 'prompt comes from the fact');
    assert.equal(q.type, 'trivia');
    assert.deepEqual(q.options.map((o) => o.id).sort(), ['0', '1', '2', '3']);
    assert.equal(q.options.find((o) => o.id === q.answerId).label, src.options[src.answer]);
    assert.deepEqual(q.options.map((o) => o.label).sort(), [...src.options].sort());
  }
});

test('buildTrivia: the same seed gives the same quiz', () => {
  assert.deepEqual(buildTrivia(facts, mulberry32(9)), buildTrivia(facts, mulberry32(9)));
});

test('buildTrivia: few facts give few questions, none give none', () => {
  assert.equal(buildTrivia(facts.slice(0, 3), mulberry32(1)).length, 3);
  assert.deepEqual(buildTrivia([], mulberry32(1)), []);
});
