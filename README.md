# Lexi

Lexi gives you a new English word every day, with its pronunciation, meaning,
examples, synonyms and origin. It also has a daily quiz that brings back words
you miss, three word games, and Home Screen and Lock Screen widgets.

The **Facts** tab has a fact of the day and a list you can scroll. Each fact is
a short page in plain English, and you can filter by subject or save facts you
like. The subjects are Psychology, Economics, Philosophy, History and Science.
Arts and Geography are planned, but skipped for now, because their free sources
block automatic downloads. In **Practice**, the **Trivia** game asks ten
questions about the facts.

Each word's page also has **How to use it**: two example sentences written
for Lexi, so you see the word in everyday use.

The **Books** tab has summaries of 15 popular self-help books, written for Lexi.
Each one takes 12 to 15 minutes and is split into 8 or 9 ideas.

| Shelf | Books |
|---|---|
| Habits and time | Atomic Habits, The 5AM Club, The 7 Habits of Highly Effective People, Deep Work |
| Money | Rich Dad Poor Dad, The Psychology of Money, Think and Grow Rich |
| People | How to Win Friends and Influence People, The Let Them Theory, Start with Why |
| Mind and meaning | The Subtle Art of Not Giving a F*ck, Ikigai, Mindset, The Four Agreements, Man's Search for Meaning |

- **Read** one idea per page. Tap an underlined word for its meaning, or tap a
  sentence to highlight it. **Aa** changes the text size.
- **Listen** instead: the sentence being read is marked, and the buttons on your
  Lock Screen work too. Books stream over the internet unless you tap
  **Save audio for offline** on the book's page (about 6 MB a book).
- **Try it** with the small tools inside some ideas, answer a quick question
  after each one, and take away three steps at the end.
- **Come back to it** with the Book quiz in **Practice**.

The daily reading goal is 15 minutes. Lexi counts the reading time of each idea
you finish.

**Saved** keeps your words, facts, books and highlights together. To see your
**Progress**, tap the flame at the top of the screen.

Everything is free and unlocked. There are no ads and no accounts, and nothing
is tracked.

## Install on iPhone

1. Open the Lexi link in **Safari**.
2. Tap the **Share** button.
3. Tap **Add to Home Screen**.
4. Make sure **Open as Web App** is turned on.
5. Tap **Add**.

Lexi now opens from your Home Screen like any other app, and it works offline
after the first time you open it.

Add Lexi to your Home Screen before you set it up. The Home Screen app keeps
its own data, separate from Safari, so anything you do in Safari first won't
carry over.

## Widget and reminders

