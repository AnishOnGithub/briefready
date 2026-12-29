# BriefReady: Round 3 submission

Each section can be pasted into the form as it is. The link under it leads to the full document.

## 1. Final link and repository

- Live app: https://briefready-jet.vercel.app
- Repository: https://github.com/AnishOnGithub/briefready
- No sign-up. **See what's new in Round 3** on the home screen shows the main flow in 30 seconds.

BriefReady is for freelancers and small studios. Paste a vague client request and see what is Confirmed, Unclear and Missing, each point tied to the client's own words. Get the questions to send back and a draft brief. Once the brief is agreed, every new message is checked for scope changes.

## 2. Complete feature list

**Input**
- Quick check: rules read the text in the browser and nothing is sent
- Full AI review: Gemini reads the text and the rules check its work
- Single message, or a whole conversation (WhatsApp, email, labelled lines) with a split you can correct
- File upload: .txt, .md, .docx, .pdf, read in the browser
- Emails and phone numbers masked before anything is sent
- A notice for text that is not a project request

**Review**
- Confirmed, Unclear and Missing, with the client's exact words and two-way highlights
- Checklists for seven project types, online stores among them
- Readiness: how many points block the quote
- Timeline: how an answer changed during a conversation
- "Check this" flags where the AI and the rules disagree
- Scope risk, with its warning signs
- A budget without a currency is Unclear and asked about
- Edit, relabel, add, delete with undo, fill in the brief
- Client replied?: replies are merged, also when answered by question number

**Outputs**
- At most eight questions, most urgent first, as a friendly or formal message
- Draft brief with an Out of scope list, deliverables checklist
- Copy, .md download, and print or PDF with your name and logo
- Read-only link where the client answers the open questions; nothing is stored on a server

**After the agreement**
- Agreed versions and their differences
- Scope alerts: added, changed and removed, in English and common Hinglish
- A change-request note to send

**Everywhere**
- Recent reviews and your own checklist, kept in the browser
- Light and dark, phone to desktop, full keyboard use, reduced motion
- A guided Round 3 tour, and a Free/Pro plan demo with everything open and no payments

Full list: [FEATURES.md](FEATURES.md)

## 3. Architecture and implementation

**Stack:** Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS 4, Zod 4. Google Gemini over plain REST. Hosted on Vercel. No database and no accounts.

**Pipeline:** rules → AI → Zod → quote check → checklist merge → questions → brief.

1. Rules find dates, amounts, features and vague words.
2. The AI reads the text with those findings as hints.
3. Zod validates its answer. One retry, then the rule-based review takes over.
4. The quote check looks for every quote in the client's text. A point whose quote is not there cannot be Confirmed.
5. Facts that the rules found and the AI missed are added. A budget without a currency becomes Unclear.
6. The project type's checklist shows what nobody mentioned as Missing.
7. Code, not the AI, picks the questions and builds the brief.

The quick check runs the same steps in the browser without the AI. Scope alerts use rules only.

**State:** the open review lives in the browser tab. Recent reviews (off by default), your details and your checklist stay in this browser. A shared brief is inside its own link. The server keeps AI answers in memory for about ten minutes, so repeating a review costs nothing.

**Privacy:** request text is never logged. The free Gemini tier may use submitted text, and the app says so before sending. Emails and phone numbers are masked by default.

Full document: [ARCHITECTURE.md](ARCHITECTURE.md)

## 4. Improvements completed after Round 2

The window opened on 26 December 2026 at 23:59 IST. The last commit before it is `b796904` (26 December, 18:46 IST). All three named improvements were **first built before the window**. The work inside the window is listed separately.

### Improvement 1: conversations and their timeline

Paste a whole chat or email chain. The latest clear answer wins and the earlier ones stay visible: "ASAP" → "1 March 2027" → "15 March 2027".

- **Before the window:** reading and splitting conversations, the timeline, the review screen (`efc31ef`, `92b52d6`).
- **Inside the window:** a tour that shows it (`f255b4e`); our own questions are never read as the client's words (`39ce2d4`); replies build on each other, and short answers are read with their question (`daf8337`).
- **Result:** every author right in 44 of 44 written conversations. The rules were improved on some of them.

### Improvement 2: measured accuracy and "Check this"

The app is scored on hand-labelled requests, and points worth checking are flagged.

