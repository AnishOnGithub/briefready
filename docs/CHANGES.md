# What changed since the first version

The first version is the state of `main` at commit `c7f048d`. Newest last.

| Area | Before | Now |
|---|---|---|
| **AI provider** | Claude or Groq | Google Gemini by default, over plain REST; Claude is optional. An unknown setting means no AI |
| **When the AI fails** | Rule-based review | The same, with the reason, a Retry that repeats exactly what failed, and an in-browser quick check |
| **Rules** | Vague words, dates and amounts | Also features, people, platforms, page counts, budgets with limits and periods, festivals, some Hinglish, and evidence for every checklist topic |
| **Test data** | 16 requests | 47 requests, 12 of them held back from tuning, and 38 conversations |
| **Eval** | Mixed hand-written answers with accuracy | Accuracy comes from the rules and from live answers only; hand-written answers test the guards. Real answers are recorded with provider, model and date |
| **Confidence** | None | "Check this" on points where the AI and the rules disagree |
| **Conversations** | None | WhatsApp, email and labelled messages, with a split you can correct and a timeline of changed answers |
| **After the agreement** | None | Versions, scope alerts and a change-request note |
| **Plans** | None | A Free/Pro/Team demo with everything open and no payments |
| **Design** | Stacked sections | A new design system and a three-column workspace |
| **Demo mode** | A canned review without a key | Removed. The quick check is a real review and needs no key |

## Bugs fixed

- Deadlines and amounts read wrongly in several wordings, for example `€1.200` as 1.20.
- Edits, relabels and deletions were lost when a request was analysed again.
- Retry after a failed reply repeated the first analysis and dropped the reply.
- A question asked for "the exact date" of a date the client had given exactly.
- A text over the limit could be sent with the keyboard shortcut.
- Two presses in the same instant sent two requests.
- A very wordy conversation failed instead of stopping at its limits.
- Type checking failed on a fresh clone.

## Fixed after testing the live site (26 December 2026)

One real request, a gym app with two features, came back from the AI review with neither. The AI had left one small word out of its quote, so the quote check threw the point away. That request is now test request 47.

| Problem | Now |
|---|---|
| **A quote with a dropped word lost the whole point** | The quote is matched to the closest passage (at least 85% of the words, in the same order, inside one message) and replaced by the client's real words. The label stays and the point says "Check this". A different amount, date, "not", "maybe" or a word the client never used still fails the check |
| **The AI review could find less than the free one** | Every point the rules find and the AI does not is added. "Core features" is never Missing next to a stated feature. The eval fails if an AI review loses a feature the rules find |
| **Questions asked for things already given** | They are dropped, and the question about features names the confirmed ones: "Besides booking classes and tracking workouts, what else should the app do?" |
| **The prompt allowed long quotes** | It asks for 2 to 8 words copied exactly and one item per feature, with an example |
| **Some points had no quote line** | Every Confirmed and Unclear point shows "Quoted from the request" |
| **"Quote not found" was said twice** | Once |
| **The summary counted points it had already shown** | It counts only the ones left out |
| **Dates had a reason about scope** | "Confirm whether 15 March 2027 is a firm deadline", and the question asks the same |
| **Rule titles such as "Project: app"** | "Mobile app for a gym", with a quote that covers the whole title |
| **The brief could not be edited in place** | Select a "To be confirmed" field to fill it in. It becomes a Confirmed point marked "Added by you" and settles what was open about that topic |

The AI review was also measured for the first time, on 47 live reviews: see [EVAL_RESULTS.md](EVAL_RESULTS.md).

**A larger model was tried and could not be measured.** A temporary copy of the app ran `gemini-3.8-flash` on the free tier the same day. None of its 10 reviews was completed: Google answered "overloaded" (503) or took longer than the app's 35-second limit. At the same token counts it would cost about $0.011 a review from January 2027, against $0.0033 for Flash-Lite. The default stays `gemini-3.5-flash-lite`.

## The main goal (26 December 2026)

Half of the AI's wrong labels were one habit: "a website for my bakery" was filed under the main goal as Confirmed. That names what to build, not what it should achieve, and the question about the goal was never asked. An example in our own prompt taught it to do so.

- The prompt says what a goal is, and the example is corrected.
- Code checks it too. The point stays, but the main goal is Missing unless the client gave one.
- A client who has a logo is no longer asked for one when another word about the look, such as "simple", is still vague.

| 47 live reviews, one answer each | Before | After |
|---|---|---|
| Wrong labels on the main goal | 26 | 0 |
| Right label, all topics | 90% (448/497) | 95% (473/497) |
| Gaps not shown as Confirmed | 90% (304/338) | 97% (328/338) |
| Stated features found | 111 of 111 | 111 of 111 |
| Cost per review at the paid rate | $0.0033 | $0.0036 |

