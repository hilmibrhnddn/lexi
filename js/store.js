// App state: shape, persistence, and pure actions that return a new state.
import { enroll, review } from './srs.js';
import { LEVELS, TOPICS, ACCENTS } from './constants.js';

export const STORAGE_KEY = 'lexi:v1';

export const GOALS = [0, 5, 10, 15, 20, 30];
export const SIZES = [0, 1, 2];
export const SPEEDS = [0.8, 1, 1.2];

export function defaultState() {
  return {
    v: 1,
    onboarded: false,
    level: 1,
    topics: [],
    theme: 'auto',
    accent: 'indigo',
    voice: 'us',
    reminder: { on: true, time: '08:30' },
    saved: {},
    history: [],
    srs: {},
    activity: {},
    quiz: { answered: 0, correct: 0 },
    facts: { read: {}, saved: {} },
    books: {
      last: '', progress: {}, saved: {}, highlights: [], answers: {}, plan: {}, srs: {}, days: {}, goal: 15, size: 1, speed: 1,
    },
    games: {
      hangman: { played: 0, won: 0 }, gaps: { best: 0 }, relay: { best: 0 }, trivia: { played: 0, best: 0 },
    },
  };
}

const isObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

// Copy keys of `src` onto `base` when their type matches the default's type.
function mergeTyped(base, src) {
  if (!isObject(src)) return base;
  const out = { ...base };
  for (const key of Object.keys(base)) {
    if (!(key in src)) continue;
    const def = base[key];
    const val = src[key];
    if (Array.isArray(def)) {
      if (Array.isArray(val)) out[key] = val;
    } else if (isObject(def)) {
      if (!isObject(val)) continue;
      const free = ['saved', 'srs', 'activity'].includes(key) || Object.keys(def).length === 0;
      out[key] = free ? val : mergeTyped(def, val);
    } else if (typeof val === typeof def) {
      out[key] = val;
    }
  }
  return out;
}

const isIso = (x) => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
const count = (x) => (Number.isFinite(x) && x >= 0 ? x : 0);
const oneOf = (val, allowed, fallback) => (allowed.includes(val) ? val : fallback);
const keepEntries = (obj, keep) => Object.fromEntries(Object.entries(obj).filter(([k, v]) => keep(k, v)));

const mapEntries = (obj, fn) => Object.fromEntries(Object.entries(obj).filter(([, v]) => isObject(v)).map(([k, v]) => [k, fn(v)]));
const dates = (obj) => (isObject(obj) ? keepEntries(obj, (_, date) => isIso(date)) : {});

const repairSchedule = (srs) => Object.fromEntries(Object.entries(srs)
  .filter(([, e]) => isObject(e) && Number.isInteger(e.box) && e.box >= 1 && e.box <= 6 && isIso(e.due))
  .map(([id, e]) => [id, { box: e.box, due: e.due, right: count(e.right), wrong: count(e.wrong) }]));

function repairBooks(b, d) {
  return {
    last: b.last,
    progress: mapEntries(b.progress, (p) => ({
      at: typeof p.at === 'string' ? p.at : '', read: dates(p.read), finished: isIso(p.finished) ? p.finished : '',
    })),
    saved: dates(b.saved),
    highlights: b.highlights
      .filter((h) => isObject(h) && ['book', 'idea', 'text'].every((k) => typeof h[k] === 'string') && isIso(h.date))
      .map(({ book, idea, text, date }) => ({ book, idea, text, date })),
    answers: mapEntries(b.answers, (tools) => mapEntries(tools, (fields) => keepEntries(fields, (_, v) => typeof v === 'string'))),
    plan: Object.fromEntries(Object.entries(b.plan).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, [0, 1, 2].map((i) => v[i] === true)])),
    srs: repairSchedule(b.srs),
    days: keepEntries(mapEntries(b.days, (day) => keepEntries(day, (_, sec) => Number.isFinite(sec) && sec > 0)), (day) => isIso(day)),
    goal: oneOf(b.goal, GOALS, d.goal),
    size: oneOf(b.size, SIZES, d.size),
    speed: oneOf(b.speed, SPEEDS, d.speed),
  };
}

