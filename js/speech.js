// Text-to-speech with the phone's built-in voices. Works offline on iOS.
export function speak(text, voice = 'us') {
  const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
  if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return false;
  const lang = voice === 'gb' ? 'en-GB' : 'en-US';
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = 0.9;
  const voices = synth.getVoices ? synth.getVoices() : [];
  const match = voices.find((v) => v.lang === lang) || voices.find((v) => v.lang && v.lang.startsWith('en'));
  if (match) u.voice = match;
  synth.cancel();
  synth.speak(u);
  return true;
}
