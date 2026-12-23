import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPlayer } from '../js/player.js';

const BOOK = {
  id: 'b', ideas: [{ id: 'one' }, { id: 'two' }, { id: 'three' }],
  audio: { file: 'audio/b-00000000.m4a', sec: 30, ideas: { one: { start: 0, at: [1, 4, 7] }, two: { start: 10, at: [11, 15] }, three: { start: 20, at: [21, 25] } } },
};

/** Stands in for an <audio> element: `at(t)` is playback reaching t, setting currentTime is a jump. */
class FakeAudio extends EventTarget {
  constructor({ ready = 4 } = {}) { super(); Object.assign(this, { paused: true, readyState: ready, playbackRate: 1, defaultPlaybackRate: 1, src: '', loads: 0, t: 0, refuse: null }); }
  get currentTime() { return this.t; }
  set currentTime(v) { this.t = v; this.say('seeking'); }
  say(type) { this.dispatchEvent(new Event(type)); }
  at(t) { this.t = t; this.say('timeupdate'); }
  play() { if (this.refuse) return Promise.reject(this.refuse); this.paused = false; this.say('play'); return Promise.resolve(); }
  pause() { if (!this.paused) { this.paused = true; this.say('pause'); } }
  load() { this.loads += 1; this.t = 0; }
  removeAttribute() { this.src = ''; }
}

function setup(options) {
  const audio = new FakeAudio(options);
  const log = [];
  const states = [];
  const player = createPlayer({
    audio,
    onIdea: (id) => log.push(id), onSentence: (id, i) => log.push(`${id}:${i}`), onFinish: (id) => log.push(`done ${id}`),
    onState: (s) => states.push(s),
  });
  player.load(BOOK);
  return { audio, player, log, states, last: () => states.at(-1), take: () => log.splice(0) };
}

test('the sentence follows the time, and the title has none', () => {
  const { audio, player, take } = setup();
  player.play('one');
  assert.ok(audio.src.endsWith('audio/b-00000000.m4a'));
  assert.deepEqual(take(), ['one'], 'an idea starts with its title');
  for (const t of [0.5, 1.1, 2, 4.1, 5, 7.2]) audio.at(t);
  assert.deepEqual(take(), ['one:0', 'one:1', 'one:2']);
});

test('playing into the next idea finishes the last one, once', () => {
  const { audio, player, take } = setup();
  player.play('one');
  audio.at(8); take();
  for (const t of [9.9, 10.1, 10.4, 11.2]) audio.at(t);
  assert.deepEqual(take(), ['done one', 'two', 'two:0']);
});

test('ideas passed while the phone was asleep are all finished', () => {
  const { audio, player, take } = setup();
  player.play('one');
  audio.at(8); take();
  audio.at(22);
  assert.deepEqual(take(), ['done one', 'two', 'done two', 'three', 'three:0']);
});

test('jumping finishes nothing, whoever does it', () => {
  const { audio, player, take } = setup();
  player.play('one'); audio.at(2); take();
  player.play('two', 1);
  assert.ok(audio.currentTime >= 15 && audio.currentTime < 15.1);
  audio.at(15.1);
  assert.deepEqual(take(), ['two', 'two:1']);
  player.skip(1); audio.at(20.1);
  player.skip(-1); audio.at(10.1);
  audio.currentTime = 21.5; audio.at(21.5);
  assert.deepEqual(take().filter((x) => x.startsWith('done')), []);
});

test('skipping stops at the ends of the book', () => {
  const { player, take } = setup();
  player.play('one'); take();
  player.skip(-1);
  assert.deepEqual(take().filter((x) => !x.includes(':')), []);
  player.play('three'); take();
  player.skip(1);
  assert.deepEqual(take(), []);
});

test('reaching the end finishes the last idea and stops', () => {
  const { audio, player, take, last } = setup();
  player.play('three'); audio.at(29); take();
  audio.t = 30; audio.paused = true; audio.say('ended');
  assert.deepEqual(take(), ['done three']);
  assert.equal(last().playing, false);
});

test('two quick taps end where they started', async () => {
  const { audio, player, last } = setup();
  player.play('one');
  player.toggle(); player.toggle();
  await new Promise((r) => setTimeout(r));
  assert.equal(audio.paused, false);
  assert.deepEqual(last(), { playing: true, waiting: false, error: false });
  player.toggle();
  assert.equal(last().playing, false);
});

test('the sound starts in the right place even before its length is known', () => {
  const { audio, player, take } = setup({ ready: 0 });
  player.play('two', 1); take();
  assert.equal(audio.paused, false, 'play is asked for at once, while the tap still counts');
  audio.at(0);
  assert.deepEqual(take(), [], 'nothing is reported from the wrong place');
  audio.readyState = 1; audio.say('loadedmetadata');
  assert.ok(audio.currentTime >= 15);
  audio.at(15.2);
  assert.deepEqual(take(), []);
});

test('a file that will not load is reported, and Play tries again from the same place', () => {
  const { audio, player, last } = setup();
  player.play('two', 1);
  audio.error = { code: 4 }; audio.say('error');
  assert.deepEqual(last(), { playing: false, waiting: false, error: true });
  assert.equal(audio.paused, true);
  audio.error = null; audio.loads = 0; audio.t = 0;
  player.toggle();
  assert.equal(audio.loads, 1);
  assert.ok(audio.currentTime >= 15);
  assert.deepEqual(last(), { playing: true, waiting: false, error: false });
});

test('a play the phone refuses leaves it paused without an error', async () => {
  const { audio, player, states } = setup();
  audio.refuse = Object.assign(new Error('no'), { name: 'NotAllowedError' });
  player.play('one');
  await new Promise((r) => setTimeout(r));
  assert.equal(states.some((s) => s.playing || s.error), false);
});

test('waiting for the internet is reported until sound comes back', () => {
  const { audio, player, last } = setup();
  player.play('one');
  audio.say('waiting'); assert.equal(last().waiting, true);
  audio.say('playing'); assert.equal(last().waiting, false);
});

test('the speed stays when another book is loaded, and stop lets go of the file', () => {
  const { audio, player, last } = setup();
  player.setSpeed(1.2);
  assert.deepEqual([audio.playbackRate, audio.defaultPlaybackRate], [1.2, 1.2]);
  player.play('one');
  player.stop();
  assert.equal(audio.paused, true);
  assert.equal(audio.src, '');
  assert.equal(last().playing, false);
});