## Additions asked as a question (26 December 2026)

After an agreement, "Could we also add online cake ordering?" raised no alert, although the new budget and the dropped contact form in the same message did.

- The rules now read the way clients ask: "could we also add", "can you add", "we'd also like", "add X too", "one more thing", "is it possible to include", "what about", and "X bhi chahiye".
- Requests about the work raise no alert: an invoice, a call, a colleague in the chat, a slightly darker blue.
- 17 conversations were added. First-run and current numbers stand side by side in [EVAL_RESULTS.md](EVAL_RESULTS.md).
- The live AI results now show precision, recall and F1 per label and a confusion matrix, next to the rules on the same requests.

## Round 3 window (26 Dec 23:59 IST – 29 Dec 23:59 IST)

**Before the window, for context only.** Everything above this heading was built before the window opened. The last commit from that time is `b796904` (26 December 2026, 18:46 IST). That includes the Gemini review, conversations and their timeline, "Check this" flags, versions, scope alerts, the change-request note and the plans demo. None of it is claimed as work done inside the window.

**Inside the window.** Everything below was committed after `b796904`, with AI assistance (Claude Code) as disclosed in the README. Times are IST.

### Visibility

| When | Commit | Change |
|---|---|---|
| 28 Dec, 15:39 | `925fc4f` | "Questions to send" card next to the review, with copy, all questions and the draft brief |
| 28 Dec, 15:40 | `ca1fd3d` | "Check this" explains itself on hover and focus, and in How it works |
| 28 Dec, 15:42 | `6fd13f8` | A line under the results says how the app was tested, from numbers the eval writes |
| 28 Dec, 15:46 | `f255b4e` | "See what's new in Round 3": a four-step tour on the real review |

### Bug fixes

| When | Commit | Change |
|---|---|---|
| 28 Dec, 15:51 | `447820b` | Questions name a point by its title, never by a raw piece of the client's text |
| 28 Dec, 15:53 | `708add2` | Examples in questions fit the project, and leave out what is already confirmed |
| 28 Dec, 15:57 | `c706f8e` | Unclear points appear in the brief and every export, with what to confirm |
| 28 Dec, 16:03 | `5ea83f8` | Text that is not a project request gets a notice, and a brief with nothing confirmed cannot be agreed |

### Online store

