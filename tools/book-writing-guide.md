# Writing a book summary for Lexi

Lexi's summaries help an adult English learner take the main ideas of a self-help book in 12 to 15 minutes. They are written from scratch. They never copy or closely follow the book, Blinkist or any other summary.

## Before writing

1. Choose 6 to 10 ideas that carry the book. Do not retell it chapter by chapter.
2. For each idea, find at least one public page that shows the book really says it: the author's own site, the publisher, a published review or interview, or a reference page. Note the address and what it supports in `sources`.
3. Look for published criticism as well. It goes in `worth`.

## Each idea (200 to 320 words)

- Open with the point or with a small scene that shows it. The reader should know what the page is about by the third sentence.
- Give one everyday example made up for Lexi: ordinary people, ordinary problems, no brand names. Do not reuse the author's examples, and do not retell the author's stories at length. An example that comes to mind easily is often the author's own: search their site for it before you keep it. The same goes for sentences that follow the author's pattern with other nouns.
- Say clearly whose idea it is ("Clear argues", "she suggests"). Do not present an opinion as a fact.
- Vary the shape. If one page goes point, example, advice, the next should not.
- End on something the reader can use or think about, not on a slogan.

## Language

- Natural American English ("show up", "math", "movies"), sentence-case headings, "you" for the reader.
- Mostly short sentences, with some longer ones. No sentence over 30 words.
- No em dashes. No hype ("game-changing", "unlock", "transform your life"). No lists of three for rhythm. Avoid "it's not X, it's Y" and questions the text then answers itself.
- Mark up to four harder words. Use `lexi` only when the word's first meaning in Lexi fits the sentence. Otherwise write a short meaning (2 to 14 words) for that sentence.
- At most one quotation for the whole book, 25 words or fewer, copied exactly from a page listed in `quotes`.

## Questions, tools and plan

- `ask` is shown under the idea and `quiz` comes back later in Practice, so they must ask different things.
- Both must be answerable from the page. Exactly one option is right. The wrong options should be believable, similar in length, and not silly. Move the right answer around.
- `why` says why the right answer is right, without "Correct!".
- At least one idea has a tool. The three plan steps are small enough to do this week.

## Care

- Money books describe ideas. They are not financial advice, and `worth` says so.
- Health, grief, abuse, war and addiction are written about soberly. Point to a doctor or another professional where that matters.
- Numbers name their source in the text ("in one study at ...").

## Then

Run `npm run books`, have the book checked (`tools/book-check-prompt.md`), fix what was flagged, set `checked` to `true`, draw the cover (`node tools/build_covers.mjs`), record it (`tools/record_book.py`), and run `npm run books` again.
