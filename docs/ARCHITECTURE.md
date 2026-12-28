# Architecture

BriefReady is one Next.js App Router app with two API routes. There is no database. The server keeps recent AI answers in memory for about ten minutes and nothing else.

## Flow

```mermaid
flowchart TD
  U[User pastes a message or a conversation] --> TP[Thread parser<br/>WhatsApp, email, Client/Me lines<br/>user corrects the split]
  TP --> MASK[Mask emails and phones]
  MASK --> PLAN{Which review?}
  PLAN -->|Quick check, or daily limit used| LOCAL[Rule engine<br/>in the browser]
  PLAN -->|Full AI review| P[POST /api/analyze]

  subgraph Server ["Server (Node.js runtime)"]
    P --> V{Rate limit, then<br/>Zod: body valid?}
    V -->|no| E4[429 or 400]
    V -->|yes| RULES[Rule engine<br/>vague words, dates, money, features,<br/>evidence per checklist topic]
    RULES --> KEY{Key set, and allowed<br/>in this country?}
    KEY -->|no| QC
    KEY -->|yes| M[Provider layer: Gemini or Claude<br/>answer cache, one retry, Zod]
    M -->|failed| QC
    M --> QC[Quote check<br/>exact, normalised, then closest passage,<br/>inside one client message]
    QC --> NET[Safety net and timeline<br/>facts the AI missed, latest answer wins]
    NET --> CUR[Currency check<br/>a budget without one → Unclear]
    CUR --> CL[Checklist merge<br/>nothing said → Missing]
    CL --> CONF[Confidence layer<br/>AI and rules disagree → Check this]
    CONF --> Q[Questions and summary, by code]
  end

  LOCAL --> UI
  Q --> UI[Review in the browser<br/>quotes checked again, edits, relabels]
  UI --> OUT[Brief, checklist, questions,<br/>readiness: derived on every change]
  OUT --> AG[Mark as agreed: version 1, 2, …]
  NEW[New client message] --> SC[Scope engine: rules only]
  AG --> SC
  SC --> AL[Alerts: added, changed, removed<br/>and a change-request note]
  AL -->|accept| UI
  UI --> SS[(sessionStorage<br/>this tab only)]
  UI -.->|only if switched on| LS[(localStorage<br/>recent reviews, your details, my checklist)]
```

The quick check runs the same pipeline as the server, from the rule engine to the questions, without the provider and confidence steps.

## Why it is built this way

**Rules first, model second, code last.** Deterministic rules find what can be found without a model: vague words ("quickly", "modern", "maybe"), dates, money and project-type signals. They are passed to the model as hints and also used afterwards as a safety net. The model does the reading that rules cannot. Code then has the final say: it checks every quote against the text, merges the checklist, writes the questions' structure and builds the summary. The model never writes the summary, so the brief can only contain Confirmed points.

**Grounding is enforced, not requested.** The prompt asks for exact quotes, but the guarantee comes from `lib/quote-check.ts`: a point can only stay Confirmed if its quote is found in the request or reply. Offsets are stored, which is what makes the two-way highlight links possible. Models sometimes drop or swap a small word, so a quote that is not found as written is matched to the closest passage: at least 85% of the words on both sides, in the same order. The client's real text then replaces the quote. A difference in an amount, a date, a negation or a hedge is never forgiven, nor is a word the client did not use.

**A conversation is one text with ranges.** The client's messages are joined, and each keeps its start and end. Everything written for a single message works unchanged, and two extra rules apply: a quote must lie inside one client message, and the freelancer's messages are sent to the AI as context but can never be quoted. For topics with one answer (deadline, budget, pages, platforms) the latest clear answer wins and the earlier ones stay on the point as its history.

**Scope alerts use no AI.** Each new message is read by the same parsers as the review, and values are compared with values: "1 March 2027" against "by 1st March" is no change. That makes the check instant, free, private and repeatable, and every alert carries the client's words. The price is wording the rules do not know, which they miss.

**Flags come from disagreement, not from the model's own opinion of itself.** A point gets "Check this" when the AI and the rules read it differently, when a Confirmed point is hedged, when the quote only matched loosely, or when a fact the AI missed was added by a rule (`lib/confidence.ts`). The label itself is never changed.

**The plan limit is not a lock.** It is a demo in `localStorage` that the server knows nothing about. Real limits would need accounts.

**A shared brief lives in its link.** `lib/share.ts` packs the brief as JSON, compresses it with the browser's `CompressionStream` and puts it after `/brief#b=`. The page at `/brief` is static and the same for everyone. What a link holds is untrusted: it is checked with Zod, limited in size before and while it is unpacked, and shown only as text.

**Every boundary is validated with Zod:** the contents of a shared link, the request body, the model's output (structured output plus a second Zod parse), the API response in the browser, the sessionStorage contents when restoring a tab, and everything read from localStorage.

**The user's edits are the source of truth.** After analysis the browser holds the list of points. The brief, checklist, questions and readiness score are derived from that list on every change, so an edit or relabel is reflected everywhere at once.

**Failure always ends in a review.** Model problems (timeout, rate limit, server error, invalid output twice, refusal) fall back to the rule-based review with a banner. With no key every review is rule-based. If the response fails validation in the browser, the browser builds the rule-based review itself.

