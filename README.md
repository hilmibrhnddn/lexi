# Lexi

Lexi gives you a new English word every day, with its pronunciation, meaning,
examples, synonyms and origin. It also has a daily quiz that brings back words
you miss, three word games, and Home Screen and Lock Screen widgets.

Each word's page also has **How to use it**: two example sentences written
for Lexi, so you see the word in everyday use.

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

## Your data

Your saved words, history and progress stay on your phone. They are never sent
anywhere. Before you change phones or clear Safari's data, use
**Settings → Export backup**, then **Import backup** on the new phone.

## Updating

Lexi updates itself. The next time you open it while online, it downloads the
new version in the background. The new version shows up the time after that.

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

### Widget script

`widget/lexi-widget.js` is a template. The app's widget page fills it with your
settings and the code of `js/daily.js`, so the widget and the app pick the same
word for each day.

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

Lexi is a personal project. It is not affiliated with any other vocabulary app.