- **Before the window:** the labelled data, the flags, and the first 47 live AI reviews (`ff8f7b5`, `1c1d2aa`, `b25b4a3`, `ffae776`).
- **Inside the window:** flags that explain themselves (`ca1fd3d`); the test numbers under every review (`6fd13f8`); online stores labelled before the feature was built (`31cad86`, `6d19787`, `42da7e6`); nine more live reviews (`1d91acb`), then all 54 again; budgets without a currency (`5a999fa`).
- **Result, 54 requests:** 0 Confirmed points without a quote. The AI review found 124 of 125 features and gave the right label for 95% of topics. The rules found 113 of 125 and got 98%.

### Improvement 3: scope alerts after the agreement

New messages are compared with the agreed brief: what was added, changed or removed.

- **Before the window:** the alerts, versions and change-request note (`efc31ef`, `92b52d6`), and additions asked as questions (`e4f00f2`).
- **Inside the window:** Hinglish removals such as "admin panel ki zarurat nahi hai" (`a4db34d` data, `5d4197f` first run, `10a00d9` fix); amounts instead of raw words in alerts and notes (`8705076`); a brief with nothing confirmed cannot be agreed (`5ea83f8`).
- **Result, six new Hinglish conversations:** first run 3 of 10 changes, 0 of 6 removals and 1 false alarm. Now 10 of 10, 6 of 6 and none. The first run is the fair number, because its misses were then fixed.

### Other improvements inside the window

- Questions to send, next to the review (`925fc4f`); unclear points shown in the brief (`c706f8e`)
- Online store project type (`6d19787`); payment terms, revision rounds and ownership in every checklist (`fdb4b57`)
- Out of scope list (`b6fa926`, `0351fa4`) and scope risk (`cfa6fd1`)
- Recent reviews (`899aabd`), branded export (`37f60de`), own checklist (`b4558bd`)
- Read-only link (`5a5876a`) and file upload (`a748be0`)
- Motion that shows what changed, and a reduced-motion switch (`2637a47` to `212a751`)
- Only related topics share a question (`c7552e1`); no daily AI limit for new visitors until 31 December 2026 (`2c83283`)

Every change with its commit: [CHANGES.md](CHANGES.md#round-3-window-26-dec-2359-ist--29-dec-2359-ist)

## 5. Testing

| Check | Result |
|---|---|
| Unit and route tests | 1120 passed |
| Browser tests | 87 passed, with axe accessibility checks in both themes |
| Confirmed points without a quote | 0 |
| Features lost by the AI review | 0 |

| 54 written requests | Rules | AI review |
|---|---|---|
| Right label | 98% (589 of 604) | 95% (576 of 604) |
| Features found | 90% (113 of 125) | 99% (124 of 125) |
| Right label on the 12 requests held back from tuning | 93% | 98% |

| Scope alerts: changes found / false alarms | First run | Now |
|---|---|---|
| Additions asked as requests, 16 conversations | 17 of 20 / 8 | 19 of 20 / 0 |
| Removals in Hinglish, 6 conversations | 3 of 10 / 1 | 10 of 10 / 0 |

- **First run** means before the misses were fixed. It is the fairer number.
- The AI answers differently each time. The set before this one found 125 of 125 features and got 571 of 604 labels right.
- All test data was written for this project. Real messages will score lower.
- **Smoke test:** an 18-step script goes through every feature in a real browser. On the live site, 29 December 2026 at 18:19 IST, all 18 passed. Of the ten runs that day, four failed one step each: once for faults in the app, since fixed, and three times for a fault in the test. [Details](TESTING.md)
- **User testing:** no sessions have been run yet. The [script](USER_TESTING.md) is ready and its results table is empty on purpose.

Full documents: [TESTING.md](TESTING.md), [EVAL_RESULTS.md](EVAL_RESULTS.md), [LIMITATIONS.md](LIMITATIONS.md)

## 6. Roadmap

**Next 3 months (January to March 2027)**
- Make the AI better at "Unclear", its weakest label
- Collect real client messages, with permission and names removed
- Watch five freelancers use it
- More Hinglish, then Hindi
- Gemini's paid tier, for privacy and for visitors in the EEA, the UK and Switzerland

**Then the Workspace, once users ask for it**
- Accounts, and a library across devices
- Approvals and e-signature on shared briefs
- From brief to proposal, with the freelancer's own prices
- Teams, email forwarding, Slack import and voice notes

Full document: [ROADMAP.md](ROADMAP.md)

## 7. AI use

BriefReady was built with Claude Code as a coding assistant, and its code was reviewed and tested by the author. Commits carry a co-author line. Google Gemini powers the AI review inside the app. The test data was written with Claude Code and is marked as such.
