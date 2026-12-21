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
4. Fix anything you disagree with: change a label, edit or delete a point, or **Add point**. Your changes only affect your own copy in this tab. A changed point is marked "Changed by you · was missing" with a **Reset** button, and anything you confirm yourself appears in the brief as "(confirmed by you)", so it is never passed off as the client's words.
5. Use the tabs at the bottom: **Draft brief**, **Deliverables checklist**, **Client questions**. Copy as plain text or Markdown, download a `.md`, or print to PDF. **Copy as message** turns the questions into an email (Friendly or Formal).
6. When the client answers, paste the reply under **Client replied?** and merge it. Points it settles move to Confirmed, marked "from client reply".

Press **?** for keyboard shortcuts.

## The three improvements

Each one is visible in the UI and measured by `npm run eval` ([results](docs/EVAL_RESULTS.md)).

| | What it does | Where you see it | How it is measured |
|---|---|---|---|
| **1. Quote grounding** | Every point must quote the request. Quotes are checked in code (exact match, then a normalised match that ignores case, curly quotes, dashes and spacing) and stored as character offsets. A point whose quote is not found becomes **Unclear** with a "Quote not found, please check" badge; a point with no quote is dropped. | Highlights in the request, "N of N quotes verified" under the readiness meter, the badge on downgraded points. | Confirmed points without a matching quote after the check: **0** across 16 fixtures, including one where the model output invents 4 quotes. |
| **2. Project-type checklists** | The request is classified as website, mobile app, web app, design/branding, content or other (rules first, model as tie-breaker). Each type has a checklist of what a quote needs; anything not covered becomes **Missing**. | The **Project type** dropdown (changing it re-runs the checklist), points tagged "Checklist". | Recall of hand-labelled gaps per request and overall: **97%** with the checklist vs 39% from the model output alone. |
| **3. Client questions** | 5 to 8 questions, P1 (needed to quote) to P3 (nice to know), at most 20 words each, each linked to the points it resolves. | The **Client questions** tab, "resolves …" links, Friendly/Formal **Copy as message**. | Count ≤ 8, every question ≤ 20 words, every open P1/P2 point covered, sorted by priority: **16/16** fixtures pass. |

The model responses used by the eval are **hand-written** in the model's exact JSON format, because no API key was available while building; see the note at the top of [EVAL_RESULTS.md](docs/EVAL_RESULTS.md). Run `npm run eval -- --record` with a key to replace them with real responses.

## Setup

Requires Node.js 20 or later.

```bash
npm install
```

```bash
cp .env.example .env.local
```

Put your Anthropic API key in `.env.local`:

```
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-sonnet-5-5   # optional, this is the default
```

```bash
npm run dev
```

Open http://localhost:3000.

**Without a key** the app runs in demo mode: the three samples show a pre-computed analysis, and any other text gets the rule-based review. The footer shows which mode you are in (`GET /api/health`).

### Deploy to Vercel

