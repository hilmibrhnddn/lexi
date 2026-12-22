import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateFact } from '../tools/build_facts.mjs';
import { dailyFact } from '../js/daily.js';

const SHIPPED = ['psychology', 'economics', 'philosophy', 'history', 'science'];

const { credits, facts } = JSON.parse(readFileSync(new URL('../data/facts.json', import.meta.url), 'utf8'));

test('every shipped subject has at least 40 facts', () => {
  const short = SHIPPED.map((s) => [s, facts.filter((f) => f.subject === s).length]).filter(([, n]) => n < 40);
  assert.deepEqual(short, []);
});

test('every shipped fact passes the fact rules', () => {
  const problems = facts.flatMap((f) =>
    validateFact({ ...f, source: { ...f.source, ref: 'x' }, checked: true }).map((p) => `${f.id}: ${p}`));
  assert.deepEqual(problems, []);
});

test('fact ids are unique', () => {
  const ids = facts.map((f) => f.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('dailyFact gives a fact on each of 400 days from 2026-12-21', () => {
  const start = Date.UTC(2026, 11, 21);
  for (let i = 0; i < 400; i++) {
    const d = new Date(start + i * 86400000).toISOString().slice(0, 10);
    assert.ok(dailyFact(facts, d), `no fact on ${d}`);
  }
});

test('credits has exactly one line per source book', () => {
  const books = [...new Set(facts.map((f) => f.source.book))].sort();
  assert.equal(credits.length, books.length);
  for (const b of books) assert.equal(credits.filter((c) => c.startsWith(`${b}, `)).length, 1, b);
});
