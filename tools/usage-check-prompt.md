# Writing and checking example sentences

These are the rules every "How to use it" sentence in `content/usage/` was written and checked against. Lexi is a word-of-the-day app for adult English learners. Each entry gives a word, its part of speech, its first meaning, the dictionary examples and two new sentences. `node tools/usage.mjs list <batch>` prints the entries; `node tools/usage.mjs packet <batch>` writes the packet a checker reads.

## Enforced by `npm run usage`

8 to 25 words; starts with a capital letter, digit or opening quote; ends with `.`, `!` or `?` (optionally a closing quote); contains the word exactly once in a form `wordRegex` (`js/quiz.js`) matches, and nowhere inside another word; the two sentences differ; neither copies a dictionary example.

## Checked by an independent checker

1. **The given first meaning and part of speech**, strictly, even when the word has a more common other meaning. Read the definition literally.
2. **Natural and logical:** idiomatic English a native speaker would write, in a situation that makes sense.
3. **Meaning guessable** from the context.
4. **Nothing sensitive:** nothing offensive, about political parties, violence, self-harm, or with an uncomfortable undertone; no national or ethnic stereotypes. When the meaning itself is sensitive, stay neutral, calm and non-graphic.
5. **Not close to a dictionary example**, in its words or its frame. The only exception is a fixed phrase that is the word's only natural use.
6. **The two sentences differ in situation and structure.** Judge each pair side by side; a rewrite of one sentence must still pass as a pair.
7. **American spelling and usage.**

Rare or archaic first meanings are kept: the sentence should be as natural as the meaning allows.

## The check

The writer drafts a batch with `"checked": false`. A checker who did not write it reads the packet and lists each failing entry under its word id: the sentence (1 or 2), the rule, the problem and a suggested fix that itself passes as a pair. The writer fixes the flagged entries, a checker re-checks only those, and the loop repeats until none fail. Only then is `"checked"` set to `true` and `npm run usage` run.
