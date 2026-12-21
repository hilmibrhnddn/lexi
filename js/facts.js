// Fact list order: which facts the Facts tab shows, and in what order.
import { fnv1a, shuffled, isoDate } from './daily.js';

// subject: a subject id, 'all', or 'saved' (newest saved first, unknown ids
// skipped). Otherwise the order is a shuffle that is fixed for the day, with
// unread facts ahead of read ones.
export function factFeed(facts, { subject = 'all', read = {}, saved = {}, date, excludeId = null } = {}) {
  if (subject === 'saved') {
    return facts
      .filter((f) => Object.hasOwn(saved, f.id))
      .sort((a, b) => (saved[a.id] < saved[b.id] ? 1 : saved[a.id] > saved[b.id] ? -1 : a.id < b.id ? -1 : 1));
  }
  const day = typeof date === 'string' ? date : isoDate(date);
  const pool = facts
    .filter((f) => (subject === 'all' || f.subject === subject) && f.id !== excludeId)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const order = shuffled(pool, fnv1a('lexi-feed|' + day));
  const isRead = (f) => Object.hasOwn(read, f.id);
  return order.filter((f) => !isRead(f)).concat(order.filter(isRead));
}
