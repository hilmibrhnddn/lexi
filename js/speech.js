// Text-to-speech with the phone's built-in voices. Works offline on iOS.

// Apple's joke voices, which are listed as ordinary en-US voices.
const NOVELTY = new Set(['albert', 'bad news', 'bahh', 'bells', 'boing', 'bubbles', 'cellos', 'deranged',
  'good news', 'hysterical', 'jester', 'organ', 'pipe organ', 'superstar', 'trinoids', 'whisper', 'wobble',
  'zarvox', 'fred', 'junior', 'ralph', 'kathy', 'princess', 'grandma', 'grandpa', 'rocko', 'eddy', 'flo',
  'reed', 'sandy', 'shelley']);

const norm = (lang) => String(lang || '').replace('_', '-').toLowerCase();
const baseName = (name) => String(name || '').replace(/\s*\(.*\)$/, '').trim().toLowerCase();

// The best ordinary voice for `lang`, or null to let the phone pick by language.
export function pickVoice(voices, lang) {
  const usable = voices.filter((v) => norm(v.lang) === norm(lang) && !NOVELTY.has(baseName(v.name)));
  return usable.find((v) => v.default) || usable.find((v) => v.localService) || usable[0] || null;
}

export function speak(text, voice = 'us') {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return false;
  const lang = voice === 'gb' ? 'en-GB' : 'en-US';
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = 0.9;
  const match = pickVoice(synth.getVoices ? synth.getVoices() : [], lang);
  if (match) u.voice = match;
  synth.cancel();
  synth.speak(u);
  return true;
}
