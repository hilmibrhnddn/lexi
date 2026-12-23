import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateBook, buildBooks, speechScript } from '../tools/build_books.mjs';
import { authored, built, LEXI_IDS } from './fixtures/books.mjs';
import { SHELVES } from '../js/constants.js';

const check = (b) => validateBook(b, { lexiIds: LEXI_IDS });
const words = (n) => Array(n).fill('word').join(' ');

test('SHELVES lists the four shelves in order', () => {
  assert.deepEqual(SHELVES, [
    { id: 'habits', label: 'Habits and time' }, { id: 'money', label: 'Money' },
    { id: 'people', label: 'People' }, { id: 'mind', label: 'Mind and meaning' }]);
});

test('both fixture books are valid', () => {
  for (const b of authored()) assert.deepEqual(check(b), [], b.id);
});

const broken = {
  'id format': [(b) => { b.id = 'Bad_Id'; }, 'id'],
  'idea id format': [(b) => { b.ideas[1].id = 'Two Words'; }, 'ideas[1].id'],
  'idea id repeated': [(b) => { b.ideas[1].id = b.ideas[0].id; }, 'ideas[1].id'],
  shelf: [(b) => { b.shelf = 'cooking'; }, 'shelf'],
  'title short': [(b) => { b.title = 'x'; }, 'title'],
  'title long': [(b) => { b.title = 'x'.repeat(61); }, 'title'],
  'author short': [(b) => { b.author = 'Al'; }, 'author'],
  'author long': [(b) => { b.author = 'x'.repeat(61); }, 'author'],
  'year early': [(b) => { b.year = 1899; }, 'year'],
  'year late': [(b) => { b.year = 2027; }, 'year'],
  'year fraction': [(b) => { b.year = 2000.5; }, 'year'],
  'promise short': [(b) => { b.promise = 'Too short.'; }, 'promise'],
  'promise long': [(b) => { b.promise = 'x'.repeat(141); }, 'promise'],
  'link http': [(b) => { b.link.url = 'http://example.com'; }, 'link.url'],
  'link label': [(b) => { b.link.label = ''; }, 'link.label'],
  'worth short': [(b) => { b.worth = `${words(23)} end.`; }, 'worth'],
  'worth long': [(b) => { b.worth = words(91); }, 'worth'],
  'few ideas': [(b) => { b.ideas = b.ideas.slice(0, 5); }, 'ideas'],
  'many ideas': [(b) => { b.ideas = Array.from({ length: 11 }, (_, i) => ({ ...b.ideas[2], id: `idea-${i}` })); }, 'ideas'],
  'idea title short': [(b) => { b.ideas[0].title = 'ab'; }, 'ideas[0].title'],
  'idea title long': [(b) => { b.ideas[0].title = 'x'.repeat(49); }, 'ideas[0].title'],
  'idea text short': [(b) => { b.ideas[2].text = b.ideas[2].text.slice(0, 2); }, 'ideas[2].text'],
  'idea text long': [(b) => { b.ideas[2].text.push(...b.ideas[2].text); }, 'ideas[2].text'],
  'idea empty paragraph': [(b) => { b.ideas[2].text.push([]); }, 'ideas[2].text'],
  'sentence end': [(b) => { b.ideas[3].text[1][1] = 'This one just stops'; }, 'ideas[3].text[1][1]'],
  'sentence spaces': [(b) => { b.ideas[3].text[1][1] = ' This one starts with a space.'; }, 'ideas[3].text[1][1]'],
  'too many words': [(b) => { b.ideas[0].words = ['patient', 'person', 'small', 'things', 'fuss'].map((t) => ({ t, d: 'a short meaning' })); }, 'ideas[0].words'],
  'word not in text': [(b) => { b.ideas[0].words[1].t = 'routines'; }, 'ideas[0].words[1]'],
  'word unknown to Lexi': [(b) => { b.ideas[0].words[0].lexi = 'nope'; }, 'ideas[0].words[0]'],
  'word with both': [(b) => { b.ideas[0].words[0].d = 'not normal'; }, 'ideas[0].words[0]'],
  'word with neither': [(b) => { delete b.ideas[0].words[1].d; }, 'ideas[0].words[1]'],
  'word meaning long': [(b) => { b.ideas[0].words[1].d = words(15); }, 'ideas[0].words[1]'],
  'question short': [(b) => { b.ideas[0].ask.q = 'Why?'; }, 'ideas[0].ask.q'],
  'question long': [(b) => { b.ideas[0].quiz.q = 'x'.repeat(161); }, 'ideas[0].quiz.q'],
  'options count': [(b) => { b.ideas[0].ask.options.pop(); }, 'ideas[0].ask.options'],
  'options repeated': [(b) => { b.ideas[0].quiz.options[1] = b.ideas[0].quiz.options[0]; }, 'ideas[0].quiz.options'],
  'option long': [(b) => { b.ideas[0].ask.options[0] = 'x'.repeat(91); }, 'ideas[0].ask.options'],
  'answer range': [(b) => { b.ideas[0].ask.answer = 4; }, 'ideas[0].ask.answer'],
  'why short': [(b) => { b.ideas[0].ask.why = 'Because it is.'; }, 'ideas[0].ask.why'],
  'why long': [(b) => { b.ideas[0].quiz.why = words(36); }, 'ideas[0].quiz.why'],
  'same question twice': [(b) => { b.ideas[0].quiz.q = b.ideas[0].ask.q; }, 'ideas[0].quiz.q'],
  'plan count': [(b) => { b.plan.pop(); }, 'plan'],
  'plan step short': [(b) => { b.plan[1] = 'Do it.'; }, 'plan[1]'],
  'plan step long': [(b) => { b.plan[1] = words(26); }, 'plan[1]'],
  'no tool': [(b) => { b.ideas.forEach((i) => { delete i.tool; }); }, 'tool'],
  'tool kind': [(b) => { b.ideas[0].tool.kind = 'wheel'; }, 'ideas[0].tool'],
  'tool id repeated': [(b) => { b.ideas[1].tool.id = b.ideas[0].tool.id; }, 'ideas[1].tool'],
  'slider range': [(b) => { b.ideas[0].tool.start = 999; }, 'ideas[0].tool'],
  'slider formula': [(b) => { b.ideas[0].tool.formula = 'magic'; }, 'ideas[0].tool'],
  'slider savings amount': [(b) => { b.ideas[0].tool.formula = 'savings'; }, 'ideas[0].tool'],
  'slider result': [(b) => { b.ideas[0].tool.result = 'You end up better.'; }, 'ideas[0].tool'],
  'sorter groups': [(b) => { b.ideas[2].tool.groups.pop(); }, 'ideas[2].tool'],
  'sorter cards': [(b) => { b.ideas[2].tool.cards.pop(); }, 'ideas[2].tool'],
  'sorter card without a reason': [(b) => { b.ideas[2].tool.cards[0].why = ''; }, 'ideas[2].tool'],
  'sorter card in no group': [(b) => { b.ideas[2].tool.cards[0].group = 'play'; }, 'ideas[2].tool'],
  'sorter group never used': [(b) => { b.ideas[2].tool.cards.forEach((c) => { c.group = 'work'; }); }, 'ideas[2].tool'],
  'reply scenes': [(b) => { b.ideas[3].tool.scenes.pop(); }, 'ideas[3].tool'],
  'reply with two good options': [(b) => { b.ideas[3].tool.scenes[0].options[1].good = true; }, 'ideas[3].tool'],
  'reply option without a reason': [(b) => { delete b.ideas[3].tool.scenes[1].options[0].why; }, 'ideas[3].tool'],
  'timer steps': [(b) => { b.ideas[4].tool.steps = []; }, 'ideas[4].tool'],
  'timer minutes': [(b) => { b.ideas[4].tool.steps[0].minutes = 2.5; }, 'ideas[4].tool'],
  'fill-in fields': [(b) => { b.ideas[1].tool.fields = []; }, 'ideas[1].tool'],
  'fill-in sentence': [(b) => { b.ideas[1].tool.sentence = 'After I {c}, I rest.'; }, 'ideas[1].tool'],
  'two quotes': [(b) => { b.quotes.push(b.quotes[0]); }, 'quotes'],
  'long quote': [(b) => { b.quotes[0].text = words(26); }, 'quotes'],
  'quote not in book': [(b) => { b.quotes[0].text = 'never said this'; }, 'quotes'],
  'few sources': [(b) => { b.sources.pop(); }, 'sources'],
  'source http': [(b) => { b.sources[0].url = 'http://example.com'; }, 'sources[0]'],
  'em dash': [(b) => { b.worth = b.worth.replace(', and', ' — and'); }, 'dash'],
  checked: [(b) => { b.checked = 'yes'; }, 'checked'],
};
for (const [name, [mutate, field]] of Object.entries(broken)) {
  test(`rejects: ${name}`, () => {
    const b = authored()[0];
    mutate(b);
    const problems = check(b);
    assert.ok(problems.some((p) => p.includes(field)), `${field} not named in ${JSON.stringify(problems)}`);
  });
}