// Repair values inside the typed shape, so one bad entry can't break a screen.
function repair(s) {
  const d = defaultState();
  const topicIds = TOPICS.map((t) => t.id);
  return {
    ...s,
    level: oneOf(s.level, LEVELS.map((l) => l.id), d.level),
    topics: [...new Set(s.topics.filter((t) => topicIds.includes(t)))],
    theme: oneOf(s.theme, ['auto', 'light', 'dark'], d.theme),
    accent: oneOf(s.accent, ACCENTS.map((a) => a.id), d.accent),
    voice: oneOf(s.voice, ['us', 'gb'], d.voice),
    reminder: {
      on: s.reminder.on,
      time: /^([01]\d|2[0-3]):[0-5]\d$/.test(s.reminder.time) ? s.reminder.time : d.reminder.time,
    },
    saved: keepEntries(s.saved, (_, date) => isIso(date)),
    history: s.history.filter((h) => isObject(h) && typeof h.id === 'string' && isIso(h.date) && typeof h.kind === 'string'),
    srs: repairSchedule(s.srs),
    activity: keepEntries(s.activity, (day, flags) => isIso(day) && isObject(flags)),
    quiz: { answered: count(s.quiz.answered), correct: count(s.quiz.correct) },
    facts: {
      read: keepEntries(s.facts.read, (_, date) => isIso(date)),
      saved: keepEntries(s.facts.saved, (_, date) => isIso(date)),
    },
    books: repairBooks(s.books, d.books),
    games: { ...s.games, trivia: { played: count(s.games.trivia.played), best: count(s.games.trivia.best) } },
  };
}

export function normalizeState(raw) {
  return repair(mergeTyped(defaultState(), raw));
}

export function loadState(storage) {
  let raw;
  try {
    raw = JSON.parse(storage.getItem(STORAGE_KEY));
  } catch {
    return defaultState();
  }
  return normalizeState(raw);
}

