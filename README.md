# BriefReady

**Paste a client's project request. See what it confirms, what it leaves vague and what it leaves out, before you quote.**

BriefReady is for freelancers and small studios. It labels every point in a request as **Confirmed**, **Unclear** or **Missing**, ties each one to the client's exact words, and turns the result into a draft brief, a checklist and a short list of questions to send back. Once the brief is agreed, it checks every new message for changes in scope.

Full workspaces with accounts and proposals exist. BriefReady is a focused checker: no sign-up, every point backed by the client's words, and it shows what's missing instead of filling it in.

**Live app:** https://briefready-jet.vercel.app

## What's new in Round 3

Press **See what's new in Round 3 (30 s)** on the home screen. It runs the real review, not a recording.

- **New in the window:** the guided tour itself, the questions to send next to the review, a checklist for online stores, and unclear points in the brief with what to confirm.
- **Also new in the window:**
  - an **Out of scope** list in the brief, and questions about payment terms, revision rounds and ownership;
  - a **scope risk** line with its warning signs in the client's words;
  - **recent reviews**, off by default, and **your own checklist**, both kept in your browser;
  - your **business name and logo** on the printed brief;
  - a **read-only link** where the client answers the open questions, with nothing stored on a server;
  - **file upload**: text, Markdown, Word and PDF.
- **Finished just before the window opened, and shown in the tour:** conversations with a deadline timeline, "Check this" flags, and scope alerts after an agreement.

The dated list, with commits: [docs/CHANGES.md](docs/CHANGES.md#round-3-window-26-dec-2359-ist--29-dec-2359-ist).

![The start screen marks up an example request: two confirmed phrases, three unclear ones, what is missing and one question to ask](docs/screenshots/hero.gif)

![A brief is agreed as version 1, the client writes again, and three scope alerts appear with the old values crossed out](docs/screenshots/agreed-to-alerts.gif)

Both are screen recordings of the running app, using the quick check (rules, no AI).

![The review: the questions to send, the points in the conversation, and the draft brief](docs/screenshots/review.png)

| Scope alerts after an agreement | Phone |
|---|---|
| ![Alerts for an added shop, a possible gallery, a removed form and an earlier deadline](docs/screenshots/alerts-dark.png) | <img src="docs/screenshots/phone-review.png" alt="The review on a phone" width="240"> |

## Try it in 60 seconds

1. Press **See what's new in Round 3** on the home screen and follow the four steps.

Or do it by hand:

1. Open the app and click the sample **WhatsApp conversation**. The messages are split for you: check who wrote what.
2. Press **Analyse conversation**. Hover a point to see its words on the left. The deadline shows how it changed: "ASAP" → "1 March 2027" → "15 March 2027".
3. Under **Questions to send**, press **Copy as message**.
4. Press **Mark brief as agreed**.
5. Paste this under **New client message?** and press **Check for scope changes**:

   > Looks great! Can you also add an online shop? And we now need it by 1 March 2027.

6. **Alerts** shows an added feature and an earlier deadline. Press **Copy change-request note**.

Everything the app can do is in [docs/FEATURES.md](docs/FEATURES.md).

## Free and Pro

The plans are a demo. **Everything is open during the preview, no payment is taken and there is no card form.**

| | Free | Pro | Team |
|---|---|---|---|
| Quick check by rules, brief, checklist, questions, copy, export | ✓ | ✓ | ✓ |
| AI review and "Check this" flags | 3 per day | Unlimited | Unlimited |
| Conversation analysis, scope alerts, change notes | – | ✓ | ✓ |
| Shared checklists, team briefs, seats | – | – | Roadmap |

**Until 31 December 2026 Preview access is on by default, so a new visitor has no daily limit on AI reviews.** The switch stays visible: turn it off to see the Free plan's limit of 3 a day, which is counted in the browser. Prices and reasoning: [docs/BUSINESS_MODEL.md](docs/BUSINESS_MODEL.md).

## Run it yourself

You need **Node.js 22.12 or later** (22 or 24). Last tried on a fresh clone on 28 December 2026 with Node 22.24, without an API key.

```bash
git clone https://github.com/AnishOnGithub/briefready.git
```

```bash
cd briefready
```

```bash
npm ci
```

```bash
npm run dev
```

Open http://localhost:3000. Without a key the quick check works in full and the AI review is switched off.

To turn on the AI review, get a free Gemini key at https://aistudio.google.com/apikey, then:

```bash
cp .env.example .env.local
```

Put the key in `.env.local` as `GEMINI_API_KEY=your-key` and restart `npm run dev`. The footer then says **AI ready (Gemini)**.

### Check it

```bash
npm run check
```

```bash
npx playwright install chromium
```

```bash
npm run e2e
```

```bash
npm run eval
```

### Settings

| Variable | Default | What it does |
|---|---|---|
| `AI_PROVIDER` | `gemini` | `gemini` or `anthropic`. Any other value means rule-based only |
| `GEMINI_API_KEY` | none | Your Gemini key |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Any Gemini model that returns text |
| `GEMINI_PAID_TIER` | `false` | Set to `true` only if the key's Google Cloud project has billing on (see [Privacy](#privacy)) |
| `ANTHROPIC_API_KEY` | none | Needed only with `AI_PROVIDER=anthropic` |
| `ANTHROPIC_MODEL` | `claude-sonnet-5-5` | |
| `EVAL_RPM` | `5` | Requests per minute for `npm run eval -- --record` |

**To switch provider**, set `AI_PROVIDER` and that provider's key, then restart (or redeploy). Nothing else changes.

### Deploy to Vercel

1. Push the repository to GitHub and import it in Vercel (framework: Next.js, no settings to change).
2. In **Project → Settings → Environment Variables**, add `AI_PROVIDER` = `gemini` and `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`).
3. Deploy, then open `/api/health` on the deployed URL: it should say `"aiConfigured":true,"provider":"gemini"`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | Next.js route types, then `tsc --noEmit` (strict) |
| `npm run lint` | ESLint |
| `npm test` | Vitest: unit and API route tests. The AI is mocked |
| `npm run check` | typecheck + lint + test |
| `npm run e2e` | Playwright: every main flow, every failure, and accessibility in both themes. Builds the app first. The AI is mocked |
| `npm run eval` | Scores the rules and scope alerts on the labelled data and writes `docs/EVAL_RESULTS.md`. No network |
| `npm run eval -- --record` | Asks the configured AI for every labelled request and saves its answers with provider, model and date. It paces itself for a free tier; run it again to resume |
| `npx tsx scripts/smoke-live.ts [site]` | Goes through every feature once on a running site, the live one by default, and prints a table. Uses a few AI reviews |
| `npx tsx scripts/record-served.ts <site>` | Asks a running copy of the app instead, so the key can stay on that copy. Saves the reviews it returns |