test('a broken shape is reported, not thrown', () => {
  for (const b of [null, 5, {}, { ideas: [null], plan: 3, sources: {}, quotes: 'x', link: 1 }]) {
    assert.ok(check(b).length > 0);
  }
});

test('buildBooks refuses an invalid book, a repeated id and an unlisted book', () => {
  const [one, two] = authored();
  assert.throws(() => built({ list: [{ ...one, shelf: 'x' }] }), /fixture-one: shelf/);
  assert.throws(() => built({ list: [one, { ...two, id: one.id }] }), /id/);
  assert.throws(() => built({ list: [one, two], order: ['fixture-one'] }), /order\.json/);
  assert.throws(() => built({ list: [one], order: ['fixture-one', 'gone'] }), /order\.json/);
});

test('audio is offered only when it matches the text', () => {
  const [one] = authored();
  const { ver } = speechScript(one, {});
  const audio = { 'fixture-one': { file: `audio/fixture-one-${ver}.m4a`, ver, sec: 700, bytes: 5, ideas: {} } };
  const out = built({ list: [one], audio });
  assert.deepEqual(out.index.books[0].audio, { file: `audio/fixture-one-${ver}.m4a`, bytes: 5 });
  assert.deepEqual(out.books['fixture-one'].audio, { file: `audio/fixture-one-${ver}.m4a`, bytes: 5, sec: 700, ideas: {} });
  one.ideas[0].text[0][1] = 'A corrected second sentence that says it better than the old one did.';
  const after = built({ list: [one], audio });
  assert.equal(after.index.books[0].audio, null);
  assert.equal(after.books['fixture-one'].audio, null);
});

