# Testing

## Last full run

Run on **29 December 2026** on commit **`774bdee`**, with Node 22 on Linux and Chromium. Later commits that change only documents are not listed.

| Check | Command | Result |
|---|---|---|
| Types | `npm run typecheck` | Passed |
| Lint | `npm run lint` | Passed |
| Unit and route tests | `npm test` | **1120 passed**, 0 failed |
| Browser tests | `npm run e2e` | **87 passed**, 0 failed |
| Eval | `npm run eval` | Passed: 0 Confirmed points without a matching quote, 0 features lost by the AI-mode review. [Scores](EVAL_RESULTS.md) |

**The AI is mocked in all of these.** They show that the app handles good, bad, slow and missing answers. They do not show how accurate Gemini is. That was measured separately, with reviews from the live site: [results](EVAL_RESULTS.md).

## Live smoke test, 29 December 2026, 18:19 IST

`scripts/smoke-live.ts` goes through every feature once, in a real browser, on https://briefready-jet.vercel.app. Code deployed: `14b73e1`. Result: **18 of 18 passed.** Steps 3 and 4 used the live AI review, the others the Quick check.

| # | Step | Result | Notes |
|---|---|---|---|
| 1 | Home: the example plays, “Try this example” loads it, Analyse works | Pass | 12 animations, then a Quick check |
| 2 | Each sample analyses without errors: vague website, mobile app, branding, WhatsApp | Pass | vague website 21 points, mobile app 20 points, branding 12 points, whatsapp conversation 18 points |
| 3 | “See what’s new in Round 3” runs all its steps; Exit restores the page (AI review) | Pass | 4 steps, 3 alerts, read by the AI review |
| 4 | Hinglish online store: type, questions, Out of scope, unclear points in the brief (AI review) | Pass | 8 questions, 6 Out of scope lines (0 from the AI), AI answered on try 3 |
| 5 | Junk input: notice, and “Analyse anyway” works | Pass | Nothing confirmed from the injected order |
| 6 | Empty input: Analyse is off. Over the limit: a clear message | Pass | “This is 10 characters over the limit.” |
| 7 | A refresh mid-review restores everything; Back to the last review works | Pass | Label, half-typed reply and text kept |
| 8 | Change a label, edit, delete with undo, add a point, fill in the brief | Pass | All five, each shown at once in the brief |
| 9 | Client replied?: merge a reply, and a numbered reply to the questions | Pass | A new date replaces the old one; answers read under their question and by number alone |
| 10 | Agree (double-click): one version. Scope check (double-click): no repeats. Hinglish message: Changed, Added, Removed | Pass | 1 version, 3 alerts, budget shown as “50–60k → 80k” |
| 11 | Copy as message, Copy list, Copy brief, Copy all, Copy change-request note | Pass | Five kinds of copy, each read back from the clipboard |
| 12 | Export: .md download and print view, with and without your details | Pass | Both ways; the branded PDF has 2 pages |
| 13 | Upload .txt, .md, .docx and .pdf; a scanned PDF shows the plain message | Pass | Four files read; the scan left the box as it was |
| 14 | Read-only link: create, open in a new profile, copy the answers; an over-long brief falls back | Pass | Link of 1213 characters; the long one offers the text instead |
| 15 | Recent reviews: off by default; on, save, reload, reopen, delete all | Pass | Nothing stored before it was switched on, nothing left after |
| 16 | My checklist: an added point appears in the next matching review | Pass | In the review and in the questions |
| 17 | Plans, keyboard shortcuts, dark mode, phone width (390 px) | Pass | Preview access is on for a new visitor; nothing cut off |
| 18 | AI unavailable: falls back to the Quick check with a clear message, no hang | Pass | A server error and a lost connection, both said, one click to the Quick check |

All ten runs on the live site:

