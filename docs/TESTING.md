# Testing

## Last full run

Run on **28 December 2026** on commit **`2b392ea`**, with Node 22 on Linux and Chromium. Later commits that change only documents are not listed.

| Check | Command | Result |
|---|---|---|
| Types | `npm run typecheck` | Passed |
| Lint | `npm run lint` | Passed |
| Unit and route tests | `npm test` | **861 passed**, 0 failed |
| Browser tests | `npm run e2e` | **81 passed**, 0 failed |
| Eval | `npm run eval` | Passed: 0 Confirmed points without a matching quote, 0 features lost by the AI-mode review. [Scores](EVAL_RESULTS.md) |

**The AI is mocked in all of these.** They show that the app handles good, bad, slow and missing answers. They do not show how accurate Gemini is. That was measured separately, with reviews from the live site: [results](EVAL_RESULTS.md).

## Lighthouse

Lighthouse 13.9.1 on local production builds, 28 December 2026. Before is `6077b69`, after is `212a751` (the motion pass). Phone figures are three runs each, on a simulated slow phone.

| Start screen | Before | After |
|---|---|---|
| Performance, phone | 93, 94, 95 | 93, 94, 95 |
| Performance, desktop | 100 | 100 |
| Accessibility, best practices, SEO | 100 | 100 |
| Layout shift, phone | 0.01 | 0 |
| Largest paint, phone | 0.8 s | 0.8 s |
| Blocking time, phone | 270–310 ms | 270–310 ms |
| Script, compressed | 314 KB | 320 KB |
| Fonts | 85 KB | 108 KB |

The blocking time is the page starting up, not the animations. With the processor slowed four times, replaying the example causes no long task. Pressing Analyse still does: 240 ms and 160 ms, while the review is worked out and drawn. Relabelling, deleting, agreeing, switching tabs and changing theme each cause tasks of 54 to 90 ms at that speed. None of them shifts the layout.

**On the live site**, the same day, commit `2efe652`: phone performance 94, 96, 96, layout shift 0, largest paint 0.9 s, blocking time 240–280 ms. Desktop performance 100. Accessibility, best practices and SEO 100 on both.

**After the extra features** (local build, same day): phone performance 93, 93, 91, blocking time 300–370 ms, so slightly slower to start than before; layout shift 0, largest paint 0.8 s. Desktop 100. Accessibility, best practices and SEO 100. The Word and PDF readers are not part of the start: they are fetched when such a file is chosen.

The review screen was last scored on 25 December 2026 (`3411fe7`): 100 for accessibility and best practices, in both themes, at 1440 and 390 px. Lighthouse cannot time a screen reached by clicking.

## What the browser tests cover

**Main flows** (`core-flow`, `conversation`, `plans`): paste, review, edit, relabel and copy; import a conversation, correct the split, agree, get an alert and copy the change note; settle a "Check this" point; keep edits through a new analysis and a merged reply; the plan choice, the daily count, the preview switch and the plans window.

**The gym request** (`gym-request`): the request that lost its features on the live site, in both kinds of review; a quote line on every point; filling in the brief by keyboard, in the tablet drawer and at 320 px.

**Round 3** (`questions-card`, `demo`, `not-a-request`, `online-store`): the questions card copies the same message as the Questions tab; the whole tour, with the AI and without it; the notice for text that is not a project request, and Analyse anyway; no agreement on a brief with nothing confirmed; the online store checklist for a Hinglish request.

**Extra features** (`exclusions`, `risk`, `recent-reviews`, `branded-export`, `own-checklist`, `share`, `upload`): marking what is not included; the scope risk line; saving, reopening, renaming and deleting reviews, and storage that is blocked or full; the printed brief with your details; a point of your own from the menu to the questions; a read-only link opened, answered and pasted back, a cut link, and a brief too long for one; one file of each kind and a scan. Each checks accessibility in both themes.

**Motion** (`motion`): the only tests that run with animations on. They check where things end up: the example replays, a relabelled card is in its new group with the right counts, a delete can be undone, the agreed stamp is there, alerts show the old value crossed out, and the loading screen ticks only finished steps. All other tests ask for reduced motion.

**Failures** (`reliability`, `ai-fallback`):

| Situation | Expected |
|---|---|
| Empty or blank input | Cannot be sent, not even with the shortcut |
| Text over 8,000 characters, or 41 messages | Says by how much; works once shortened |
| Server error | Message, Retry recovers, or finish with the quick check |
| AI timeout | Rule-based review; Retry brings the AI review |
| Free-tier limit (429) | Rule-based review with a banner; Retry brings the AI review |
| Connection lost mid-request | Text kept; Retry recovers |
| Analyse pressed twice | One request |
| Refresh | Text and review come back, also in the middle of an analysis |
| Clear everything | Nothing left |
| HTML, emoji, Hindi, one word | Shown as text, no crash |

**Accessibility and layout** (`shell`): axe finds no serious problem in either theme; nothing runs off the side at 320, 390, 1024 and 1440 px; the page does not jump while loading.

## What the unit tests cover

Rules, dates, money, features, quote matching, checklists, questions, confidence flags, conversations, scope alerts, versions, plans, the AI providers and their errors, contrast of the colour tokens, and the known bugs from the first version. A review of 8,000 characters by the rules must take under 300 ms.

## Not tested

- Firefox, Safari and real phones.
- A screen reader used by a person. The checks above are automatic.
- Real client messages, and real users: [USER_TESTING.md](USER_TESTING.md) is a script that has not been used yet.
- Live Gemini answers in the automatic tests. They were measured once, on 26 December 2026.