test('unchecked books are left out and order.json sets the order', () => {
  const [one, two] = authored();
  assert.deepEqual(built({ order: ['fixture-two', 'fixture-one'] }).index.books.map((b) => b.id), ['fixture-two', 'fixture-one']);
  const out = built({ list: [one, { ...two, checked: false }] });
  assert.deepEqual(out.index.books.map((b) => b.id), ['fixture-one']);
  assert.deepEqual(Object.keys(out.books), ['fixture-one']);
});

test('the version is the same for the same input and changes with any text', () => {
  const a = built().index.version;
  assert.match(a, /^[0-9a-f]{12}$/);
  assert.equal(built().index.version, a);
  const list = authored();
  list[1].ideas[5].ask.why += ' Really.';
  assert.notEqual(built({ list }).index.version, a);
});

test('the index holds what the shelf needs and the book file holds the rest', () => {
  const { index, books } = built();
  const [first] = index.books;
  const book = books['fixture-one'];
  assert.deepEqual(Object.keys(first).sort(), ['audio', 'author', 'cover', 'id', 'ideas', 'promise', 'sec', 'shelf', 'title', 'year']);
  assert.equal(first.cover, 'covers/fixture-one.png');
  assert.deepEqual(Object.keys(first.ideas[0]).sort(), ['id', 'sec', 'title']);
  const n = authored()[0].ideas[0].text.flat().join(' ').split(' ').length;
  assert.equal(first.ideas[0].sec, Math.round((n / 165) * 60));
  assert.equal(first.sec, first.ideas.reduce((t, i) => t + i.sec, 0));
  assert.equal(book.ideas[0].sec, first.ideas[0].sec);
  for (const key of ['sources', 'quotes', 'checked']) assert.equal(key in book, false, key);
  assert.equal(book.ideas[0].text[0][0], authored()[0].ideas[0].text[0][0]);
});

test('speechScript reads the title, then every sentence, with the right pauses', () => {
  const [one] = authored();
  const { ver, parts } = speechScript(one, {});
  assert.match(ver, /^[0-9a-f]{8}$/);
  const first = parts.filter((p) => p.idea === 'start-small');
  assert.equal(first.length, 17);
  assert.deepEqual(first[0], { idea: 'start-small', kind: 'title', text: 'Start small.', gap: 0.7 });
  assert.deepEqual(first.slice(1, 6).map((p) => p.gap), [0.28, 0.28, 0.28, 0.6, 0.28]);
  assert.equal(first[16].gap, 1.4);
  assert.equal(parts.length, 17 * 6);
});

test('say.json changes only what is spoken, whole words only, and changes the version', () => {
  const [one] = authored();
  const plain = speechScript(one, {});
  const fixed = speechScript(one, { fuss: 'fuzz', art: 'ART' });
  assert.ok(fixed.parts[2].text.endsWith('without much fuzz.'));
  assert.ok(fixed.parts[1].text.includes(' in part '));
  assert.notEqual(fixed.ver, plain.ver);
  assert.ok(one.ideas[0].text[0][1].endsWith('without much fuss.'));
});
