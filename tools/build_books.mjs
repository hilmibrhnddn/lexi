// Books: validate authored books in content/books/<id>.json and build data/books.json (the list)
// plus data/books/<id>.json (one file per book).
// CLI: node tools/build_books.mjs                  (npm run books)
//      node tools/build_books.mjs --script <id>    prints what the voice reads, as JSON
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { SHELVES } from '../js/constants.js';
import { wholeWord } from '../js/books.js';

const VOICE = 'af_heart';
const WORDS_PER_MINUTE = 165;
const GAP = { title: 0.7, sentence: 0.28, paragraph: 0.6, idea: 1.4 };
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const wordCount = (s) => s.trim().split(/\s+/).filter(Boolean).length;
const isStr = (v) => typeof v === 'string';
const isText = (v) => isStr(v) && v.trim() !== '';
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const sha = (value, n) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, n);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function isHttps(v) {
  if (!isText(v)) return false;
  try { return new URL(v).protocol === 'https:'; } catch { return false; }
}

const listOf = (v, min, max, ok) => Array.isArray(v) && v.length >= min && v.length <= max && v.every((x) => isObj(x) && ok(x));

const TOOL_RULES = {
  slider(t, bad) {
    for (const k of ['label', 'unit']) if (!isText(t[k])) bad(`${k} must be text`);
    const nums = ['min', 'max', 'step', 'start', 'rate'].filter((k) => !isNum(t[k]));
    if (nums.length) bad(`${nums.join(', ')} must be numbers`);
    else {
      const onStep = (v) => Math.abs((v - t.min) / t.step - Math.round((v - t.min) / t.step)) < 1e-9;
      if (t.step <= 0 || t.min >= t.max || t.start < t.min || t.start > t.max || !onStep(t.start) || !onStep(t.max)) {
        bad('min, max, step and start do not fit together');
      }
    }
    if (!['compound', 'savings'].includes(t.formula)) bad('formula must be compound or savings');
    if (t.formula === 'savings' && !(isNum(t.amount) && t.amount > 0)) bad('amount must be a number above 0');
    if (!isText(t.result) || !t.result.includes('{x}')) bad('result must be text with {x}');
  },
  fillin(t, bad) {
    if (!Array.isArray(t.fields) || t.fields.length < 1 || t.fields.length > 4
      || !t.fields.every((f) => isObj(f) && isStr(f.id) && SLUG.test(f.id) && isText(f.label) && isText(f.placeholder))) {
      return bad('fields must be 1 to 4 items with id, label and placeholder');
    }
    const ids = t.fields.map((f) => f.id);
    if (new Set(ids).size !== ids.length) bad('fields must have different ids');
    if (t.sentence === undefined) return;
    if (!isText(t.sentence)) return bad('sentence must be text');
    const unknown = [...t.sentence.matchAll(/\{([^}]*)\}/g)].map((m) => m[1]).filter((id) => !ids.includes(id));
    if (unknown.length) bad(`sentence uses unknown fields: ${unknown.join(', ')}`);
  },
  sorter(t, bad) {
    if (!listOf(t.groups, 2, 4, (g) => isStr(g.id) && SLUG.test(g.id) && isText(g.label))) return bad('groups must be 2 to 4 items with id and label');
    const ids = t.groups.map((g) => g.id);
    if (new Set(ids).size !== ids.length) bad('groups must have different ids');
    if (!listOf(t.cards, 5, 8, (c) => isText(c.text) && isText(c.why) && ids.includes(c.group))) return bad('cards must be 5 to 8 items with text, why and one of the groups');
    const unused = ids.filter((id) => !t.cards.some((c) => c.group === id));
    if (unused.length) bad(`no card goes in: ${unused.join(', ')}`);
  },
  reply(t, bad) {
    const option = (o) => isText(o.text) && isText(o.why) && typeof o.good === 'boolean';
    if (!listOf(t.scenes, 2, 4, (s) => isText(s.scene) && listOf(s.options, 2, 3, option))) return bad('scenes must be 2 to 4 items with a scene and 2 or 3 options (text, good, why)');
    if (t.scenes.some((s) => s.options.filter((o) => o.good).length !== 1)) bad('each scene needs exactly one good option');
  },
  timer(t, bad) {
    const step = (s) => isText(s.label) && isText(s.hint) && Number.isInteger(s.minutes) && s.minutes >= 1 && s.minutes <= 90;
    if (!listOf(t.steps, 1, 3, step)) bad('steps must be 1 to 3 items with label, hint and minutes (1 to 90)');
  },
};

