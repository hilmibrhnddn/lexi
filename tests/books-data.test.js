import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { buildBooks, speechScript } from '../tools/build_books.mjs';

const url = (path) => new URL(`../${path}`, import.meta.url);
const json = (path) => JSON.parse(readFileSync(url(path), 'utf8'));
const order = json('content/books/order.json');
const authored = order.map((id) => json(`content/books/${id}.json`));
const audio = json('content/books/audio.json');
const say = json('content/books/say.json');
const lexiIds = new Set(json('data/words.json').words.map((w) => w.id));

test('Atomic Habits is in Lexi, and every listed book has been checked', () => {
  assert.ok(order.includes('atomic-habits'));
  assert.deepEqual(authored.filter((b) => !b.checked).map((b) => b.id), []);
});

test('data/ is a fresh build of content/books (run npm run books)', () => {
  const { index, books } = buildBooks(authored, { order, audio, say, lexiIds });
  assert.deepEqual(json('data/books.json'), JSON.parse(JSON.stringify(index)));
  assert.deepEqual(readdirSync(url('data/books/')).sort(), order.map((id) => `${id}.json`).sort());
  for (const id of order) assert.deepEqual(json(`data/books/${id}.json`), JSON.parse(JSON.stringify(books[id])));
});

for (const book of authored) {
  test(`${book.id}: 11 to 16 minutes, with a cover the right shape and size`, () => {
    const { sec, cover } = json('data/books.json').books.find((b) => b.id === book.id);
    assert.ok(sec >= 660 && sec <= 960, `${Math.round(sec / 60)} minutes`);
    const png = readFileSync(url(cover));
    assert.equal(png.toString('latin1', 1, 4), 'PNG');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [480, 720]);
    assert.ok(png.length <= 120 * 1024, `${png.length} bytes`);
  });

  test(`${book.id}: the recording matches the text`, () => {
    const rec = audio[book.id];
    assert.ok(rec, 'not recorded');
    assert.equal(rec.ver, speechScript(book, say).ver, 'recorded before the text last changed');
    assert.ok(existsSync(url(rec.file)));
    assert.equal(statSync(url(rec.file)).size, rec.bytes);
    assert.ok(rec.bytes <= 7e6, `${rec.bytes} bytes`);
    let last = -1;
    for (const idea of book.ideas) {
      const { start, at } = rec.ideas[idea.id];
      assert.equal(at.length, idea.text.flat().length, idea.id);
      for (const t of [start, ...at]) { assert.ok(t > last, `${idea.id}: ${t} after ${last}`); last = t; }
    }
    assert.ok(last < rec.sec);
  });
}

test('audio/ holds only the recordings in use', () => {
  assert.deepEqual(readdirSync(url('audio/')).map((f) => `audio/${f}`).sort(), order.map((id) => audio[id]?.file).sort());
});

test('the voice reads names and numbers from say.json, and every entry there is used', () => {
  const plain = authored.flatMap((b) => speechScript(b).parts.map((p) => p.text));
  const spoken = authored.flatMap((b) => speechScript(b, say).parts.map((p) => p.text));
  assert.deepEqual(spoken.filter((s) => /\d\/\d/.test(s)), [], 'the voice says "slash"');
  for (const name of ['Covey', 'Sinek', 'Kiyosaki', 'ikigai', 'Miralles', 'Csikszentmihalyi', 'Bergen-Belsen']) {
    assert.ok(plain.some((s) => s.includes(name)), name);
    assert.deepEqual(spoken.filter((s) => s.includes(name)), [], name);
  }
  assert.deepEqual(Object.keys(say).filter((k) => !plain.some((s) => s.includes(k))), [], 'not in any book');
});
