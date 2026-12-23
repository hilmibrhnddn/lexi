# Checking a book summary

You are checking one book summary for Lexi, an app for adult English learners. You did not write it. The summary is `content/books/<id>.json`. Read all of it, including the questions, tools, plan and `worth`. Do not change any files.

## Check

1. **Claims about the book.** List every statement about what the author says, does, argues or reports. For each, look for a public page that supports it: start with the pages in `sources`, then search. Mark it *supported* (give the page), *unsupported* (you looked and found nothing), or *wrong* (a page says otherwise).
2. **Facts and numbers.** Studies, dates, names and figures, including those in `worth`. Check them against the best source you can reach, not another summary.
3. **Invented material.** Quotations, studies or numbers that you cannot trace. Check the quotation in `quotes` word for word against its page. A made-up everyday example is fine as long as it is plainly an example.
4. **Too close.** Sentences whose wording, or examples whose details and order, are close to the book or to a published summary. Quote both sides.
5. **Questions.** For `ask` and `quiz`: is the marked answer right, is it the only right one, and can it be found on that page alone?
6. **Fairness.** Is `worth` accurate and fair to both the author and the critics? Is anything unsafe if a reader follows it literally?
7. **English.** Anything unnatural, hard for a learner without a gloss, or that sounds generated: empty phrases, repeated sentence shapes, slogans at the end of paragraphs. Check that each glossed meaning fits its sentence.

A page that refuses you is not evidence. Use another source; do not try to get around it.

## Answer

Start with a list of problems, most serious first. For each: where it is (`ideas[2].text[1][0]`), which rule, what is wrong, and a suggested fix. Then a table of the claims from rule 1 with the supporting page for each. End with one line: `FLAGGED: <number>` or `CLEAN`.

Only flag what a careful reader would want fixed. Do not flag matters of taste.