| Run, 29 Dec | Deployed | Result | What failed |
|---|---|---|---|
| 00:04 IST | `185291a` | 17 of 18 | Step 4: when the AI worded the missing currency itself, the ₹ question was not asked, and a store was asked for the details of its “main goal”. Two faults in the app, fixed in `2332419` and `50d2553` |
| 00:21 IST | `7561080` | 17 of 18 | Step 4 again, a fault in the test: it took the client’s own words, quoted in a question (“diwali se pehle live chahiye”), for Hinglish written by the app. The test now leaves out quoted words, after checking that the client wrote them |
| 00:22 IST | `7561080` | **18 of 18** | Nothing. The app was not changed between these two runs |
| 00:39 IST | `3d7125d` | **18 of 18** | Nothing. Run again after the last fix (`d94c372`) |
| 17:05 IST | `3d7125d` | **18 of 18** | Nothing. The same version, 16 hours later |
| 17:39 IST | `6773369` | 17 of 18 | Step 11, a fault in the test: it read back text that another step had just copied (explained below) |
| 17:39 IST | `6773369` | **18 of 18** | Nothing |
| 17:40 IST | `6773369` | **18 of 18** | Nothing |
| 18:15 IST | `14b73e1` | 17 of 18 | Step 11 again, the same fault in the test |
| 18:19 IST | `14b73e1` | **18 of 18** | Nothing. With the test repaired. The table above |

Step 11 reads each copied text back from the clipboard. The script runs four steps at a time, and they shared one browser, whose pages share one clipboard. In both failures the text was the question message copied by another step. After the first one this page blamed a second script running at the same moment, which was wrong. Each of the four now has a browser of its own. By itself, step 11 passed six times out of six on the live site before that change.

Before the first deploy, the 16 steps that need no AI were run on a local copy. Step 9 failed there: a second reply replaced the first one, and a short answer under a question was not understood. Both were fixed in `daf8337`.

## What the client handles, with the live AI

After the deploy at 18:15 IST, the 16 requests of [this part of the eval](EVAL_RESULTS.md#what-the-client-handles) went through the live AI review once. All 17 topics that the client handles or does not need came out Confirmed as such, were listed as Not included, and were not asked about. So were both topics of a client reply.

Of the 10 topics that are only named, asked about or hedged, none was taken for the client's own. The AI marked 6 of them Confirmed all the same, for example “Also SEO, hosting and maintenance”, where the Quick check says Unclear. Fixed afterwards in `774bdee`: on these same saved answers all 6 are now Unclear, and none of the 54 saved reviews of the eval changes.

## Hinglish, read by hand

On 29 December 2026 the quick check read 20 new requests, 7 replies and 40 messages sent after an agreement, all in Hinglish (one in Hindi script). The 20 requests also went through the AI review on the live site. Every result was read line by line. All of them were written for this check: none is a real client message, and there is no score, because there were no labels to compare with. For the AI review, “Fixed” means that the answers it gave on the live site come out right when the fixed code reads them. After the deploy at 17:38 IST, seven of the 20 requests, two of the replies and the first sample went through the live AI review again, and all came out as in the table.

| What went wrong | Quick check | AI review | Now |
|---|---|---|---|
| A time (“June tak ho jaye”) Confirmed as a feature | Yes | No | Fixed |
| A website the client turned down (“website nahi chahiye”) Confirmed | Yes | Yes, added by the rules | Fixed |
| “chahiye, par baad mein” Confirmed | Yes | Yes | Quick check: Unclear. AI review: marked “Check this” |
| “shayad” Confirmed | Yes | No | Fixed |
| Amounts missed or read by half: “40 hazaar”, “2 se 3 lakh”, “pachas hazaar” | Yes | Read, but the missing currency was not noticed | Fixed |
| A day without a year Confirmed as the deadline | No | Yes | Fixed |
| A feature taken back in a reply still Confirmed (in English too) | Yes | Not tried before the fix | Fixed, checked live |
| “logo bhi bana do”, “blog rehne do”, “30 hazaar mein ho jayega” raised no alert or a wrong one | Yes | n/a: alerts use rules only | Fixed |

The examples are now unit tests: `hinglish-reading`, `hinglish-scope` and `reply-takes-back`. What is still missed is in [LIMITATIONS.md](LIMITATIONS.md#language).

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

**Final pass** (`replies`, `short-request`, `plans`): replies that build on each other, and answers by question number; no blank gap under a short request at 1440, 1040 and 390 px; a new visitor who runs eleven AI reviews without being stopped, before and after 31 December 2026.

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
