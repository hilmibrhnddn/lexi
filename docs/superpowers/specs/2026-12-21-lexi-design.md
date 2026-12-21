# Lexi — a personal word-of-the-day app (design)

Approved by the user on 2026-12-21.

## Intent

The user wants their own version of the iOS app "Word of the Day: Vocabulary"
(Vocabulous), with every feature including the ones behind its subscription,
unlocked, with no ads, for personal use on an iPhone. The goal is a daily word
habit: see a new word on the Home Screen every day and actually remember it.
They want to avoid a complicated install: it should run in Safari and be added
to the Home Screen. They agreed to install one free helper app (Scriptable) for
the widget.

This is an original app with the same kinds of features. It does not copy the
original's name, branding, art or its dictionary content (licensed from Oxford
Languages); word data comes from openly licensed sources.

## Goals

- Web app that installs from Safari (Add to Home Screen), opens full screen,
  works offline, keeps all personal data on the phone.
- Everything unlocked: no paywall, no daily limit, no ads.
- Feature parity with the original as researched:
  - Today: word, pronunciation (phonetic + tap-to-hear), word type, meaning,
    examples, synonyms, word origin. "Next word" any time.
  - First launch: short level test, then pick topics; daily words are picked
    for the user's level and topics.
  - Practice: 1-minute daily quiz with spaced repetition (missed words come
    back sooner); games Hangman, Fill-the-Gap and Word Relay.
  - My Words: saved words, history of past words, search.
  - Progress: streak, words learned, quiz accuracy.
  - Settings: light/dark, a few colour themes, reminder time.
- Home Screen widgets (small, medium) and a Lock Screen widget through
  Scriptable, showing the same daily word as the app.
- Daily reminder notification through Scriptable (no server).
- About 2,000 curated words built in, so it works offline.

## Non-goals

- A native iOS app (needs a Mac, Xcode and a paid developer account, or
  re-signing every 7 days).
- Accounts, sync between devices, or a server.
- Copying the original app's word content, look or name.

## Anti-goals

- Any lock, paywall, ad or nag.
- An install process that needs more than: open link, Add to Home Screen,
  (optionally) paste one script into Scriptable.

## Constraints

- iOS does not let web apps provide widgets (true as of iOS 26), hence
  Scriptable.
- Safari web apps cannot schedule local notifications; Scriptable can.
- Hosting: GitHub Pages on a free GitHub account (public, unlisted link).
- Word data must be openly licensed and credited in the app.

## Approaches

1. **Web app + Scriptable widget and reminder (picked).** Everything runs in
   Safari; one free helper app supplies the widget and reminder. Cheapest path
   to every feature with no server.
2. Web app alone. No widget; reminders would need a push server (for example a
   scheduled GitHub Action with Web Push). Dropped: loses the widget, which
   the user wants.
3. Native iOS app. Real widgets and notifications, but needs a Mac, Xcode and
   an Apple developer account. Dropped: too complicated to install.

## Decided

- Host on GitHub Pages; the user creates a free GitHub account.
- Scriptable script provides small and medium Home Screen widgets and a Lock
  Screen widget, plus the daily reminder.
- Built-in word list of about 2,000 words with open-licensed definitions.

## Left to the builder

- App name ("Lexi" is the working name), visual design, tech stack.
- Data pipeline and sources; level and topic scheme; spaced-repetition
  schedule; quiz and game rules; how the widget gets the same daily word.
