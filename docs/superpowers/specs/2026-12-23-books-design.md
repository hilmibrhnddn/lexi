# Lexi Books: the main ideas of popular books in about 15 minutes (design)

Status: approved by the user on 2026-12-23.

## Intent

Lexi (a personal vocabulary and general-knowledge web app for the user's iPhone,
live at https://hilmibrhnddn.github.io/lexi/) gets a third kind of content: short
summaries of well-known self-help books, to read or listen to in 12 to 15 minutes.
The user likes what Blinkist offers but not its subscription, and wants the same
habit inside Lexi, free, for personal use. They asked for book covers, for reading
to be interactive and interesting, and for the section to feel like part of Lexi.

The app is shared with friends by link and the repository is public, so everything
here must be fit for anyone to see and must work for anyone who installs it.

## What the user decided

1. Start with 15 books.
2. Covers are drawn for Lexi, not the published covers.
3. Listening uses voice A, the narrator of the teaser.
4. Natural English, with harder words tappable.
5. All three interactive parts: "Try it" tools, a quick question after each idea,
   and a small action plan at the end.
6. Progress moves out of the tab bar and opens from the flame at the top.
7. A daily reading goal of 15 minutes now; a book widget later.

## The 15 books

| Shelf | Books |
|---|---|
| Habits and time | Atomic Habits (James Clear), The 5AM Club (Robin Sharma), The 7 Habits of Highly Effective People (Stephen R. Covey), Deep Work (Cal Newport) |
| Money | Rich Dad Poor Dad (Robert T. Kiyosaki), The Psychology of Money (Morgan Housel), Think and Grow Rich (Napoleon Hill) |
| People | How to Win Friends and Influence People (Dale Carnegie), The Let Them Theory (Mel Robbins), Start with Why (Simon Sinek) |
| Mind and meaning | The Subtle Art of Not Giving a F*ck (Mark Manson), Ikigai (Héctor García and Francesc Miralles), Mindset (Carol S. Dweck), The Four Agreements (Don Miguel Ruiz), Man's Search for Meaning (Viktor E. Frankl) |

The first ten were listed in the conversation. The last five (The Let Them Theory,
Start with Why, Mindset, The Four Agreements, Man's Search for Meaning) are the
builder's pick. Open Library reader counts supported three of them; it stopped
answering before the rest could be checked. The Power of Habit also scored high but
overlaps with Atomic Habits. *(Builder's call; the user can swap any.)*

## Goals

**Books tab** (second in the bar: Today, Books, Facts, Practice, Saved)
- Top: the book being read, with cover, idea reached, minutes left and Continue.
  With no book started, a suggested book instead.
- Today's goal: "6 of 15 min today".
- Then one row of covers per shelf, scrolling sideways. A finished book has a tick.

**Book page**
- Cover, title, author, year, one-sentence promise, Read (with minutes), Listen, Save.
- "Save audio for offline (about 5 MB)", and "Remove audio" once saved.
- The list of ideas, each with a tick when read; tapping one opens it.
- "Worth knowing": what critics or researchers dispute, in two to four sentences.
- A line saying this is Lexi's own summary, not the author's words, and a link to the
  author's or publisher's page for the full book.
- After finishing: the action plan and the reader's own "Try it" answers.

**Reader** (full screen, no tab bar)
- One idea per page, 6 to 10 ideas per book, 200 to 320 words each, with a bar showing
  the position. Back and Next idea at the bottom. It reopens where the reader stopped.
- Text size in three steps.
- Harder words have a dotted underline. Tapping one opens a small sheet with the
  meaning and a listen button; words in Lexi's own list can also be saved from there.
- Tapping a sentence offers Highlight and Listen from here. Highlights are kept.
- After each idea, one multiple-choice question with a one-line explanation. It can be
  skipped and is not scored.
- At least one "Try it" tool in every book.
- Last page: an action plan of three small steps to tick off.

**Listening**
- Voice A reads each idea; the sentence being read is softly marked.
- It carries on into the next idea. Speeds 0.8, 1 and 1.2.
- Play, pause and skip on the Lock Screen, with title and cover.
- Streams when online; plays offline once saved.

**The rest of Lexi**
- **Today:** under the word, one compact row with the suggested or current book.
- **Practice:** a Book quiz, 5 questions from ideas already read. Missed ideas come back
  sooner, on the same schedule words use.
- **Saved** (was My Words): Words, Facts, Books, Highlights. Words keeps its search and
  its Saved and History lists exactly as they are.
- **Progress:** opens from the flame, which is now always shown, even at 0, and from a
  row in Settings. Adds books finished, ideas read, and minutes against the goal.
- **Settings:** reading goal (Off, 5, 10, 15, 20, 30 minutes; 15 by default).

## The "Try it" tools

Five reusable kinds, so a new book needs content and not new code:

| Kind | What it does | Used by |
|---|---|---|
| Slider | Drag a number and see the result grow | Atomic Habits (1% a day), The Psychology of Money (saving over years) |
| Sorter | Put each card in the right group | Rich Dad Poor Dad (asset or liability), The Let Them Theory (mine or theirs to control), Mindset (fixed or growth), The 7 Habits (urgent and important), The Subtle Art (worth caring about or not) |
| Fill-in | Finish a sentence or a few boxes about yourself | Think and Grow Rich, Start with Why, Ikigai, Man's Search for Meaning |
| Timer | A guided block of time | The 5AM Club (20/20/20), Deep Work (one focus block) |
| Better reply | Choose the wiser answer in a short scene | How to Win Friends, The Four Agreements |

What the reader types stays on their phone and in their own backup file.

## Non-goals

- Blinkist's text, audio, artwork or screen layouts, in any form.
- A large library, podcasts, sharing spaces, recommendations that learn from use.
- A book widget or a book reminder (later).
- Summaries made while the app runs, accounts, or anything needing a server.

## Anti-goals (would make this a failure even if it works)

- A summary that says something the book does not say, or an invented quote, study or
  number.
- A summary so close to the book that it copies its wording or its order of stories.
- Text that sounds generated: hype, filler, the same shape on every page.
- Any loss of saved words, facts, streak or settings. Any slowdown when Lexi opens.

## Approaches considered

**Where the summaries come from**
1. **Written for Lexi, in its own words, from knowledge of each book, then checked
   against public pages (chosen).** The full books are not available to the builder,
   and the app says plainly that these are Lexi's own summaries.
2. Copy Blinkist or another service. Ruled out: that text belongs to them.
3. Use only books old enough to be free to copy. The full text could be read, but almost
   none of the books the user named qualify.

**How the content is delivered**
1. **One small list file plus one file per book, kept on the phone; audio fetched only
   when wanted (chosen).** Lexi opens as fast as today, and reading works offline.
2. Everything in one file, audio included. About 80 MB on first open: too heavy.
3. The iPhone's own voice. No download, but the user chose voice A.

**How it is built up**
1. **The whole feature with Atomic Habits first, then the other 14 (chosen).** The user
   reads and hears one finished book on their own phone before the rest are written.
2. All 15 at once. A change of tone or length would mean redoing 15 books.

## How each book is made

- **Choose** 6 to 10 ideas that carry the book, not a chapter-by-chapter retelling.
- **Write** in natural English for an adult learner. Explain each idea, then show it in
  an everyday example written for Lexi. Vary the shape of the pages. Do not retell the
  author's own stories at length. At most one short quotation per book (25 words), and
  only when its exact wording is confirmed.
- **Gloss** up to four harder words per idea. Words in Lexi's list use Lexi's meaning;
  others carry a short meaning written for that sentence.
- **Check** in a separate pass: every claim about what the book says is compared with
  public pages (the author's site, the publisher, published reviews, reference pages).
  A claim that cannot be supported is corrected or cut. Numbers name their source. The
  pages used are recorded with the book. If an author's site is blocked, the user gets
  one card asking for all the needed sites together.
- **Care:** Man's Search for Meaning covers the Holocaust and is written soberly. Money
  books are described as ideas, not financial advice. Known disputes appear under
  "Worth knowing", for example the doubts about Napoleon Hill's account of Andrew
  Carnegie.
- **Questions:** two per idea, one for the reader and a different one for the Book quiz,
  each with four options, one right, answerable from that page.
- **Record** in voice A at a calm pace (about 165 words a minute), one file per book,
  with the start time of each idea and sentence. *(Changed after approval from one file
  per idea: with the screen locked, an iPhone may stop between two files.)*
- **Draw** a cover from the book's central idea. It may share the mood of the published
  cover but not its artwork, layout or lettering. Title and author stay readable at
  118 px wide. Covers are saved as pictures or outlines so the lettering looks the same
  on every phone.

Measured on a sample: voice A at 48 kbps mono needs about 5.4 MB for 14 minutes, so 15
books come to about 80 MB, inside GitHub Pages' limits.

## Look and feel

The mock-up sent on 23 December is the reference: Lexi's paper background, serif
headings and accent colour. The covers are the only bright spot. Built with the
unslop-anything skill the user asked for, following its `editorial` guidance inside
Lexi's existing brand:

- Plain sentence-case headings on the new screens, no small capitals above titles.
- No card inside a card; space and thin rules separate sections.
- Motion only where it explains something, and none with Reduce Motion on.
- Text contrast at least 4.5:1 in light and dark; touch targets at least 44 px.
- Clear loading, offline and error messages that say what to do next.

The skill's checker found five small things in today's app. Four are fixed as part of
this work: a vague error title, two animation settings and one label's punctuation. The
fifth, the indigo accent, stays: it is Lexi's colour in the icon and the teaser. The
skill's full review runs on the new screens before release.

## Constraints (inherited from Lexi)

- Static site on GitHub Pages under `/lexi/`; no build step for the app; relative URLs;
  only same-origin requests while the app runs.
- iOS Safari Home Screen web app (iOS 16.4 or later); light, dark and auto; five accents.
- Personal data in `localStorage` key `lexi:v1`. Old data loads without loss, new fields
  get defaults, bad values are repaired, and backups include the new fields.
- The list and book files are optional at start: if they fail to load, the rest of Lexi
  still works and Books says why.
- Text and covers are in `sw.js` `ASSETS`. Audio is not: it lives in its own folder and
  its own cache, which must survive app updates. Today the service worker deletes every
  other cache whose name starts with `lexi-` and tries to store each response it
  fetches; audio must be kept out of both.
- iPhone audio asks for files in pieces, so saved audio has to be served that way.
- Tests: Node unit tests, Playwright on an emulated iPhone 13, Python `unittest` for
  tools. New behaviour is test-first. A validator checks every book file (structure,
  lengths, questions, glossary, sources, audio times).

## Rules that could be read two ways *(builder's calls)*

- **Minutes** count when an idea is finished, by reading (Next idea) or by hearing it to
  the end. Each idea adds its own reading time, once per day. There is no hidden timer.
- **Streak:** finishing an idea keeps the streak, like opening the word or the quiz.
- **Finished** means every idea is read. The question, tool and plan are optional.
- **Suggested book:** the same all day, chosen from the date among unfinished books. Once
  a book is started, Continue takes its place. When all are finished, one to re-read.
- **Addresses:** `#/words` and `#/progress` keep working, so nothing already saved breaks.
- **Later corrections:** a highlight keeps its own copy of the sentence, so it survives an
  edit to the summary. Audio file names carry a version, so corrected text never plays
  with old audio; a book saved for offline offers the new audio.
- **Facts' own Saved filter** stays where it is. The Saved tab shows the same saved facts.

## Release

1. The feature with Atomic Habits complete, including audio, tried by the user on their
   phone. Publishing waits for their yes.
2. The other 14 books, checked, recorded and published, again with their yes.

Only a real iPhone can show whether audio continues with the screen locked, whether the
Lock Screen buttons work, and how voice A sounds over a whole book. The user checks
these in step 1.

The tutorial video is on hold; when it resumes it should cover Books.

## Left to the builder

File and field names, how sentences and words are marked up, the exact layout of the
tools, how the audio cache answers requests, and wording that matches Lexi's style.
