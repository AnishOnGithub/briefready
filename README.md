# BriefReady

**Paste a client's project request. See what it confirms, what it leaves vague and what it leaves out, before you quote.**

BriefReady labels every point in a request as **Confirmed**, **Unclear** or **Missing**, ties each one to the exact words it came from, and turns the result into a draft brief, a deliverables checklist and a short, prioritised list of questions to send the client.

- **Live app:** https://briefready-jet.vercel.app
- **Eval results:** [docs/EVAL_RESULTS.md](docs/EVAL_RESULTS.md)
- **How it works:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

![Review screen: the request with highlights on the left, labelled points on the right](docs/screenshots/review.png)

| Client questions with priorities and "Copy as message" | Phone, dark mode |
|---|---|
| ![Questions tab](docs/screenshots/questions.png) | <img src="docs/screenshots/mobile-dark.png" alt="Mobile review in dark mode" width="260"> |

## Use it in 30 seconds

1. Paste a client's message into the box, or click one of the three **samples**.
2. Press **Analyse request** (or **Ctrl/⌘ + Enter**).
3. Read the review. Hover a point to see its words in the request; click a highlight to jump to its point.
4. Fix anything you disagree with: change a label, edit or delete a point, or **Add point**. Your changes only affect your own copy in this tab. A changed point is marked "Edited by you · was missing" with a **Reset** button, and anything you confirm yourself appears in the brief as "(confirmed by you)", so it is never passed off as the client's words.
5. Use the tabs at the bottom: **Draft brief**, **Deliverables checklist**, **Client questions**. Copy as plain text or Markdown, download a `.md`, or print to PDF. **Copy as message** turns the questions into an email (Friendly or Formal).
6. When the client answers, paste the reply under **Client replied?** and merge it. Points it settles move to Confirmed, marked "from client reply".

Press **?** for keyboard shortcuts.

## The three improvements

Each one is visible in the UI and measured by `npm run eval` ([results](docs/EVAL_RESULTS.md)).

| | What it does | Where you see it | How it is measured |
|---|---|---|---|
| **1. Quote grounding** | Every point must quote the request. Quotes are checked in code (exact match, then a normalised match that ignores case, curly quotes, dashes and spacing) and stored as character offsets. A point whose quote is not found becomes **Unclear** with a "Quote not found, please check" badge; a point with no quote is dropped. | Highlights in the request, "N of N quotes verified" under the readiness meter, the badge on downgraded points. | Confirmed points without a matching quote: **0** in every review the eval runs, including a hand-written answer that invents 4 quotes. The eval fails above 0. |
| **2. Project-type checklists** | The request is classified as website, mobile app, web app, design/branding, content or other (rules first, model as tie-breaker). Each type has a checklist of what a quote needs; anything not covered becomes **Missing**. | The **Project type** dropdown (changing it re-runs the checklist), points tagged "Checklist". | Each checklist topic is compared with a hand label, on 46 written requests. A third of the newer ones are held back from tuning and reported apart. |
| **3. Client questions** | 5 to 8 questions, P1 (needed to quote) to P3 (nice to know), at most 20 words each, each linked to the points it resolves. | The **Client questions** tab, "resolves …" links, Friendly/Formal **Copy as message**. | Count ≤ 8, every question ≤ 20 words, every open P1/P2 point covered, sorted by priority: the eval fails on any fault. |

The model answers used by the eval are **hand-written** in the exact JSON shape a model must return; no model produced them. Real answers recorded with `npm run eval -- --record` are kept apart, in `tests/fixtures/recorded-live/`.

## Setup

Requires Node.js 20 or later.

```bash
npm install
```

```bash
cp .env.example .env.local
```

Get a free Gemini key at https://aistudio.google.com/apikey and put it in `.env.local`:

```
GEMINI_API_KEY=your-key
```

```bash
npm run dev
```

Open http://localhost:3000. The footer says **AI ready (Gemini)**, or **Rule-based only** when no key is set. Without a key everything still works; every review is then the rule-based one.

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
2. In **Project → Settings → Environment Variables**, add `AI_PROVIDER` and `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`).
3. Deploy, then open `/api/health` on the deployed URL: it should say `"aiConfigured":true,"provider":"gemini"`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | Next.js route types, then `tsc --noEmit` (strict) |
| `npm run lint` | ESLint |
| `npm test` | Vitest: unit tests and API route tests (the model is mocked) |
| `npm run check` | typecheck + lint + test (run before every commit) |
| `npm run e2e` | Playwright: the core flow, edits surviving re-analysis, and the fallbacks when AI is not available |
| `npm run eval` | Scores the rules on every labelled request, tests the guards with 16 hand-written answers, scores any saved live answers, and writes `docs/EVAL_RESULTS.md`. No network |
| `npm run eval -- --record` | Asks the configured AI for every fixture and saves its answers with provider, model and date. It paces itself for a free tier; run it again to resume |

