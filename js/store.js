// App state: shape, persistence, and pure actions that return a new state.
import { enroll, review } from './srs.js';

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
    games: { hangman: { played: 0, won: 0 }, gaps: { best: 0 }, relay: { best: 0 } },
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

export function normalizeState(raw) {
  return mergeTyped(defaultState(), raw);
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
