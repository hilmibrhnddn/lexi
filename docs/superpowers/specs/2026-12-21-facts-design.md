# Lexi Facts — general knowledge alongside words (design)

Status: draft for the user's approval.

## Intent

Lexi (a personal word-of-the-day web app for the user's iPhone, live at
https://hilmibrhnddn.github.io/lexi/) teaches vocabulary. The user also wants it
to build their general knowledge: a section where they can read a fact of the
day and keep scrolling through more facts from history, philosophy, science,
psychology, economics, arts and geography. Their example: a card titled
"Maslow's hierarchy of needs"; tapping it explains what it is in a few details.

The user doubts Wikipedia as a source and asked for published sources instead.
Facts are therefore written in plain language from specific sections of
published, expert-written, openly licensed textbooks, and every fact names its
book, chapter and section with a link to read the original.

The app is shared with friends by link, so everything below must work for
anyone who installs it, with their own data on their own phone.

## Goals

- **Facts tab** (a new fifth tab): fact of the day at the top, then a list of
  other facts that keeps going as you scroll ("as many as I like").
  - Subject filter: All, History, Philosophy, Science, Psychology, Economics,
    Arts, Geography, plus Saved.
  - Each list card: subject, title, one-line hook.
- **Fact page** (tap a card): readable in at most 2 minutes (at most 400 words
  of body text), with these parts:
  - title, subject and hook
  - "What it is": a short plain explanation
  - "Key points": 3 to 5 bullet points
  - "Example": a concrete everyday or historical example
  - "Did you know?": one surprising detail from the source
  - Source: book title, chapter and section, publisher, licence, and a
    "Read the original section" link (opens in Safari; needs internet)
  - Save button (like saving a word)
- **Fact of the day**: the same fact for everyone on a given day, chosen from
  the date like the word of the day, so the app and the widget agree.
- **Fact widget**: a new Scriptable widget, separate from the word widget,
  showing the fact of the day (title and hook) in the same sizes as the word
  widget: small, medium, large Home Screen; rectangular, inline, circular Lock
  Screen. Tapping it shows the full fact inside Scriptable.
- **Trivia** game in Practice: 10 multiple-choice questions about facts; after
  each answer, show the right answer with a "Read the fact" link; keep a best
  score.
- **Progress**: show "Facts read" next to the word stats.
- About 350 facts: 50 per subject. Acceptance floor: 40 per subject (280).
- Release: the app changes ship with every subject that has reached its
  floor. If Arts or Geography is held up by its source (see Sources), the
  rest ships and the user is told; that subject follows when written.
  *(Builder's call.)*

## Non-goals

- Facts fetched from the internet while the app runs. Like the words, all facts
  ship inside the app and work offline (the "Read the original" link is the
  only thing that needs internet).
- Facts in the daily word quiz (it stays word-only), and facts in the daily
  reminder notification (the word reminder stays as it is).
- Pictures. Facts are text only in this version: textbook and artwork images
  carry many different licences, and checking each one is a separate job.
  Arts facts are written to make sense without the picture.
- Facts the user writes themselves; levels or difficulty for facts.

## Anti-goals (would make this a failure even if it works)

- A fact that is wrong, or that says something its cited section doesn't
  support.
- Facts that read like a textbook: dry, long, full of jargon.
- Numbers that go stale presented as current (population, prices, records).
  Prefer ideas, events, people, places and works; when a number is needed,
  give its year as the source states it.
- Breaking or slowing anything that works today: words, widget, reminders,
  offline use, saved data, backups.
- Any tracking, accounts, ads or limits.

## Constraints (inherited from Lexi)

- Static site on GitHub Pages under `/lexi/`; no build step for the app; all
  URLs relative; no runtime requests except same-origin files.
- iOS Safari Home Screen web app (iOS 16.4+, target iOS 26); touch targets at
  least 44px; safe areas; light, dark and auto themes; 5 accent colours.
- All personal data in `localStorage` key `lexi:v1`; old saved data must load
  without loss (new fields get defaults; bad values are repaired, as
  `normalizeState` does today). Backups export and import the new fields.
- Offline: every new file goes in `sw.js` `ASSETS`, and `VERSION` is bumped
  (the test in `tests/sw-assets.test.js` enforces both).
- Widget scripts are built by the app from a template plus `js/daily.js`
  (import-free, so it can be embedded), exactly as the word widget is.
- Tests: Node `node:test` unit tests, Playwright e2e on an emulated iPhone 13,
  Python `unittest` for pipeline code. New behaviour is test-first.

## Sources (all checked 2026-12-21)

| Subject | Source | Publisher | Licence |
|---|---|---|---|
| Psychology | Psychology 2e | OpenStax, Rice University | CC BY-NC-SA 4.0 |
| Economics | Principles of Economics 3e | OpenStax | CC BY-NC-SA 4.0 |
| Philosophy | Introduction to Philosophy 2e | OpenStax | CC BY-NC-SA 4.0 |
| History | World History Vol. 1 (to 1500) and Vol. 2 (from 1400) | OpenStax | CC BY-NC-SA 4.0 |
| Science | Biology 2e, Chemistry 2e, College Physics 2e, Astronomy 2e | OpenStax | CC BY-NC-SA 4.0 |
| Arts | Smarthistory (smarthistory.org), art-history essays reviewed by art historians | Smarthistory | CC BY-NC-SA 4.0 |
| Geography | World Regional Geography: People, Places and Globalization | University of Minnesota Libraries | CC BY-NC-SA |

- OpenStax book sources are on GitHub (`openstax/osbooks-psychology`,
  `osbooks-principles-economics-bundle`, `osbooks-introduction-philosophy`,
  `osbooks-world-history`, `osbooks-biology-bundle`, `osbooks-chemistry-bundle`,
  `osbooks-college-physics-bundle`, `osbooks-astronomy`): a `collections/*.xml`
  outline (chapters, then sections as module ids) and `modules/<id>/index.cnxml`
  per section. A sparse, blob-filtered clone of `collections` and `modules`
  is about 5 MB per book and reachable from the build environment. The
  licence in each collection file is CC BY-NC-SA 4.0.
- Smarthistory (`smarthistory.org`) and the geography book
  (`open.lib.umn.edu/worldgeography/`) are web pages, and `openstax.org` hosts
  the pages the "Read the original section" links point to. All three are
  blocked in the build environment today; they are added to the "lexi" cloud
  environment's allowed hosts in one request, which the user approves on a
  card, so the facts can be written from the pages and every link checked.
- If a host stays blocked or isn't approved, that subject waits. No other
  source is substituted without asking the user. *(Builder's call.)*
- `data/facts.json` as a whole is CC BY-NC-SA 4.0 (all sources share it).
  This means the facts can be shared freely but not sold, which fits a
  personal app shared free with friends. Settings → About credits each source
  and its licence, and states that Lexi's facts are adapted from them.

## Approaches considered (how the facts are written)

1. **Written from a textbook section (chosen by the user).** Each fact is
   written in plain language from one specific section and checked against
   that section's text; the page cites the section and links to it.
   Readable, consistent length, checkable.
2. Quote the textbooks directly. Most faithful, but long, dry and uneven;
   doesn't read like a fact of the day.
3. Write from general knowledge and only link to an encyclopedia
   (Britannica). Fastest, but no fact can be checked against a source in the
   build environment; weakest on trust, which is what the user asked about.

Where the facts show (decided in conversation): a new tab with a scrolling
list, not a card on Today; Today stays the word screen.

## How the facts are made

- **Pick topics**: for each subject, choose sections that hold a "fact-shaped"
  idea: a named concept, theory, event, person, place, work or discovery that
  stands on its own (Maslow's hierarchy of needs, opportunity cost, the Silk
  Roads, the Mona Lisa, plate tectonics, the Allegory of the Cave). Spread
  across each book's chapters. A section may give more than one fact when it
  has distinct sub-headings (the Allegory of the Cave is a sub-heading inside
  OpenStax Philosophy's "Substance" section); each fact cites its section and
  sub-heading, and no two facts share the same sub-heading. Sections about
  study skills (reading or writing philosophy, evaluating sources) are skipped.
  *(Builder's call, made at the builder check: with one fact per section,
  Philosophy has only about 45 usable sections.)*
- **Write**: each fact follows the fact page structure above, in plain English
  for an adult learner (the user is learning English vocabulary, so avoid
  jargon and explain any technical term). Body at most 400 words. Facts are
  original wording, not copied sentences (short quotations of a name or term
  are fine).
- **Check**: a second, separate pass compares every fact with its section text
  and flags anything the section doesn't support. Flagged facts are fixed or
  dropped. The check result is recorded per fact (`checked: true`).
- **Trivia**: each fact gets 2 multiple-choice questions, each with 4 options
  (one right) and answerable from the fact page.
- **Store**: facts are kept per subject in source files under `data/facts/`
  and combined into `data/facts.json` by a script that validates them
  (structure, lengths, unique ids and titles, every fact checked and cited,
  questions valid). The app loads only `data/facts.json`.

Fact record (shape the app relies on; field names left to the builder):
id, subject, title, hook, body parts (what it is, key points, example, did you
know), source (book, chapter, section, publisher, licence, URL), 2 questions.

Source links: OpenStax section pages live at
`https://openstax.org/books/<book-slug>/pages/<page-slug>`; the builder works
out the slug from the book outline and checks a sample by hand. Smarthistory
and the geography book use their page URLs.

## How it fits into the app

- **Tab bar**: Today, Facts, Practice, My Words, Progress (five tabs, each at
  least 44px tall, about 78px wide on an iPhone).
- **List order**: fact of the day first, then all other facts of the chosen
  subject. Unread facts come first, in an order shuffled once per day; read
  facts follow. The list renders in batches as you scroll, so it stays fast.
  A small tick marks facts you've read.
- **Reading**: opening a fact page marks it read (with the date).
- **State**: new saved facts, read facts, and the Trivia best score; included
  in backups; old saved data upgrades with empty defaults.
- **Settings**: a "Set up fact widget" page next to the word widget page, with
  the same steps and a Copy button for the fact script. About lists the fact
  sources.
- **Practice**: a Trivia card among the games.

## Left to the builder

- File and module names, data field names, how the fact list scrolls and
  batches, the fact widget's exact layout per size, and how the fact widget
  script shares code with the word widget script.
- How the fact pipeline is split between scripts and authored files.
- The exact wording of screens, as long as it matches Lexi's existing style.
