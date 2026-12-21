// App state: shape, persistence, and pure actions that return a new state.
import { enroll, review } from './srs.js';
import { LEVELS, TOPICS, ACCENTS } from './constants.js';

export const STORAGE_KEY = 'lexi:v1';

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
    srs: Object.fromEntries(Object.entries(s.srs)
      .filter(([, e]) => isObject(e) && Number.isInteger(e.box) && e.box >= 1 && e.box <= 6 && isIso(e.due))
      .map(([id, e]) => [id, { box: e.box, due: e.due, right: count(e.right), wrong: count(e.wrong) }])),
    activity: keepEntries(s.activity, (day, flags) => isIso(day) && isObject(flags)),
    quiz: { answered: count(s.quiz.answered), correct: count(s.quiz.correct) },
    facts: {
      read: keepEntries(s.facts.read, (_, date) => isIso(date)),
      saved: keepEntries(s.facts.saved, (_, date) => isIso(date)),
    },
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