## How good is it?

From `npm run eval` ([full results and their limits](docs/EVAL_RESULTS.md)):

- **Confirmed points without a matching quote: 0.** The eval fails if there is one.
- **Rules:** the right label for 98% of topics overall, 93% on requests held back from tuning.
- **Online stores:** on six new requests, the rules' first run gave the right label for 85% of topics (73 of 86) and found 9 of 13 features. Its misses have been fixed since, so there is no blind score for the current rules. The AI review got 94% (81 of 86) and all 13 features when it was first asked on the live site, and 98% (84 of 86) and 12 of 13 the last time.
- **Scope alerts:** on 16 new conversations, the first run found 17 of 20 changes, with 8 false alarms. On six more with removals in Hinglish, it found 3 of 10 changes, with 1 false alarm. Those have been fixed since, except one miss, so the current rules have no blind score.
- **AI review (Gemini 3.5 Flash-Lite, 54 live reviews):** it found 124 of 125 stated features, against 113 for the rules. It gave the right label for 95% of topics, against 98% for the rules. About $0.004 a review at the paid rate.

All test data was written for this project, so real messages will score lower.

## How it behaves when things go wrong

| Situation | What you see |
|---|---|
| The free-tier limit is reached (429) | One wait if Google says how long and it fits the time budget, then the rule-based review with "AI is busy right now (free tier limit), showing the rule-based review." and **Retry** |
| The AI times out, errors, refuses or returns invalid output twice | The rule-based review with a banner and **Retry** |
| No API key on the server | "Full AI review" is off with the reason; the quick check is selected. The footer says "Rule-based only" |
| The visitor is in the EEA, the UK or Switzerland and Gemini runs on the free tier | The rule-based review; nothing is sent to Google |
| Empty input, a message over 8,000 characters, or a conversation over 40 messages or 20,000 characters | The button is off and a line says why; nothing is sent |
| Rate limit (10 requests a minute) | "Too many analyses in a row", with **Retry** |
| No response in 45 s, or you press **Cancel** | Timeout or cancelled message with **Retry** |
| Server error, or offline | A message with **Retry** and **Use the quick check**, which needs no connection |
| The server's response fails validation in the browser | The rule-based review, built in the browser |

## Privacy

