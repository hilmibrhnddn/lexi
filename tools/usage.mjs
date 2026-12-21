// Example sentences ("How to use it"): validate authored batches and merge them into data/words.json.
// CLI: node tools/usage.mjs build | list <batch> | packet <batch>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { wordRegex } from '../js/quiz.js';

export const BATCHES = ['intermediate-1', 'intermediate-2', 'advanced-1', 'advanced-2', 'expert-1', 'expert-2'];
const LEVELS = { intermediate: 1, advanced: 2, expert: 3 };
const HALF = 350;

export function batchWords(words, batch) {
  const [name, part] = batch.split('-');
  const level = LEVELS[name];
  const all = words.filter((w) => w.level === level).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return part === '1' ? all.slice(0, HALF) : all.slice(HALF);
}

const norm = (s) => s.trim().replace(/[.!?]["'”’]?$/, '').toLowerCase();

export function validateUsage(entries, wordsById) {
  const problems = [];
  for (const [id, entry] of Object.entries(entries)) {
    const bad = (msg) => problems.push(`${id}: ${msg}`);
    const word = wordsById.get(id);
    if (!word) { bad('not a word in the list'); continue; }
    if (typeof entry?.checked !== 'boolean') bad('"checked" must be true or false');
    const use = entry?.use;
    if (!Array.isArray(use) || use.length !== 2 || !use.every((s) => typeof s === 'string')) {
      bad('"use" must be an array of exactly 2 strings');
      continue;
    }
    const re = new RegExp(wordRegex(word.w).source, 'gi');
    const dict = word.senses.flatMap((s) => s.ex).map(norm);
    use.forEach((s, i) => {
      const n = s.trim().split(/\s+/).length;
      if (n < 8 || n > 25) bad(`sentence ${i + 1} has ${n} words (need 8 to 25)`);
      if (!/^[\p{Lu}\d"'“‘]/u.test(s)) bad(`sentence ${i + 1} must start with a capital letter, digit or opening quote`);
      if (!/[.!?]["'”’]?$/.test(s)) bad(`sentence ${i + 1} must end with . ! or ?`);
      const hits = (s.match(re) || []).length;
      if (hits !== 1) bad(`sentence ${i + 1} contains "${word.w}" ${hits} times (need exactly once)`);
      if (s.replace(re, ' ').toLowerCase().includes(word.w.toLowerCase())) bad(`sentence ${i + 1} has "${word.w}" inside another word, which gives away Fill-the-Gap`);
      if (dict.includes(norm(s))) bad(`sentence ${i + 1} copies a dictionary example`);
    });
    if (norm(use[0]) === norm(use[1])) bad('the two sentences are the same');
  }
  return problems;
}

const hash6 = (words) => createHash('sha256').update(JSON.stringify(words.filter((w) => w.use).map((w) => w.use))).digest('hex').slice(0, 6);

export function mergeUsage(data, entries) {
  const words = data.words.map((w) => {
    const { use, ...rest } = w;
    const e = entries[w.id];
    return e && e.checked === true ? { ...rest, use: [...e.use] } : rest;
  });
  const base = data.version.replace(/\+u.*$/, '');
  const any = words.some((w) => w.use);
  return { ...data, version: any ? `${base}+u${hash6(words)}` : base, words };
}

// ---- CLI ----
const root = new URL('../', import.meta.url);
const DATA = new URL('data/words.json', root);
const readBatch = (b) => JSON.parse(readFileSync(new URL(`content/usage/${b}.json`, root), 'utf8'));

function build() {
  const data = JSON.parse(readFileSync(DATA, 'utf8'));
  const byId = new Map(data.words.map((w) => [w.id, w]));
  const entries = {};
  const problems = [];
  for (const b of BATCHES) {
    const e = readBatch(b);
    const size = batchWords(data.words, b);
    const ids = new Set(size.map((w) => w.id));
    for (const id of Object.keys(e)) if (!ids.has(id)) problems.push(`${id}: not in batch ${b}`);
    problems.push(...validateUsage(e, byId));
    Object.assign(entries, e);
    console.log(`${b} ${Object.values(e).filter((x) => x.checked === true).length}/${Object.keys(e).length} of ${size.length}`);
  }
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  writeFileSync(DATA, JSON.stringify(mergeUsage(data, entries)));
}

const dictEx = (w) => w.senses[0].ex.join(' | ');

function list(b) {
  const data = JSON.parse(readFileSync(DATA, 'utf8'));
  for (const w of batchWords(data.words, b)) console.log([w.id, w.pos, w.senses[0].def, dictEx(w)].join('\t'));
}

function packet(b) {
  const data = JSON.parse(readFileSync(DATA, 'utf8'));
  const byId = new Map(data.words.map((w) => [w.id, w]));
  const out = [];
  for (const [id, e] of Object.entries(readBatch(b))) {
    const w = byId.get(id);
    if (!w || e.checked === true) continue;
    out.push(`## ${id} (${w.pos})\nMeaning: ${w.senses[0].def}\nDictionary examples: ${dictEx(w)}\n1. ${e.use?.[0] ?? ''}\n2. ${e.use?.[1] ?? ''}\n`);
  }
  mkdirSync(new URL('.cache/check/', root), { recursive: true });
  writeFileSync(new URL(`.cache/check/usage-${b}.md`, root), out.join('\n'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, b] = process.argv.slice(2);
  if (cmd === 'build') build();
  else if ((cmd === 'list' || cmd === 'packet') && BATCHES.includes(b)) (cmd === 'list' ? list : packet)(b);
  else { console.error('usage: usage.mjs build | list <batch> | packet <batch>'); process.exit(2); }
}
