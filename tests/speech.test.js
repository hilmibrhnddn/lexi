import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickVoice } from '../js/speech.js';

const v = (name, lang, extra = {}) => ({ name, lang, default: false, localService: true, voiceURI: `com.apple.voice.${name}`, ...extra });

test('pickVoice skips novelty voices that come first in the list', () => {
  const voices = [v('Albert', 'en-US'), v('Bad News', 'en-US'), v('Bubbles', 'en-US'), v('Zarvox', 'en-US'), v('Samantha', 'en-US')];
  assert.equal(pickVoice(voices, 'en-US').name, 'Samantha');
});

test('pickVoice prefers the default voice for the language', () => {
  const voices = [v('Aaron', 'en-US'), v('Nicky', 'en-US', { default: true }), v('Daniel', 'en-GB')];
  assert.equal(pickVoice(voices, 'en-US').name, 'Nicky');
  assert.equal(pickVoice(voices, 'en-GB').name, 'Daniel');
});

test('pickVoice accepts en_GB style language tags', () => {
  assert.equal(pickVoice([v('Kate', 'en_GB')], 'en-GB').name, 'Kate');
});

test('pickVoice returns null when only novelty or other-language voices exist', () => {
  assert.equal(pickVoice([v('Albert', 'en-US'), v('Thomas', 'fr-FR')], 'en-US'), null);
  assert.equal(pickVoice([], 'en-US'), null);
});
