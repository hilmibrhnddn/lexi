// Spaced repetition with Leitner boxes 1–6. All functions are pure.
import { addDays } from './daily.js';

export const INTERVALS = { 1: 1, 2: 2, 3: 4, 4: 8, 5: 16, 6: 32 };

export function enroll(srs, id, today) {
  if (srs[id]) return srs;
  return { ...srs, [id]: { box: 1, due: addDays(today, 1), right: 0, wrong: 0 } };
}

// A correct answer moves a word up a box only once it is due; answering it
// early keeps its place, so a word can't be "learned" in one day.
export function review(srs, id, correct, today) {
  const base = enroll(srs, id, today);
  const entry = base[id];
  if (!correct) return { ...base, [id]: { ...entry, box: 1, due: addDays(today, 1), wrong: entry.wrong + 1 } };
  if (entry.due > today) return { ...base, [id]: { ...entry, right: entry.right + 1 } };
  const box = Math.min(entry.box + 1, 6);
  return { ...base, [id]: { ...entry, box, due: addDays(today, INTERVALS[box]), right: entry.right + 1 } };
}

export function dueIds(srs, today) {
  return Object.keys(srs)
    .filter((id) => srs[id].due <= today)
    .sort((a, b) => (srs[a].due < srs[b].due ? -1 : srs[a].due > srs[b].due ? 1 : a < b ? -1 : a > b ? 1 : 0));
}

export function isLearned(entry) {
  return Boolean(entry && entry.box >= 5);
}
