# Lexi "How to use it" sentences (short design)

Status: approved by the user on 2026-12-21 ("Yes can proceed").

## Intent

The user wants every word to come with sentences that show how it is used.
Lexi's word pages already show the dictionary's examples (from Open English
WordNet), but many are fragments ("brittle bones", "its adoption by
society"), 86 of the 2,100 words have none, and about half have only one.
The widget and Fill-the-Gap use the same examples. The user wants complete,
natural sentences that make the meaning clear from context. This ships
before the Facts work.

## Approaches

1. **New sentences written for Lexi (chosen).** Two original sentences per
   word for its main meaning, every word covered, each batch checked by a
   second reviewer for meaning and grammar. Original text: nothing to
   license or credit.
2. Sentences from a published collection (Tatoeba). Real sentences, but
   uneven quality, likely missing many harder words, and its site would
   need allowing.

## Design

- **Word pages** (Today and every word page): a new "How to use it" section
  with the two sentences, the word in bold. The dictionary examples stay
  where they are.
- **Sentences**: 8 to 25 words each, everyday situations, the word used in
  its main (first) meaning, different forms of the word where natural
  ("billowed", "billowing").
- **Widget**: the medium and large widgets show the first sentence in place
  of the dictionary example; tapping the widget shows both sentences.
- **Fill-the-Gap** uses these sentences, so its questions are complete
  sentences.

## Builder's calls

- Sentences are authored in `content/usage/` in six batches of 350 words and
  merged into `data/words.json` as `use: [s1, s2]` by a Node tool, so the
  app and the widget keep loading one file. Only checked sentences ship.
- Each sentence contains the word exactly once (so Fill-the-Gap never shows
  the answer elsewhere in the sentence) in a form Lexi's word matcher
  recognises, and differs from the dictionary examples.
- Rebuilding the word list with `build_words.py` must be followed by the
  merge; a test fails if any word lacks its sentences.
