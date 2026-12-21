import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateFact, buildFacts } from '../tools/build_facts.mjs';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/facts.json', import.meta.url), 'utf8'));
const authored = (f, i = 0) => ({ ...f, source: { ...f.source, ref: `web:${f.source.url}` }, checked: i % 2 === 0 });
const base = () => structuredClone(authored(fixture.facts[0]));
const words = (n, w = 'word') => Array(n).fill(w).join(' ');

test('a valid authored fact has no problems', () => assert.deepEqual(validateFact(base()), []));

test('every fixture fact is valid, ids and titles are unique, one title has & or <', () => {
  const all = fixture.facts.map(authored);
  for (const f of all) assert.deepEqual(validateFact(f), [], f.id);
  assert.equal(all.length, 14);
  assert.equal(new Set(all.map((f) => f.id)).size, 14);
  assert.equal(new Set(all.map((f) => f.title.toLowerCase())).size, 14);
  assert.ok(all.every((f) => f.title.length <= 40));
  assert.ok(all.some((f) => /[&<]/.test(f.title)));
  for (const s of ['history', 'philosophy', 'science', 'psychology', 'economics', 'arts', 'geography']) {
    assert.equal(all.filter((f) => f.subject === s).length, 2, s);
  }
});

const broken = {
  'id format': [(f) => { f.id = 'History_x'; }, 'id'],
  'id prefix': [(f) => { f.id = 'science-x'; }, 'id'],
  subject: [(f) => { f.subject = 'cooking'; }, 'subject'],
  'title short': [(f) => { f.title = 'ab'; }, 'title'],
  'title long': [(f) => { f.title = 'x'.repeat(61); }, 'title'],
  'hook short': [(f) => { f.hook = 'too short'; }, 'hook'],
  'hook long': [(f) => { f.hook = 'x'.repeat(121); }, 'hook'],
  'what short': [(f) => { f.what = words(29); }, 'what'],
  'what long': [(f) => { f.what = words(121); }, 'what'],
  'points few': [(f) => { f.points = f.points.slice(0, 2); }, 'points'],
  'points many': [(f) => { f.points = Array(6).fill(words(6)); }, 'points'],
  'point short': [(f) => { f.points[1] = words(4); }, 'points[1]'],
  'point long': [(f) => { f.points[2] = words(41); }, 'points[2]'],
  'example short': [(f) => { f.example = words(14); }, 'example'],
  'example long': [(f) => { f.example = words(81); }, 'example'],
  'dyk short': [(f) => { f.didYouKnow = words(9); }, 'didYouKnow'],
  'dyk long': [(f) => { f.didYouKnow = words(61); }, 'didYouKnow'],
  'body total': [(f) => { f.what = words(120); f.points = Array(5).fill(words(40)); f.example = words(80); }, 'body'],
  'source empty': [(f) => { f.source.publisher = ''; }, 'source.publisher'],
  'source ref': [(f) => { delete f.source.ref; }, 'source.ref'],
  'source chapter type': [(f) => { f.source.chapter = 3; }, 'source.chapter'],
  'url http': [(f) => { f.source.url = 'http://openstax.org/books/x'; }, 'source.url'],
  'url host': [(f) => { f.source.url = 'https://example.com/x'; }, 'source.url'],
  'url lookalike host': [(f) => { f.source.url = 'https://openstax.org.evil.com/x'; }, 'source.url'],
  'questions count': [(f) => { f.questions.pop(); }, 'questions'],
  'q short': [(f) => { f.questions[0].q = 'Why?'; }, 'questions[0].q'],
  'q long': [(f) => { f.questions[1].q = 'x'.repeat(161); }, 'questions[1].q'],
  'options count': [(f) => { f.questions[0].options.pop(); }, 'questions[0].options'],
  'options duplicate': [(f) => { f.questions[1].options[1] = f.questions[1].options[0]; }, 'questions[1].options'],
  'option empty': [(f) => { f.questions[0].options[2] = ' '; }, 'questions[0].options'],
  'option long': [(f) => { f.questions[0].options[2] = 'x'.repeat(81); }, 'questions[0].options'],
  'answer range': [(f) => { f.questions[1].answer = 4; }, 'questions[1].answer'],
  'answer integer': [(f) => { f.questions[1].answer = 1.5; }, 'questions[1].answer'],
  checked: [(f) => { f.checked = 'yes'; }, 'checked'],
};
for (const [name, [mutate, field]] of Object.entries(broken)) {
  test(`rejects: ${name}`, () => {
    const f = base();
    mutate(f);
    const problems = validateFact(f);
    assert.ok(problems.some((p) => p.includes(field)), `${field} not named in ${JSON.stringify(problems)}`);
  });
}

test('a fact exactly at the limits is valid', () => {
  const f = base();
  f.title = 'x'.repeat(60); f.hook = 'x'.repeat(120);
  f.what = words(30); f.points = [words(5), words(5), words(5)]; f.example = words(15); f.didYouKnow = words(10);
  f.questions.forEach((q) => { q.q = 'x'.repeat(160); q.options = ['a', 'b', 'c', 'x'.repeat(80)]; q.answer = 3; });
  assert.deepEqual(validateFact(f), []);
});

test('cross-fact rules are checked by buildFacts: duplicate id, title, and url + heading', () => {
  const [a, b] = fixture.facts.slice(0, 2).map(authored);
  assert.throws(() => buildFacts([a, { ...b, id: a.id }]), /id/);
  assert.throws(() => buildFacts([a, { ...b, title: a.title.toUpperCase() }]), /title/);
  assert.throws(() => buildFacts([a, { ...b, source: { ...b.source, url: a.source.url, heading: a.source.heading } }]), /url/);
  const same = { ...b, source: { ...b.source, url: a.source.url, heading: 'Another heading' } };
  assert.doesNotThrow(() => buildFacts([a, same]));
});

test('buildFacts keeps checked facts, strips ref and checked, sorts by id', () => {
  const all = fixture.facts.map((f, i) => authored(f, i)).reverse();
  const out = buildFacts(all);
  const want = fixture.facts.filter((_, i) => i % 2 === 0).map((f) => f.id).sort();
  assert.deepEqual(out.facts.map((f) => f.id), want);
  for (const f of out.facts) {
    assert.equal('checked' in f, false);
    assert.equal('ref' in f.source, false);
  }
  assert.deepEqual(out.facts[0], fixture.facts.find((f) => f.id === want[0]));
});

test('version is a stable 12 hex hash that changes with any text', () => {
  const all = fixture.facts.map((f) => authored(f));
  const a = buildFacts(all).version;
  assert.match(a, /^[0-9a-f]{12}$/);
  assert.equal(buildFacts([...all].reverse()).version, a);
  const edited = structuredClone(all);
  edited[3].questions[1].options[2] += '!';
  assert.notEqual(buildFacts(edited).version, a);
});

test('credits list one line per distinct book', () => {
  const out = buildFacts(fixture.facts.map((f) => authored(f)));
  assert.deepEqual(out.credits, [...new Set(fixture.facts.map((f) => `${f.source.book}, ${f.source.publisher}, ${f.source.licence}`))].sort());
  assert.ok(out.credits.includes('Biology 2e, OpenStax, CC BY 4.0'));
});

test('buildFacts of nothing gives an empty list', () => {
  const out = buildFacts([]);
  assert.deepEqual(out.facts, []);
  assert.deepEqual(out.credits, []);
});