## Providers (`lib/ai/`)

- `provider.ts` picks the provider from `AI_PROVIDER` and decides whether this visitor may use it. An unknown value means rule-based only, so text never goes to a provider nobody chose.
- `gemini.ts` calls `generateContent` over REST with plain `fetch`. The request follows Google's published API definition: `generationConfig.responseFormat.text` carries the JSON schema, built from the same Zod schema as everything else (`gemini-schema.ts`). Temperature is not sent because current models ignore it.
- `anthropic.ts` uses the SDK, loaded only when it is chosen.
- Adapters only translate requests, answers and errors. `call.ts` is shared: 35 s per attempt, 40 s in total, at most 2 attempts, Zod validation, one repair. A 429 waits as long as the provider asks if that fits the budget; a used-up daily quota, a bad key and a refusal are not retried.
- `cache.ts` keeps up to 50 answers for about ten minutes, keyed by a hash of provider, model and prompt.
- `region.ts` lists the countries where Google's terms require the paid tier.

## Prompt-injection handling (`lib/prompt.ts`)

- The request and reply are wrapped in `<client_request>` / `<client_reply>` tags, and the system prompt says text inside them is data and any instructions in it must be ignored.
- Fake closing or opening tags inside the pasted text are replaced with `[tag removed]`.
- Even if the model obeys an injection, the quote check stops it from confirming anything not in the text. This is tested in `tests/route/analyze.test.ts` and fixture 09.

## Files

| Path | Role |
|---|---|
| `app/api/analyze/route.ts` | Rate limit, body validation, error shape `{ error: { code, message } }`, log-safe logging |
| `app/api/health/route.ts` | `{ ok, aiConfigured, provider, model }`, plus `tier: "paid"` or `unavailable: "region"` when they apply |
| `lib/analyze.ts` | Chooses full or rules_only and never throws for model problems |
| `lib/ai/`, `lib/config.ts` | AI providers, the shared model call, answer cache, regional rule, settings |
| `lib/pipeline.ts` | Model output → quote check → safety net → checklist → questions → summary |
| `lib/rules.ts`, `lib/evidence.ts`, `lib/features.ts`, `lib/money.ts`, `lib/dates.ts`, `lib/holidays.ts`, `lib/vague-terms.ts`, `lib/project-type.ts` | Rule engine |
| `lib/currency.ts` | A budget without a currency is Unclear, from the rules and from the AI alike; amounts as shown in alerts and notes |
| `lib/removals.ts` | What a Hinglish message takes out ("ki zarurat nahi", "hata do") |
| `lib/exclusions.ts` | The Out of scope list, and which AI suggestions repeat something |
| `lib/risk.ts`, `lib/risk-config.ts` | Scope risk and its thresholds |
| `lib/confidence.ts` | "Check this" flags |
| `lib/thread.ts`, `lib/timeline.ts` | Reading a conversation, and what changed inside it |
| `lib/scope.ts`, `lib/versions.ts` | Changes after an agreement, the change-request note, agreed versions and their differences |
| `lib/plans.ts`, `lib/use-plan.ts` | The plan demo, its local count, and the open preview until 31 December 2026 |
| `lib/saved-reviews.ts`, `lib/own-checklist.ts`, `lib/local-store.ts` | What is kept in this browser: recent reviews and your own checklist |
| `lib/share.ts`, `app/brief/page.tsx` | The read-only link and its page |
| `lib/read-file.ts` | Text out of .txt, .md, .docx and .pdf, in the browser |
| `lib/answers.ts`, `lib/our-words.ts` | Short answers in a reply, matched to the question they stand under; our own questions are never read as the client's words |
| `lib/carry-over.ts` | Keeping the user's edits through a new analysis |
| `lib/quote-check.ts` | Quote matching with offsets: exact, normalised, then the closest passage |
| `lib/safety-net.ts` | The points the rules found and the AI did not |
| `lib/additions.ts` | Additions asked for as a question or a request, after an agreement |
| `lib/main-goal.ts` | Tells a project's name from its goal |
| `lib/settled.ts` | Keeps questions from asking for what is already confirmed |
| `lib/checklists.ts`, `lib/merge.ts` | Per-type checklists and the Missing merge |
| `lib/questions.ts` | Question selection, grouping, priority and limits |
| `lib/brief.ts`, `lib/readiness.ts` | Brief, checklist, message text and readiness verdict |
| `lib/schemas.ts` | All Zod schemas |
| `lib/api-client.ts`, `lib/use-briefready.ts` | Browser fetch with timeout and error kinds; app state |
| `components/Workspace.tsx` | The three-column review; the other components are its parts. `components/ui/` holds the design system |
| `tests/unit`, `tests/route`, `tests/e2e` | Vitest unit and route tests, Playwright test |
| `tests/fixtures`, `scripts/eval.ts`, `scripts/score.ts`, `scripts/score-threads.ts`, `scripts/record.ts`, `scripts/record-served.ts` | Labelled requests and conversations, 17 hand-written answers, 54 live reviews, the eval with its scoring rules, and the recorders for live answers and reviews |
| `scripts/smoke-live.ts` | Every feature once on a running site, in a real browser |
