// Try it: a guided block of time. It works from the clock, so it is right even after the phone was asleep.
import { h } from '../ui.js';

const MINUTE = 60000;

/** Which step the timer is in after `elapsed` milliseconds, and what is left of that step. */
export function timerAt(steps, elapsed) {
  let left = elapsed;
  for (const [step, { minutes }] of steps.entries()) {
    if (left < minutes * MINUTE) return { step, left: minutes * MINUTE - left, done: false };
    left -= minutes * MINUTE;
  }
  return { step: steps.length - 1, left: 0, done: true };
}

export function clockText(ms) {
  const sec = Math.ceil(ms / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

export function render(tool) {
  const { steps } = tool;
  let before = 0; // time from earlier runs
  let since = null; // when this run started, or null while paused
  let ticking = 0;
  let shown = '';
  const elapsed = () => before + (since === null ? 0 : Date.now() - since);

  const list = steps.length > 1 ? h('ol', { class: 'tool-steps' }, steps.map((s) => h('li', {}, `${s.label}, ${s.minutes} min`))) : null;
  const value = h('p', { class: 'tool-value', role: 'timer' });
  const prompt = h('p', { class: 'tool-prompt' });
  const hint = h('p', {});
  const said = h('div', { role: 'status' }, prompt, hint);
  const main = h('button', { class: 'btn btn-primary' });
  const skip = h('button', { class: 'btn', onClick: () => move(steps.slice(0, timerAt(steps, elapsed()).step + 1).reduce((n, s) => n + s.minutes * MINUTE, 0)) }, 'Skip');

  function move(to) {
    before = to;
    if (since !== null) since = Date.now();
    paint();
  }
  function run(on) {
    before = elapsed();
    since = on ? Date.now() : null;
    clearInterval(ticking);
    if (on) ticking = setInterval(() => (box.isConnected ? paint() : clearInterval(ticking)), 250);
    paint();
  }
  main.addEventListener('click', () => {
    if (timerAt(steps, elapsed()).done) { before = 0; since = null; paint(); } else run(since === null);
  });

  function paint() {
    const { step, left, done } = timerAt(steps, elapsed());
    if (done && since !== null) { clearInterval(ticking); before = elapsed(); since = null; }
    value.textContent = clockText(left);
    main.textContent = done ? 'Start again' : since !== null ? 'Pause' : elapsed() ? 'Go on' : 'Start';
    skip.hidden = done;
    // Said once per step, not at every tick.
    const now = done ? 'done' : String(step);
    if (now === shown) return;
    shown = now;
    prompt.textContent = done ? 'All done' : steps[step].label;
    hint.textContent = done ? 'Take a moment before the next thing.' : steps[step].hint;
    list?.childNodes.forEach((li, i) => li.classList.toggle('past', done || i < step));
  }
  const box = h('div', { class: 'tool-body' }, list, value, said, h('div', { class: 'card-actions' }, main, skip),
    h('p', { class: 'muted small' }, "Keep Lexi open on this page. It can't ring, so look at it now and then. If your phone locks, the time stays right."));
  paint();
  return box;
}