| When | Commit | Change |
|---|---|---|
| 28 Dec, 16:04 | `31cad86` | Six requests for online stores, written and labelled before the feature existed |
| 28 Dec, 16:08 | `6d19787` | The Online store project type, with its own detection, checklist and questions, and the first-run scores |
| 28 Dec, 16:12 | `42da7e6` | The first-run misses fixed. [Both scores](EVAL_RESULTS.md#online-stores) are shown |

### Wording

| When | Commit | Change |
|---|---|---|
| 28 Dec, 16:14 | `eb56a75` | "Enough for a rough quote" when nothing blocks but more than two details are open |
| 28 Dec, 16:14 | `c678c4d` | "(year assumed)" next to a year the client did not give |
| 28 Dec, 16:14 | `6f69a62` | One main goal point instead of two, and "CMS (editing tool)" |

### Docs and tests

| When | Commit | Change |
|---|---|---|
| 28 Dec, 16:16 | `63e7642` | A browser test for the online store request |
| 28 Dec, 16:16 | `96c45d3` | New screenshots |
| 28 Dec, 16:16 | `4e0397c` | README, features, limitations, roadmap, this section, and a user test script with an empty results table |

### Motion and polish

Motion here shows what just changed. No animation library was added: the pass costs about 6 KB of compressed script and one font.

| When | Commit | Change |
|---|---|---|
| 28 Dec, 16:33 | `2637a47` | "Online cake ordering" is read as a feature |
| 28 Dec, 16:33 | `e2d0a1a` | The client's words in a serif, motion tokens, and a "Reduce motion" switch |
| 28 Dec, 16:33 | `81cc7b1` | An example request is marked up beside the headline, from what the rules really return |
| 28 Dec, 16:39 | `9724fe6` | The readiness bar grows, numbers count up, and a point rings its phrase |
| 28 Dec, 16:39 | `d593704` | Cards travel to their new group, deletes can be undone, agreeing leaves a stamp, copy buttons confirm |
| 28 Dec, 16:44 | `91c7616` | The loading screen shows what the rules found and ticks only finished steps; alerts cross out the old value |
| 28 Dec, 16:44 | `4ae79a2` | Tabs, options, themes and popovers move from where they were |
| 28 Dec, 16:48 | `212a751` | Layout shift on a phone from 0.01 to 0. [Lighthouse before and after](TESTING.md#lighthouse) |
| 28 Dec, 16:48 | `566cd21` | New screenshots and two screen recordings |

### After checking the live site

Commit `2efe652` went live on 28 December 2026. Every fix above was tried there again, in both kinds of review. All held except one, fixed here.

| When | Commit | Change |
|---|---|---|
| 28 Dec, 17:02 | `1d91acb` | The AI review measured on nine more requests, the six online stores among them |
| 28 Dec, 17:02 | `c35dcb9` | A question that covers two topics asks about the date, amount or number the client gave, not for it again |

The fix went live the same day with commit `fe6349e`, and the store request was tried there again: the AI review now asks about “diwali se pehle live chahiye” and “50-60k tak”.

### Extra features

Closing gaps with similar tools. Everything runs in the browser: no accounts, no database, no integrations.

| When | Commit | Change |
|---|---|---|
| 28 Dec, 19:21 | `fdb4b57` | Every checklist asks for the advance and payment schedule (blocks the quote), revision rounds, and who owns the files |
| 28 Dec, 19:22 | `b6fa926` | The brief has an “Out of scope (confirm with client)” section: rules per project type, up to three tagged AI suggestions, and **Not included**, **Included** or dismiss for each. It is in every export and in agreed versions |
| 28 Dec, 19:23 | `472c4bb` | Ten requests labelled for scope risk, before the rule was written |
| 28 Dec, 19:29 | `197b1ae` | Text pasted before the page has finished loading is no longer wiped |
| 28 Dec, 19:29 | `cfa6fd1` | **Scope risk** in the readiness box: low, medium or high, with the warning signs in the client’s words. First run: 8 of 10 levels right |
| 28 Dec, 19:38 | `899aabd` | **Recent reviews**: a switch in the menu, off by default, keeps up to 20 reviews in this browser; open, rename, delete, delete all |
| 28 Dec, 19:44 | `37f60de` | **Your details** and **Client name** head and foot the printed brief and the .md download. Print is A4 with no empty pages |
| 28 Dec, 19:49 | `b4558bd` | **My checklist**: your own standard points, added to every matching review with their question. Export and import as a small file |
| 28 Dec, 19:52 | `39ce2d4` | Found while building the shared link: a reply written underneath our questions had the examples in **our** questions marked Confirmed. They are now taken out before the reply is read |
| 28 Dec, 19:56 | `5a5876a` | **Share read-only brief**: the brief inside a link, stored nowhere. The client fills in the open questions and copies the answers back |
| 28 Dec, 20:00 | `a748be0` | **Upload a file** (.txt, .md, .docx, .pdf, up to 2 MB), read in the browser. A scanned PDF is said to be one |
| 28 Dec, 20:03 | `2b392ea` | The new screens are checked for accessibility in both themes |

### Final pass

Fixes from testing the live site by hand. No new features.

| When | Commit | Change |
|---|---|---|
| 28 Dec, 23:03 | `a4db34d` | Six Hinglish conversations labelled for removals, before the rule was changed |
| 28 Dec, 23:04 | `5d4197f` | Their first run, recorded: 0 of 6 removals found, 3 of 10 changes, 1 false alarm |
| 28 Dec, 23:08 | `10a00d9` | Scope alerts read removals in Hinglish (“admin panel ki zarurat nahi hai”, “hata do”, “mat daalo”, “skip kar do”): 6 of 6 now. A first request that says no this way no longer confirms the feature |
| 28 Dec, 23:17 | `5a999fa` | A budget without a currency is Unclear, “Currency not stated”, in the quick check and the AI review, and the question suggests ₹ among Hindi words: “Is your budget ₹50,000–60,000 or in another currency…?” Before: “Budget 50-60k” was Confirmed and never asked about. Eight hand labels follow the new definition, so scores move slightly |
| 28 Dec, 23:27 | `8705076` | Alerts and change notes show amounts: “50–60k → 80k”, or “₹50,000–60,000 → ₹80,000” when a currency is known. Before: “50-60k tak → 80k” |
| 28 Dec, 23:29 | `0351fa4` | AI suggestions under Out of scope that repeat a checklist point (shipping, GST, returns…), a listed item or each other are dropped |
| 28 Dec, 23:31 | `b65195c` | No blank gap under a short request: 16 px at 1440, 1040 and 390 px, where the box was kept at 160 px high |
| 28 Dec, 23:32 | `c7552e1` | Only related topics share a question. Guest checkout goes with ways to pay, no longer with sign-off; six other unrelated pairs are gone |
| 28 Dec, 23:37 | `2c83283` | **Preview access** is on by default until 31 December 2026, so a new visitor is not stopped after three AI reviews. The switch stays |
| 28 Dec, 23:45 | `daf8337` | Found while writing the smoke test: a second reply no longer wipes the first, a new deadline or budget in a reply replaces the old one (which stays as its history), and a short answer under our question or after its number (“1. Home, Shop and Contact”) settles that topic. Open answers and answers to a two-topic question stay Unclear |
| 28 Dec, 23:54 | `08e946a` | Fresh screenshots for the submission, and new README images and recordings |
| 28 Dec, 23:54 | `c4e5bee` | [SUBMISSION.md](SUBMISSION.md), current test numbers and limits, and a check that a fresh clone runs without a key |
| 29 Dec, 00:09 | `2332419` | Found by the live smoke test: when the AI itself says that the currency is missing, the ₹ question is asked all the same. Before, nobody asked |
| 29 Dec, 00:09 | `50d2553` | Found by the live smoke test: no “Could you share the details on this point: main goal?” for a store or a text |
| 29 Dec, 00:17 | `ab137e2` | All 54 live AI reviews were read again by hand, and the odd questions fixed: one cut to “Where would you?”, “&#163;7,500” for £7,500, “our estimate is around X”, the budget asked about twice, and a question quoting words the client never wrote |
| 29 Dec, 00:19 | `8aa5306` | “Besides paying, the shipping is UK only and the size guide…” now reads “Besides the features you listed, what else should the site do?” |
| 29 Dec, 00:32 | `d94c372` | Found by measuring the live AI review again: when the AI quotes only part of a sentence (“card through Stripe”), the point keeps the client’s fuller words (“pay by card through Stripe”). Before, one stated feature was lost. Two odd questions fixed as well |
| 29 Dec, 00:52 | `586389f` | Found in the live AI reviews: “how much would this cost?” is never read as a budget. Once it was called Confirmed, and nobody was asked for one |
| 29 Dec, 00:52 | `c8cbef4` | All 54 live AI reviews asked again: 124 of 125 features, right label for 576 of 604 topics, 0 features lost, 0 Confirmed points without a quote |
| 29 Dec, 17:22 | `203a1a7` | Hard check in Hinglish, 20 new messages read by hand. “June tak ho jaye” and “Republic Day se pehle live ho jaye” were Confirmed as features, a website the client turned down was Confirmed, and “shayad” and “baad mein” did not leave a feature open. All fixed. Now also read: “40 hazaar”, “2 se 3 lakh”, “pachas hazaar”, “5000 rupaye”, “3 mahine mein”, “iOS aur Android”. “Mobile friendly” is no longer a matter of taste, and a day without a year is never a Confirmed deadline in an AI review |
| 29 Dec, 17:28 | `f8701b1` | Scope changes: “blog rehne do”, “30 hazaar mein ho jayega”, “logo bhi bana do”, “hindi version bhi chahiye”. In English, “track their order” next to an agreed online order raised no alert |
| 29 Dec, 17:28 | `f322a33` | “We don’t need the blog any more” in a reply left the blog Confirmed, in English and in Hinglish. It is now Unclear and asked about |
| 29 Dec, 17:30 | `af9b88a` | “photos hum denge, content aap likhna” says who supplies what |
| 29 Dec, 17:36 | `e7066d2` | “bhai logo bhi bana dena” raises an alert. The longest browser tests get more time, for slower computers |
| 29 Dec, 18:01 | `865e6d3` | Sixteen requests labelled where the client handles SEO, maintenance, hosting or content, or only names it, before the rule was written. First run: 0 of 17 settled topics right, 7 still asked about |
| 29 Dec, 18:14 | `7d6ba4a` | “We will handle SEO ourselves”, “maintenance not needed” and “hosting hum khud dekh lenge” were Unclear and asked about. They are now Confirmed as “Handled by the client” or “Not needed”, listed as Not included, and not asked about: 17 of 17. A topic that is only named stays Unclear: 10 of 10 |
| 29 Dec, 18:22 | `2dff847` | The live smoke test failed twice at “Copy brief” because its parallel steps shared one clipboard. Each now has a browser of its own; the app was right |
| 29 Dec, 18:38 | `774bdee` | The live AI review called topics that are only named (“Also SEO”, “hosting bhi”) Confirmed: 6 of 10. They are now Unclear and asked about, as in the Quick check. The eval scores did not change |

A commit cannot contain its own hash, so later commits that only touch documents or saved results are in `git log`.
