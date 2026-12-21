// Facts: validate authored facts in content/facts/<subject>.json and build data/facts.json.
// CLI: node tools/build_facts.mjs   (npm run facts)
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { SUBJECTS } from '../js/constants.js';

const HOSTS = ['openstax.org', 'smarthistory.org', 'open.lib.umn.edu'];
const wordCount = (s) => s.trim().split(/\s+/).filter(Boolean).length;
const isStr = (v) => typeof v === 'string';
const isText = (v) => isStr(v) && v.trim() !== '';

// Returns a list of problems (empty when the authored fact is valid). Checks one fact on its own;
// uniqueness across facts is checked by checkUnique.
export function validateFact(f) {
  const problems = [];
  const bad = (msg) => problems.push(msg);
  if (!f || typeof f !== 'object') return ['fact must be an object'];

  const subject = SUBJECTS.find((s) => s.id === f.subject);
  if (!subject) bad('subject is not one of the seven subjects');
  if (!isStr(f.id) || !/^[a-z]+(-[a-z0-9]+)+$/.test(f.id)) bad('id must be lowercase words joined by hyphens');
  else if (subject && !f.id.startsWith(`${subject.id}-`)) bad(`id must start with "${subject.id}-"`);

  const len = (name, v, min, max) => {
    if (!isStr(v)) return bad(`${name} must be text`);
    const n = v.trim().length;
    if (n < min || n > max) bad(`${name} has ${n} characters (need ${min} to ${max})`);
  };
  const wordsIn = (name, v, min, max) => {
    if (!isStr(v)) { bad(`${name} must be text`); return 0; }
    const n = wordCount(v);
    if (n < min || n > max) bad(`${name} has ${n} words (need ${min} to ${max})`);
    return n;
  };
  len('title', f.title, 3, 60);
  len('hook', f.hook, 20, 120);
  let body = wordsIn('what', f.what, 30, 120);
  if (!Array.isArray(f.points) || f.points.length < 3 || f.points.length > 5) bad('points must be 3 to 5 items');
  else f.points.forEach((p, i) => { body += wordsIn(`points[${i}]`, p, 5, 40); });
  body += wordsIn('example', f.example, 15, 80);
  body += wordsIn('didYouKnow', f.didYouKnow, 10, 60);
  if (body > 400) bad(`body has ${body} words (at most 400)`);

  const s = f.source;
  if (!s || typeof s !== 'object') bad('source must be an object');
  else {
    for (const k of ['book', 'publisher', 'section', 'url', 'licence', 'ref']) {
      if (!isText(s[k])) bad(`source.${k} must be non-empty text`);
    }
    for (const k of ['chapter', 'heading']) if (s[k] !== undefined && !isStr(s[k])) bad(`source.${k} must be text`);
    if (isText(s.url)) {
      let u = null;
      try { u = new URL(s.url); } catch { /* reported below */ }
      if (!u || u.protocol !== 'https:' || !HOSTS.includes(u.hostname)) bad(`source.url must be an https URL on ${HOSTS.join(', ')}`);
    }
  }

  if (!Array.isArray(f.questions) || f.questions.length !== 2) bad('questions must be exactly 2');
  else f.questions.forEach((q, i) => {
    const at = `questions[${i}]`;
    if (!q || typeof q !== 'object') return bad(`${at} must be an object`);
    len(`${at}.q`, q.q, 10, 160);
    const o = q.options;
    if (!Array.isArray(o) || o.length !== 4 || !o.every((x) => isText(x) && x.length <= 80) || new Set(o).size !== 4) {
      bad(`${at}.options must be 4 different non-empty options of at most 80 characters`);
    }
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3) bad(`${at}.answer must be a whole number 0 to 3`);
  });
  if (typeof f.checked !== 'boolean') bad('checked must be true or false');
  return problems;
}

// Cross-fact rules: unique id, unique title (ignoring case), unique url + heading.
function checkUnique(facts) {
  const problems = [];
  const seen = { id: new Map(), title: new Map(), url: new Map() };
  const once = (kind, key, id) => {
    if (seen[kind].has(key)) problems.push(`${id}: ${kind} is already used by ${seen[kind].get(key)}`);
    else seen[kind].set(key, id);
  };
  for (const f of facts) {
    once('id', f.id, f.id);
    if (isStr(f.title)) once('title', f.title.trim().toLowerCase(), f.id);
    if (f.source && isStr(f.source.url)) once('url', `${f.source.url}\n${f.source.heading ?? ''}`, f.id);
  }
  return problems;
}

export function validateAll(authored) {
  return [
    ...authored.flatMap((f) => validateFact(f).map((p) => `${f?.id ?? '?'}: ${p}`)),
    ...checkUnique(authored),
  ];
}

const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// Checked facts only, sorted by id, with source.ref and checked removed. Throws if any fact is invalid.
export function buildFacts(authored) {
  const problems = validateAll(authored);
  if (problems.length) throw new Error(problems.join('\n'));
  const facts = authored.filter((f) => f.checked === true).sort(byId).map((f) => {
    const { checked, source: { ref, ...source }, ...rest } = f;
    return { ...rest, source };
  });
  const credits = [...new Set(facts.map((f) => `${f.source.book}, ${f.source.publisher}, ${f.source.licence}`))].sort();
  const version = createHash('sha256').update(JSON.stringify(facts)).digest('hex').slice(0, 12);
  return { version, credits, facts };
}

// ---- CLI ----
const root = new URL('../', import.meta.url);

function build() {
  const authored = [];
  for (const { id } of SUBJECTS) {
    const list = JSON.parse(readFileSync(new URL(`content/facts/${id}.json`, root), 'utf8'));
    console.log(`${id} ${list.filter((f) => f.checked === true).length}/${list.length}`);
    authored.push(...list);
  }
  const problems = validateAll(authored);
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  writeFileSync(new URL('data/facts.json', root), JSON.stringify(buildFacts(authored)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) build();