export function saveState(state, storage) {
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function markActivity(activity, today, flag) {
  return { ...activity, [today]: { ...(activity[today] || {}), [flag]: true } };
}

export function recordView(state, id, today, kind) {
  const exists = state.history.some((h) => h.id === id && h.date === today);
  return {
    ...state,
    history: exists ? state.history : [{ id, date: today, kind }, ...state.history],
    srs: enroll(state.srs, id, today),
    activity: markActivity(state.activity, today, 'viewed'),
  };
}

export function toggleSaved(state, id, today) {
  if (state.saved[id]) {
    const saved = { ...state.saved };
    delete saved[id];
    return { ...state, saved };
  }
  return { ...state, saved: { ...state.saved, [id]: today }, srs: enroll(state.srs, id, today) };
}

export function markFactRead(state, id, today) {
  if (state.facts.read[id]) return state;
  return { ...state, facts: { ...state.facts, read: { ...state.facts.read, [id]: today } } };
}

export function toggleFactSaved(state, id, today) {
  const saved = { ...state.facts.saved };
  if (saved[id]) delete saved[id];
  else saved[id] = today;
  return { ...state, facts: { ...state.facts, saved } };
}

// ---- books ----
const withBooks = (state, patch) => ({ ...state, books: { ...state.books, ...patch } });
const NEW_PROGRESS = { at: '', read: {}, finished: '' };

function withProgress(state, bookId, patch) {
  const { progress } = state.books;
  return withBooks(state, { last: bookId, progress: { ...progress, [bookId]: { ...(progress[bookId] || NEW_PROGRESS), ...patch } } });
}

/** Remember which idea is open, so the book reopens there. */
export function openIdea(state, bookId, ideaId) {
  return withProgress(state, bookId, { at: ideaId });
}

/** An idea read or heard to its end. Counts once per idea and day, however often it is called. */
export function finishIdea(state, bookId, idea, allIdeaIds, today) {
  const key = `${bookId}/${idea.id}`;
  const before = state.books.progress[bookId] || NEW_PROGRESS;
  const read = before.read[idea.id] ? before.read : { ...before.read, [idea.id]: today };
  const finished = before.finished || (allIdeaIds.every((id) => read[id]) ? today : '');
  const { days, srs } = state.books;
  const next = withBooks(withProgress(state, bookId, { read, finished }), {
    days: { ...days, [today]: { ...(days[today] || {}), [key]: idea.sec } },
    srs: enroll(srs, key, today),
  });
  return { ...next, activity: markActivity(state.activity, today, 'read') };
}

export function toggleBookSaved(state, bookId, today) {
  const saved = { ...state.books.saved };
  if (saved[bookId]) delete saved[bookId];
  else saved[bookId] = today;
  return withBooks(state, { saved });
}

export const isHighlight = (h, { book, idea, text }) => h.book === book && h.idea === idea && h.text === text;

/** Highlights keep their own copy of the sentence, so a later correction to the book can't lose one. */
export function toggleHighlight(state, { book, idea, text }, today) {
  const { highlights } = state.books;
  const rest = highlights.filter((h) => !isHighlight(h, { book, idea, text }));
  return withBooks(state, { highlights: rest.length < highlights.length ? rest : [{ book, idea, text, date: today }, ...rest] });
}

export function saveAnswer(state, bookId, toolId, fieldId, text) {
  const { answers } = state.books;
  const ofBook = answers[bookId] || {};
  return withBooks(state, { answers: { ...answers, [bookId]: { ...ofBook, [toolId]: { ...(ofBook[toolId] || {}), [fieldId]: text } } } });
}

export function togglePlanStep(state, bookId, i) {
  const steps = (state.books.plan[bookId] || [false, false, false]).slice();
  steps[i] = !steps[i];
  return withBooks(state, { plan: { ...state.books.plan, [bookId]: steps } });
}

/** key is 'bookId/ideaId'. */
export function recordBookAnswer(state, key, correct, today) {
  return withBooks(state, { srs: review(state.books.srs, key, correct, today) });
}

export function setReading(state, { goal, size, speed }) {
  const b = state.books;
  return withBooks(state, { goal: oneOf(goal, GOALS, b.goal), size: oneOf(size, SIZES, b.size), speed: oneOf(speed, SPEEDS, b.speed) });
}

export function recordQuizAnswer(state, id, correct, today) {
  return {
    ...state,
    srs: review(state.srs, id, correct, today),
    quiz: { answered: state.quiz.answered + 1, correct: state.quiz.correct + (correct ? 1 : 0) },
  };
}

export function markQuizDone(state, today) {
  return { ...state, activity: markActivity(state.activity, today, 'quiz') };
}

export function recordGame(state, game, result) {
  const games = { ...state.games };
  if (game === 'hangman') {
    games.hangman = { played: games.hangman.played + 1, won: games.hangman.won + (result.won ? 1 : 0) };
  } else if (game === 'trivia') {
    games.trivia = { played: games.trivia.played + 1, best: Math.max(games.trivia.best, result.score) };
  } else {
    games[game] = { best: Math.max(games[game].best, result.score) };
  }
  return { ...state, games };
}

const SETTINGS_KEYS = ['onboarded', 'level', 'topics', 'theme', 'accent', 'voice', 'reminder'];

export function updateSettings(state, patch) {
  const out = { ...state };
  for (const key of SETTINGS_KEYS) if (key in patch) out[key] = patch[key];
  return out;
}

export function exportBackup(state) {
  return JSON.stringify({ app: 'lexi', exportedAt: new Date().toISOString(), state });
}

export function importBackup(text) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Not a Lexi backup');
  }
  if (!isObject(parsed) || parsed.app !== 'lexi' || !isObject(parsed.state)) throw new Error('Not a Lexi backup');
  return normalizeState(parsed.state);
}