1. Push the repository to GitHub and import it in Vercel (framework: Next.js, no settings to change).
2. In **Project → Settings → Environment Variables**, add `ANTHROPIC_API_KEY` (and optionally `ANTHROPIC_MODEL`).
3. Deploy, then open `/api/health` on the deployed URL: it should say `"aiConfigured": true`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm run lint` | ESLint |
| `npm test` | Vitest: unit tests and API route tests (the model is mocked) |
| `npm run check` | typecheck + lint + test (run before every commit) |
| `npm run e2e` | Playwright: paste → analyse (mocked API) → edit → change label → copy brief, asserting the clipboard holds "To be confirmed" |
| `npm run eval` | Runs the 16 fixtures through the real pipeline and writes `docs/EVAL_RESULTS.md`. `--record` saves live model responses (needs a key); `--offline` forces recorded responses |

## How it behaves when things go wrong

| Situation | What you see |
|---|---|
| The model times out, errors, refuses or returns invalid output twice | The rule-based review, with the banner "AI analysis unavailable, showing rule-based review." and **Retry** |
| No API key on the server | Demo mode (pre-computed samples, rule-based review for other text) |
| Request empty or over 8,000 characters | Inline message; nothing is sent |
| Rate limit (10 requests a minute) | "Too many analyses in a row", with **Retry** |
| No response in 45 s, or you press **Cancel** | Timeout or cancelled message with **Retry** |
| Offline | Offline message with **Retry** |
| The server's response fails validation in the browser | The rule-based review, built in the browser |

## Privacy

- Nothing is stored on the server. There is no database, no accounts and no analytics.
- Request text is never logged; the server logs only lengths, timings, modes and error codes.
- With an API key, the request is sent to Anthropic's API for analysis.
- **Mask emails & phone numbers before sending** replaces them with `[email hidden]` / `[phone hidden]` in the browser before the request leaves it.
- Your work is kept in this browser tab's `sessionStorage` so a reload does not lose it. **Clear everything** removes it.
- All request and model text is rendered as text, never as HTML.
- The API key is read only on the server and is never sent to the browser.

## Known limitations

- **English only.** The vague-word list, date parsing and checklists are written for English (UK date order).
- **One request at a time**, no saved projects or history beyond the current tab.
- **AI quality depends on the provider.** The quote check guarantees nothing is Confirmed without a matching quote; it cannot guarantee the model notices everything, or labels every quoted point correctly.
- **Quote grounding cannot catch an injected fact that is really in the text.** If a pasted request contains "budget £50,000", that is a real quote. Instructions inside the request are treated as data and ignored, but a judge reading the review should still read the request.
- **The eval's model responses are hand-written**, so the "model alone" baseline reflects those, not a real model. Gap recall is measured against labels written by the same person who wrote the checklists, so it is optimistic.
- **The rate limit is per server instance.** On Vercel each instance keeps its own in-memory count, so it is a guard against accidents, not abuse protection.
- **A model call that takes the full 35 seconds leaves no time to retry** within the request budget; the app falls back to the rule-based review.
- **Demo mode covers only the three samples.** Other text gets the rule-based review, which is cautious: it marks topics it can see mentioned as Unclear rather than claiming they are confirmed.
- **Reply merging without the model reads only dates and amounts** from the reply. With the model, the whole reply is analysed.
- Re-analysing a reply keeps your edits to points that come back unchanged; points the model re-numbers are treated as new.

## Disclosures

**AI assistance.** The code, tests, fixtures and documentation in this repository were written with AI assistance (Claude Code, Anthropic) and reviewed by me. The commit history shows the work step by step.

**Template.** The project was started from `create-next-app` (Next.js 16), first commit. Its default page, styles and README were replaced.

**Hand-written test data.** The 16 request fixtures, their labels, the recorded model responses in `tests/fixtures/recorded/` and the demo analyses in `lib/demo-data.ts` were written by hand (with AI assistance), not produced by a model.

**APIs and model**

- Anthropic Messages API, via `@anthropic-ai/sdk`. Model from `ANTHROPIC_MODEL`, default `claude-sonnet-5-5`. Uses structured output (Zod schema), low effort, and server-side refusal fallback.

**Libraries**

| Library | Use |
|---|---|
| Next.js 16 (App Router), React 19 | App and API routes |
| TypeScript (strict) | Language |
| Tailwind CSS 4 | Styling |
| @anthropic-ai/sdk | Model calls |
| Zod 4 | Validation at every boundary (request body, model output, API response, session storage) |
| chrono-node | Date extraction |
| lucide-react | Icons |
| Vitest, Playwright, tsx | Tests, end-to-end test, eval script |
| ESLint with eslint-config-next | Lint |

**Fonts** (Google Fonts, served through `next/font`): Fraunces, IBM Plex Sans, IBM Plex Mono.

No other templates, UI kits or copied code were used.

## Contribution statement

This is a solo project. I set the brief, the scope and the design direction, reviewed and tested the work, and made the product decisions. Implementation was done with Claude Code as described under Disclosures.