// Returns a list of problems (empty when the authored book is valid).
export function validateBook(book, { lexiIds }) {
  if (!isObj(book)) return ['book must be an object'];
  const problems = [];
  const bad = (msg) => problems.push(msg);
  const chars = (name, v, min, max) => {
    if (!isStr(v)) return bad(`${name} must be text`);
    const n = v.trim().length;
    if (n < min || n > max) bad(`${name} has ${n} characters (need ${min} to ${max})`);
  };
  const words = (name, v, min, max) => {
    if (!isStr(v)) return bad(`${name} must be text`);
    const n = wordCount(v);
    if (n < min || n > max) bad(`${name} has ${n} words (need ${min} to ${max})`);
  };

  if (!isStr(book.id) || !SLUG.test(book.id)) bad('id must be lowercase words joined by hyphens');
  if (!SHELVES.some((s) => s.id === book.shelf)) bad('shelf is not one of the four shelves');
  chars('title', book.title, 2, 60);
  chars('author', book.author, 3, 60);
  if (!Number.isInteger(book.year) || book.year < 1900 || book.year > 2026) bad('year must be a whole number 1900 to 2026');
  chars('promise', book.promise, 40, 140);
  if (!isText(book.link?.label)) bad('link.label must be text');
  if (!isHttps(book.link?.url)) bad('link.url must be an https address');
  words('worth', book.worth, 25, 90);

  const ideas = Array.isArray(book.ideas) ? book.ideas : [];
  if (ideas.length < 6 || ideas.length > 10) bad(`ideas has ${ideas.length} items (need 6 to 10)`);
  const ideaIds = new Set();
  const toolIds = new Set();
  ideas.forEach((idea, i) => {
    const at = `ideas[${i}]`;
    if (!isObj(idea)) return bad(`${at} must be an object`);
    if (!isStr(idea.id) || !SLUG.test(idea.id)) bad(`${at}.id must be lowercase words joined by hyphens`);
    else if (ideaIds.has(idea.id)) bad(`${at}.id is used twice`);
    ideaIds.add(idea.id);
    chars(`${at}.title`, idea.title, 3, 48);

    const text = Array.isArray(idea.text) ? idea.text : [];
    if (!text.length || !text.every((p) => Array.isArray(p) && p.length && p.every(isText))) {
      bad(`${at}.text must be paragraphs, each a list of sentences`);
    }
    const sentences = text.flat().filter(isStr);
    const total = sentences.reduce((n, s) => n + wordCount(s), 0);
    if (total < 200 || total > 320) bad(`${at}.text has ${total} words (need 200 to 320)`);
    text.forEach((p, pi) => (Array.isArray(p) ? p : []).forEach((s, si) => {
      if (isStr(s) && (s !== s.trim() || !/[.?!]["'”’]?$/.test(s))) {
        bad(`${at}.text[${pi}][${si}] must end like a sentence and have no spaces around it`);
      }
    }));

    const marked = Array.isArray(idea.words) ? idea.words : null;
    if (!marked || marked.length > 4) bad(`${at}.words must be a list of at most 4`);
    (marked || []).forEach((w, wi) => {
      const name = `${at}.words[${wi}]`;
      if (!isObj(w) || !isText(w.t)) return bad(`${name} must have t`);
      if (!sentences.some((s) => wholeWord(w.t).test(s))) bad(`${name} "${w.t}" is not in the text`);
      if ((w.lexi === undefined) === (w.d === undefined)) bad(`${name} needs either lexi or d`);
      else if (w.lexi !== undefined && !lexiIds.has(w.lexi)) bad(`${name}.lexi is not a Lexi word`);
      else if (w.d !== undefined) words(`${name}.d`, w.d, 2, 14);
    });

    for (const kind of ['ask', 'quiz']) {
      const q = idea[kind];
      const name = `${at}.${kind}`;
      if (!isObj(q)) { bad(`${name} must be a question`); continue; }
      chars(`${name}.q`, q.q, 10, 160);
      if (!Array.isArray(q.options) || q.options.length !== 4 || !q.options.every((o) => isText(o) && o.length <= 90) || new Set(q.options).size !== 4) {
        bad(`${name}.options must be 4 different options of at most 90 characters`);
      }
      if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) bad(`${name}.answer must be a whole number 0 to 3`);
      words(`${name}.why`, q.why, 5, 35);
    }
    if (isText(idea.ask?.q) && idea.ask.q === idea.quiz?.q) bad(`${at}.quiz.q repeats the reader's question`);

    if (idea.tool !== undefined) {
      const t = idea.tool;
      const toolBad = (msg) => bad(`${at}.tool: ${msg}`);
      if (!isObj(t) || !Object.hasOwn(TOOL_RULES, t.kind)) toolBad('unknown kind');
      else {
        if (!isStr(t.id) || !SLUG.test(t.id)) toolBad('id must be lowercase words joined by hyphens');
        else if (toolIds.has(t.id)) toolBad('id is used twice');
        toolIds.add(t.id);
        if (!isText(t.title)) toolBad('title must be text');
        TOOL_RULES[t.kind](t, toolBad);
      }
    }
  });
  if (!ideas.some((i) => isObj(i) && i.tool)) bad('at least one idea needs a tool');

  if (!Array.isArray(book.plan) || book.plan.length !== 3) bad('plan must be exactly 3 steps');
  else book.plan.forEach((p, i) => words(`plan[${i}]`, p, 5, 25));

  if (book.quotes !== undefined) {
    if (!Array.isArray(book.quotes) || book.quotes.length > 1) bad('quotes must be a list of at most 1');
    const said = [book.promise, book.worth, ...ideas.flatMap((i) => (Array.isArray(i?.text) ? i.text.flat() : []))].join(' ');
    for (const q of Array.isArray(book.quotes) ? book.quotes : []) {
      if (!isText(q?.text) || !isHttps(q.source)) bad('quotes need text and an https source');
      else if (wordCount(q.text) > 25) bad('quotes must be at most 25 words');
      else if (!said.includes(q.text)) bad('quotes: the quotation is not in the book');
    }
  }
  if (!Array.isArray(book.sources) || book.sources.length < 3) bad('sources must be at least 3 items');
  (Array.isArray(book.sources) ? book.sources : []).forEach((s, i) => {
    if (!isHttps(s?.url) || !isText(s?.for)) bad(`sources[${i}] needs an https url and what it is for`);
  });
  if (JSON.stringify(book).includes('—')) bad('no em dash is allowed anywhere');
  if (typeof book.checked !== 'boolean') bad('checked must be true or false');
  return problems;
}

/** What the voice reads for a book, with the pause after each part. `ver` changes with any spoken word. */
export function speechScript(book, say = {}) {
  const keys = Object.keys(say).sort((a, b) => b.length - a.length);
  const re = keys.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${keys.map(escapeRe).join('|')})(?![\\p{L}\\p{N}])`, 'gu') : null;
  const spoken = (s) => (re ? s.replace(re, (m) => say[m]) : s);
  const parts = [];
  for (const idea of book.ideas) {
    const title = /[.?!]$/.test(idea.title) ? idea.title : `${idea.title}.`;
    parts.push({ idea: idea.id, kind: 'title', text: spoken(title), gap: GAP.title });
    idea.text.forEach((p, pi) => p.forEach((s, si) => {
      const last = si === p.length - 1;
      const gap = !last ? GAP.sentence : pi === idea.text.length - 1 ? GAP.idea : GAP.paragraph;
      parts.push({ idea: idea.id, kind: 'sentence', text: spoken(s), gap });
    }));
  }
  return { ver: sha([VOICE, parts], 8), parts };
}

const ideaWords = (idea) => idea.text.flat().reduce((n, s) => n + wordCount(s), 0);

// Checked books only, in order.json's order. Throws if anything is wrong.
export function buildBooks(authored, { order, audio = {}, say = {}, lexiIds }) {
  const problems = authored.flatMap((b) => validateBook(b, { lexiIds }).map((p) => `${b?.id ?? '?'}: ${p}`));
  const ids = authored.map((b) => b?.id);
  ids.filter((id, i) => ids.indexOf(id) !== i).forEach((id) => problems.push(`${id}: id is used by two books`));
  ids.filter((id) => !order.includes(id)).forEach((id) => problems.push(`${id}: missing from order.json`));
  order.filter((id, i) => !ids.includes(id) || order.indexOf(id) !== i).forEach((id) => problems.push(`${id}: wrong entry in order.json`));
  if (problems.length) throw new Error(problems.join('\n'));

  const list = [];
  const books = {};
  for (const id of order) {
    const { sources, quotes, checked, ...book } = authored.find((b) => b.id === id);
    if (!checked) continue;
    const ideas = book.ideas.map((i) => ({ ...i, sec: Math.round((ideaWords(i) / WORDS_PER_MINUTE) * 60) }));
    const rec = audio[id];
    const current = rec && rec.ver === speechScript(book, say).ver ? rec : null;
    books[id] = { ...book, ideas, audio: current && { file: current.file, bytes: current.bytes, sec: current.sec, ideas: current.ideas } };
    list.push({
      id, shelf: book.shelf, title: book.title, author: book.author, year: book.year, promise: book.promise,
      cover: `covers/${id}.png`,
      sec: ideas.reduce((n, i) => n + i.sec, 0),
      ideas: ideas.map((i) => ({ id: i.id, title: i.title, sec: i.sec })),
      audio: current && { file: current.file, bytes: current.bytes },
    });
  }
  return { index: { version: sha([list, books], 12), books: list }, books };
}

// ---- CLI ----
const root = new URL('../', import.meta.url);
const readJson = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const NOT_BOOKS = ['order.json', 'say.json', 'audio.json'];

function main(args) {
  const say = readJson('content/books/say.json');
  if (args[0] === '--script') {
    console.log(JSON.stringify(speechScript(readJson(`content/books/${args[1]}.json`), say)));
    return;
  }
  const files = readdirSync(new URL('content/books/', root)).filter((f) => f.endsWith('.json') && !NOT_BOOKS.includes(f)).sort();
  const authored = files.map((f) => readJson(`content/books/${f}`));
  const audio = readJson('content/books/audio.json');
  let out;
  try {
    out = buildBooks(authored, {
      order: readJson('content/books/order.json'), audio, say,
      lexiIds: new Set(readJson('data/words.json').words.map((w) => w.id)),
    });
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
  for (const b of authored) {
    const n = b.ideas.reduce((t, i) => t + ideaWords(i), 0);
    const rec = audio[b.id];
    const state = !rec ? 'no' : rec.ver === speechScript(b, say).ver ? 'yes' : 'old';
    console.log(`${b.id}: ${b.ideas.length} ideas, ${n} words, ${Math.round(n / WORDS_PER_MINUTE)} minutes, audio ${state}${b.checked ? '' : ', NOT CHECKED (left out)'}`);
  }
  const dir = new URL('data/books/', root);
  if (existsSync(dir)) {
    for (const f of readdirSync(dir)) if (f.endsWith('.json') && !Object.hasOwn(out.books, f.slice(0, -5))) rmSync(new URL(f, dir));
  }
  if (Object.keys(out.books).length) mkdirSync(dir, { recursive: true });
  for (const [id, book] of Object.entries(out.books)) writeFileSync(new URL(`${id}.json`, dir), JSON.stringify(book));
  writeFileSync(new URL('data/books.json', root), JSON.stringify(out.index));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