## How it behaves when things go wrong

| Situation | What you see |
|---|---|
| The free-tier limit is reached (429) | One wait if Google says how long and it fits the time budget, then the rule-based review with "AI is busy right now (free tier limit), showing the rule-based review." and **Retry** |
| The AI times out, errors, refuses or returns invalid output twice | The rule-based review with a banner and **Retry** |
| No API key on the server | The rule-based review; the footer says "Rule-based only" |
| The visitor is in the EEA, the UK or Switzerland and Gemini runs on the free tier | The rule-based review; nothing is sent to Google |
| Request empty or over 8,000 characters | Inline message; nothing is sent |
| Rate limit (10 requests a minute) | "Too many analyses in a row", with **Retry** |
| No response in 45 s, or you press **Cancel** | Timeout or cancelled message with **Retry** |
| Offline | Offline message with **Retry** |
| The server's response fails validation in the browser | The rule-based review, built in the browser |

## Privacy

- **AI review:** the text is sent to Google's Gemini API. On the free tier, Google uses submitted text and answers to improve its products, and human reviewers may read them; [Google's terms](https://ai.google.dev/gemini-api/terms) say not to submit sensitive, confidential or personal information. On the paid tier Google does not use them to improve its products and logs them for a limited time to detect misuse. The app shows this above the input.
- **Regions:** the same terms allow only the paid tier for visitors in the EEA, the UK and Switzerland. On the free tier those visitors get the rule-based review, decided from the country Vercel reports for the request. The terms also limit the API to business use by people aged 18 or over.
- **Masking is on by default:** emails and phone numbers become `[email hidden]` / `[phone hidden]` in the browser, before the text leaves it. Names and other details are not masked.
- **On our server:** no database, accounts or analytics. Request text is never logged, only lengths, timings, modes and error codes. An AI answer stays in the server's memory for about ten minutes, keyed by a hash of the input, so repeating an analysis does not spend quota; that answer contains quotes from the text.
- Your work is kept in this browser tab's `sessionStorage` so a reload does not lose it. **Clear everything** removes it.
- All request and model text is rendered as text, never as HTML.
- The API key is read only on the server and is never sent to the browser.

## Known limitations

- **English only.** The vague-word list, date parsing and checklists are written for English (UK date order).
- **One request at a time**, no saved projects or history beyond the current tab.
- **AI quality depends on the provider.** The quote check guarantees nothing is Confirmed without a matching quote; it cannot guarantee the model notices everything, or labels every quoted point correctly.
- **Quote grounding cannot catch an injected fact that is really in the text.** If a pasted request contains "budget £50,000", that is a real quote. Instructions inside the request are treated as data and ignored, but you should still read the request yourself.
- **The AI review has not been measured yet** unless `docs/EVAL_RESULTS.md` has a live section. The rule-based scores use requests and labels written by the author of the app, so they are optimistic.
- **The rate limit is per server instance.** On Vercel each instance keeps its own in-memory count, so it is a guard against accidents, not abuse protection.
- **A model call that takes the full 35 seconds leaves no time to retry** within the request budget; the app falls back to the rule-based review.
- **The rule-based review is cautious.** It marks topics it can see mentioned as Unclear rather than claiming they are confirmed.
- **The answer cache is per server instance**, like the rate limit.

## Disclosures

**Template.** The project was started from `create-next-app` (Next.js 16), first commit. Its default page, styles and README were replaced.

**Hand-written test data.** The 16 request fixtures, their labels and the model answers in `tests/fixtures/recorded/` were written by hand, not produced by a model.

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
| lucide-react | Icons |
| radix-ui | Accessible behaviour for dialogs, menus, tabs, tooltips and segmented controls |
| Vitest, Playwright, @axe-core/playwright, tsx | Tests, end-to-end tests, accessibility checks, eval script |
| ESLint with eslint-config-next | Lint |

**Fonts** (Google Fonts, served through `next/font`): Geist and Geist Mono.

No other templates, UI kits or copied code were used.

Built with AI coding assistance (Claude Code); all code reviewed and tested by me.

## Contribution statement

This is a solo project. I set the brief, the scope and the design direction, reviewed and tested the work, and made the product decisions.