- **Quick check:** runs in the browser. The text is not sent anywhere.
- **AI review:** the text is sent to Google's Gemini API. On the free tier, Google uses submitted text and answers to improve its products, and human reviewers may read them; [Google's terms](https://ai.google.dev/gemini-api/terms) say not to submit sensitive, confidential or personal information. On the paid tier Google does not use them to improve its products and logs them for a limited time to detect misuse. The app shows this under the input.
- **Regions:** the same terms allow only the paid tier for visitors in the EEA, the UK and Switzerland. On the free tier those visitors get the rule-based review, decided from the country Vercel reports for the request. The terms also limit the API to business use by people aged 18 or over.
- **Masking is on by default:** emails and phone numbers become `[email hidden]` / `[phone hidden]` in the browser, before the text leaves it. Names and other details are not masked.
- **On our server:** no database, accounts or analytics. Request text is never logged, only lengths, timings, modes and error codes. An AI answer stays in the server's memory for about ten minutes, keyed by a hash of the input, so repeating an analysis does not spend quota; that answer contains quotes from the text.
- The daily count of AI reviews, the Preview access switch and the chosen kind of review are kept in this browser's `localStorage`. They hold no text.
- Scope alerts, versions and change-request notes are made in the browser. Nothing about them is sent.
- **Recent reviews are off by default.** If you switch on "Keep my reviews on this device", they are saved in this browser's `localStorage`, readable by anyone who uses the device, until you delete them.
- **Uploaded files** are read in the browser. Only their text goes into the input box, and only what you then analyse is used.
- **Read-only links** hold the brief after the `#` in the address, which browsers don't send to any server. Anyone who has the link can read it.
- **My checklist** stays in this browser too. Its points are added after the analysis and are not sent to the AI.
- **Your details** (name, business, contact, logo) stay in this browser's `localStorage` and appear only in the briefs you print or download.
- Your work is kept in this browser tab's `sessionStorage` so a reload does not lose it. **Clear everything** removes it.
- All request and model text is rendered as text, never as HTML.
- The API key is read only on the server and is never sent to the browser.

## More

| | |
|---|---|
| [Submission](docs/SUBMISSION.md) | Everything for Round 3 on one page |
| [Features](docs/FEATURES.md) | What each part does and where to click |
| [Architecture](docs/ARCHITECTURE.md) | How it works and why it is built this way |
| [Eval results](docs/EVAL_RESULTS.md) | Accuracy, measured |
| [Testing](docs/TESTING.md) | What is tested, and the last full run |
| [Design](docs/DESIGN.md) | The design system, before and after |
| [Changes](docs/CHANGES.md) | What changed since the first version |
| [Responsible design](docs/RESPONSIBLE_DESIGN.md) | Privacy, honesty and misuse |
| [Limitations](docs/LIMITATIONS.md) | What it cannot do |
| [Business model](docs/BUSINESS_MODEL.md) · [Roadmap](docs/ROADMAP.md) | Where it could go |
| [User testing script](docs/USER_TESTING.md) | For testing it with real people |

## Disclosures

**Template.** The project was started from `create-next-app` (Next.js 16), first commit. Its default page, styles and README were replaced.

**Hand-written test data.** The 54 requests, 44 conversations, ten scope risk requests and five sample files in `tests/fixtures/`, their labels, and the 17 model answers in `tests/fixtures/recorded/` were written for this project with Claude Code. None of them is a real client message, and none of the answers came from the app’s AI.

**APIs and model**

- **Google Gemini API** (default), over REST with plain `fetch` and no SDK. Model from `GEMINI_MODEL`, default `gemini-3.5-flash-lite`. Uses structured output with a JSON schema and the lowest thinking level the model accepts.
- **Anthropic Messages API** (optional, `AI_PROVIDER=anthropic`), via `@anthropic-ai/sdk`. Model from `ANTHROPIC_MODEL`, default `claude-sonnet-5-5`. Uses structured output (Zod schema), low effort, and server-side refusal fallback.

**Libraries**

| Library | Use |
|---|---|
| Next.js 16 (App Router), React 19 | App and API routes |
| TypeScript (strict) | Language |
| Tailwind CSS 4 | Styling |
| @anthropic-ai/sdk | Model calls when `AI_PROVIDER=anthropic` |
| Zod 4 | Validation at every boundary (request body, model output, API response, session storage) |
| chrono-node | Date extraction |
| mammoth | Text out of Word files, in the browser |
| pdfjs-dist | Text out of PDF files, in the browser |
| lucide-react | Icons |
| radix-ui | Accessible behaviour for dialogs, menus, tabs, tooltips, switches and choices |
| Vitest, Playwright, @axe-core/playwright, tsx | Tests, end-to-end tests, accessibility checks, eval script |
| ESLint with eslint-config-next | Lint |

**Fonts** (Google Fonts, served through `next/font`): Geist and Geist Mono for the app, Newsreader for the client's words.

No other templates, UI kits or copied code were used.

Built with AI coding assistance (Claude Code); all code reviewed and tested by me.

## Contribution statement

This is a solo project. I set the brief, the scope and the design direction, reviewed and tested the work, and made the product decisions.