iPhone doesn't let web apps add widgets, so Lexi uses the free
[Scriptable](https://apps.apple.com/app/scriptable/id1405459188) app for them.
In Lexi, open **Settings → Set up widget & reminder** and follow the steps there. You'll
copy one script into Scriptable, then add a Scriptable widget to your Home
Screen or Lock Screen. The widget shows the same word as the app, and the
script also sends your daily reminder.

If you change your level, topics or reminder time, copy the script again and
paste it over the old one.

### Fact widget

The fact of the day has its own widget. Open **Settings → Set up fact widget**
and follow the steps there. You'll copy a second script into Scriptable, name it
**Lexi Facts**, and add another widget to your Home Screen or Lock Screen. It
shows the same fact of the day as the app. Tap it to read the whole fact and
its source in Scriptable.

The widget needs internet the first time. After that it also works offline, and
it gets new facts within a day of an update. If you change your colour in Lexi,
copy the script again and paste it over the old one.

## Your data

Your saved words, facts, books and highlights, your history and your progress stay on your phone. They are never sent
anywhere. Before you change phones or clear Safari's data, use
**Settings → Export backup**, then **Import backup** on the new phone.

## Updating

Lexi updates itself. The next time you open it while online, it downloads the
new version in the background. The new version shows up the time after that.

The Home Screen icon is different: iPhone usually keeps the old one until you
add Lexi again. Deleting Lexi from the Home Screen can also delete your data, so
do it in this order:

1. In Lexi, go to **Settings → Export backup** and save the file.
2. Delete Lexi from your Home Screen, then add it again from Safari.
3. In the new Lexi, go to **Settings → Import backup** and choose the file.

---

## Developer notes

No build step: the site is plain HTML, CSS and JavaScript modules.

```sh
npm test            # unit tests (Node 22)
npm run test:e2e    # end-to-end tests (Playwright + Chromium)
npm run serve       # serve the site at http://127.0.0.1:8080/
```

**Bump `VERSION` in `sw.js` whenever any file changes.** Phones only download
new files when the version changes. `npm test` fails until you do, and its
message gives the new `VERSION` and the line to add at the end of `sw.js`. When
you add a file, add it to `ASSETS` in `sw.js` too; the same test checks that.

### Rebuilding the word list

```sh
python3 -m venv .venv
.venv/bin/pip install -r tools/requirements.txt
bash tools/fetch_sources.sh
.venv/bin/python -I tools/build_words.py
.venv/bin/python -I -m unittest discover -s tools/tests
```

This writes `data/words.json`: 700 words for each of the three levels.

### Example sentences

The "How to use it" sentences are written by hand in
`content/usage/<batch>.json`, one file per batch: `intermediate-1`,
`intermediate-2`, `advanced-1`, `advanced-2`, `expert-1` and `expert-2`. Each
file maps a word id to `{ "use": [sentence1, sentence2], "checked": false }`.

```sh
npm run usage                        # validate, merge, print coverage
node tools/usage.mjs list <batch>    # the words of a batch
node tools/usage.mjs packet <batch>  # the batch's sentences, for the checker
```

`npm run usage` validates every batch, merges only the entries with
`checked: true` into `data/words.json` as `use`, and prints coverage per batch.

To check a batch, an independent checker reads its packet against
`tools/usage-check-prompt.md`. Fix whatever it flags and check those entries
again. Only then set `checked` to `true`.

Run `npm run usage` after every `build_words.py` rebuild, which drops `use`;
the coverage test in `tests/usage-data.test.js` fails until you do. Any change
to `data/words.json` also changes the hash on the `sw.js` `// lexi-` line,
which `npm test` reports.

### Facts

Facts are written by hand in `content/facts/<subject>.json`, one file per
subject. `npm run facts` validates them and writes `data/facts.json`. Only facts
with `"checked": true` ship.

The textbook sources are OpenStax book repositories. This command clones them
into `.cache/sources/openstax/`:

```sh
bash tools/fetch_fact_sources.sh
```

To find and read a section (the Python tools use the `.venv` set up under
"Rebuilding the word list"):

```sh
.venv/bin/python -I tools/fact_sources.py list <repo> [<collection>]  # sections and links
.venv/bin/python -I tools/fact_sources.py show <repo> <module>        # one section's text
```

To check facts:

1. Build a packet of the unchecked facts and their sections. It is written to
   `.cache/check/`. `--part N/M` builds one part of a big subject.

   ```sh
   .venv/bin/python -I tools/fact_check_packet.py <subject> [--part N/M]
   ```

2. An independent checker (not the writer) reads the packet and follows
   `tools/fact-check-prompt.md`.
3. Fix the flagged facts and have them checked again, until none are flagged.
4. Check every source link:

   ```sh
   .venv/bin/python -I tools/check_fact_links.py <subject>
   ```

5. Set `checked` to `true`, then run `npm run facts`.

`tests/facts-data.test.js` lists the shipped subjects in `SHIPPED` and requires
at least 40 facts for each. Add a subject to that list when it ships.

### Books

Each summary is written by hand in `content/books/<id>.json`, and
`content/books/order.json` sets the order. `npm run books` validates them and
writes `data/books.json` plus one file per book in `data/books/`. Only books
with `"checked": true` ship.

To add a book:

1. Write it by following `tools/book-writing-guide.md`, and add its id to
   `order.json`.
2. Give it to an independent checker (not the writer) with
   `tools/book-check-prompt.md`. Fix what they flag and have it checked again,
   until nothing is flagged. Then set `checked` to `true`.
3. Draw its cover in `content/covers/<id>.svg` and run
   `node tools/build_covers.mjs <id>`. Covers are new drawings, not copies of
   the published ones.
4. Record it, as described below, and run `npm run books`.
5. Add `data/books/<id>.json` and `covers/<id>.png` to `ASSETS` in `sw.js`.
   Leave the audio out: it is too big to download before someone asks for it.

To record a book's audio, set up the voice once. It needs ffmpeg and two model
files from the [kokoro-onnx releases](https://github.com/thewh1teagle/kokoro-onnx/releases)
(tag `model-files-v1.0`): `kokoro-v1.0.onnx` and `voices-v1.0.bin`, both saved in
`.cache/voice/`.

```sh
python3 -m venv .cache/voice/venv
.cache/voice/venv/bin/pip install -r tools/voice-requirements.txt
```

Then record a book and build again:

```sh
.cache/voice/venv/bin/python tools/record_book.py <id>
npm run books
```

If the voice misreads a name, add it to `content/books/say.json` as
`"written": "spoken"`. Changing any spoken word makes the old recording out of
date, so `npm run books` leaves it out until you record again.

### Widget scripts

`widget/lexi-widget.js` and `widget/lexi-facts-widget.js` are templates. The
app's two widget pages fill them with your settings and the code of
`js/daily.js`, so the widgets and the app pick the same word and fact for each
day.

## Credits and licences

- Code: MIT.
- `data/words.json`: CC BY-SA 4.0, because it includes CC BY-SA material.
  It is built from:
  - [Open English WordNet](https://en-word.net/) 2024 (CC BY 4.0) for definitions,
    examples, synonyms and pronunciations.
  - [Etymological Wordnet](http://etym.org/) by Gerard de Melo, via the
    [`ety`](https://pypi.org/project/ety/) package (CC BY-SA 3.0), for word origins.
  - [wordfreq](https://pypi.org/project/wordfreq/) by Robyn Speer, used only to
    sort words into levels.
  - The LDNOOBW word list, used only to leave words out.
- `data/facts.json`: CC BY-NC-SA 4.0. The facts are adapted (rewritten in plain
  English) from these [OpenStax](https://openstax.org/) books, all under
  CC BY-NC-SA 4.0, and each fact links to its section:
  - Psychology 2e
  - Principles of Economics 3e
  - Introduction to Philosophy 2e
  - World History Volume 1 and Volume 2
  - Biology 2e, Chemistry 2e, College Physics 2e and Astronomy 2e

- Book summaries (`content/books/`, `data/books/`), covers and recordings:
  original work for Lexi. They describe each book's ideas in new words and are
  not a replacement for the book. Each book's page links to its author or
  publisher.
- The recordings use the [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M)
  voice model (Apache 2.0).

Lexi is a personal project. It is not affiliated with any other vocabulary or
book summary app, or with the authors and publishers of the books.
