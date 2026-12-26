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
