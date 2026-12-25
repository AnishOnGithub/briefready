# What changed since the first version

The first version is the state of `main` at commit `c7f048d`. Newest last.

| Area | Before | Now |
|---|---|---|
| **AI provider** | Claude or Groq | Google Gemini by default, over plain REST; Claude is optional. An unknown setting means no AI |
| **When the AI fails** | Rule-based review | The same, with the reason, a Retry that repeats exactly what failed, and an in-browser quick check |
| **Rules** | Vague words, dates and amounts | Also features, people, platforms, page counts, budgets with limits and periods, festivals, some Hinglish, and evidence for every checklist topic |
| **Test data** | 16 requests | 46 requests, 12 of them held back from tuning, and 21 conversations |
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
