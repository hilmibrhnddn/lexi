// Plays a book's recording and says which idea and sentence is being read. Knows nothing about the screen.

// Files are cut into short frames, so a jump can land a moment early. This keeps it in the right sentence.
const SLACK = 0.05;

/**
 * audio: an <audio> element, kept for the whole app (iPhone lets it play on only after a tap).
 * onFinish(ideaId) runs only when playback itself passes the end of an idea, never for a jump.
 */
export function createPlayer({ audio, onIdea = () => {}, onSentence = () => {}, onFinish = () => {}, onState = () => {} }) {
  let ideas = [];
  let file = '';
  let cur = -1;
  let sentence = -1;
  let jumped = false;
  let pending = null; // where to start once the file's length is known
  let state = { playing: false, waiting: false, error: false };

  const lastStart = (starts, t) => starts.findLastIndex((s) => s <= t + SLACK);

  function setState(patch) {
    const next = { ...state, ...patch };
    if (Object.keys(next).every((k) => next[k] === state[k])) return;
    state = next;
    onState(state);
  }

  function moveTo(i) {
    if (i === cur) return;
    cur = i;
    sentence = -1;
    onIdea(ideas[i].id);
  }

  function follow() {
    if (pending !== null || cur < 0) return;
    const t = audio.currentTime;
    const at = Math.max(0, lastStart(ideas.map((i) => i.start), t));
    if (jumped) moveTo(at);
    jumped = false;
    // The phone may sleep through several ideas; each one was still heard.
    while (cur < at) {
      onFinish(ideas[cur].id);
      moveTo(cur + 1);
    }
    const s = lastStart(ideas[cur].at, t);
    if (s !== sentence) {
      sentence = s;
      if (s >= 0) onSentence(ideas[cur].id, s);
    }
  }

  function seek(t) {
    jumped = true;
    if (audio.readyState < 1) { pending = t; return; }
    pending = null;
    audio.currentTime = t;
  }

  function start() {
    if (state.error) {
      // Ask for the file again and carry on from the same place.
      const place = pending ?? ideas[cur].at[sentence] ?? ideas[cur].start;
      audio.load();
      seek(place);
    }
    setState({ error: false });
    // A refused play (NotAllowedError) or a quick pause (AbortError) is not a broken file; that has its own event.
    audio.play().catch(() => {}).finally(sync);
    sync();
  }

  function sync() { setState({ playing: !audio.paused, ...(audio.paused ? { waiting: false } : {}) }); }

  audio.addEventListener('timeupdate', follow);
  audio.addEventListener('seeking', () => { jumped = true; });
  audio.addEventListener('loadedmetadata', () => { if (pending !== null) seek(pending); });
  audio.addEventListener('play', sync);
  audio.addEventListener('pause', sync);
  audio.addEventListener('waiting', () => setState({ waiting: !audio.paused }));
  audio.addEventListener('playing', () => setState({ waiting: false }));
  audio.addEventListener('ended', () => {
    if (cur < 0) return;
    follow();
    setState({ playing: false, waiting: false });
    onFinish(ideas[cur].id);
  });
  audio.addEventListener('error', () => {
    if (!file) return;
    audio.pause();
    setState({ playing: false, waiting: false, error: true });
  });

  return {
    /** book: { ideas: [{ id }], audio: { file, ideas: { id: { start, at } } } } */
    load(book) {
      if (file === book.audio.file) return;
      ideas = book.ideas.map(({ id }) => ({ id, ...book.audio.ideas[id] }));
      cur = sentence = -1;
      file = book.audio.file;
      setState({ playing: false, waiting: false, error: false });
      audio.src = file;
    },
    /** Without a sentence, the idea starts with its title. */
    play(ideaId, from = -1) {
      const i = ideas.findIndex((x) => x.id === ideaId);
      if (i < 0) return;
      moveTo(i);
      sentence = from;
      seek((ideas[i].at[from] ?? ideas[i].start) + SLACK / 2);
      if (from >= 0) onSentence(ideaId, from);
      start();
    },
    toggle() {
      if (cur < 0) return;
      if (audio.paused) start();
      else { audio.pause(); sync(); }
    },
    skip(by) {
      const i = Math.max(0, cur + by);
      if (cur >= 0 && i < ideas.length) this.play(ideas[i].id);
    },
    setSpeed(x) { audio.playbackRate = audio.defaultPlaybackRate = x; },
    stop() {
      file = '';
      cur = sentence = -1;
      pending = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      setState({ playing: false, waiting: false, error: false });
    },
  };
}
