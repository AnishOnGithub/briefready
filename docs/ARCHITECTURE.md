# Architecture

BriefReady is one Next.js App Router app with two API routes. There is no database. The server keeps recent AI answers in memory for about ten minutes and nothing else.

## Flow

```mermaid
flowchart TD
  U[User pastes request] --> C[Browser: RequestInput]
  C -->|optional| R0[Mask emails and phones]
  R0 --> P[POST /api/analyze<br/>45 s timeout, Cancel]
  C --> P

  subgraph Server ["Server (Node.js runtime)"]
    P --> RL{Rate limit<br/>10 / min}
    RL -->|over| E429[429 rate_limited]
    RL --> V{Zod: body valid?}
    V -->|no| E400[400 invalid_request]
    V --> RULES[Rules first:<br/>vague-word lexicon, chrono-node dates,<br/>amounts, project-type signals]
    RULES --> KEY{Key set, and allowed<br/>in this country?}
    KEY -->|no| RO[rules_only]
    KEY -->|yes| CACHE{Same input in<br/>the last 10 min?}
    CACHE -->|yes| QC
    CACHE -->|no| M[Provider: Gemini or Claude<br/>structured output, request wrapped as data<br/>rule hints + 2 examples]
    M -->|invalid output, 429, 5xx| RETRY[One retry: sends the validation error back,<br/>or waits as long as the provider asks]
    RETRY --> M
    M -->|still failing, or no time left| RO
    M --> ZOD[Zod: model output]
    ZOD --> QC[Quote check:<br/>exact, then normalised match,<br/>not found → Unclear, no quote → dropped]
    RO --> QC
    QC --> NET[Safety net: stated dates, amounts<br/>and vague words the model missed,<br/>reply facts by rule]
    NET --> CL[Checklist merge for the project type:<br/>uncovered fields → Missing]
    CL --> Q[Questions: P1–P3, ≤ 8, ≤ 20 words,<br/>each linked to the points it resolves]
    Q --> S[Summary from Confirmed points only]
    S --> OUT[Zod: AnalysisResult]
  end

  OUT --> B[Browser: Zod-validate the response<br/>invalid → rules-only review built locally]
  B --> UI[Review: highlights ↔ points,<br/>edit / relabel / delete / add]
  UI --> D[Re-derived live from the edited points:<br/>brief, checklist, questions, readiness]
  D --> X[Copy plain / Markdown, .md, print,<br/>Copy as message]
  UI --> SS[(sessionStorage<br/>this tab only)]
```

## Why it is built this way

**Rules first, model second, code last.** Deterministic rules find what can be found without a model: vague words ("quickly", "modern", "maybe"), dates, money and project-type signals. They are passed to the model as hints and also used afterwards as a safety net. The model does the reading that rules cannot. Code then has the final say: it checks every quote against the text, merges the checklist, writes the questions' structure and builds the summary. The model never writes the summary, so the brief can only contain Confirmed points.

**Grounding is enforced, not requested.** The prompt asks for exact quotes, but the guarantee comes from `lib/quote-check.ts`: a point can only stay Confirmed if its quote is found in the request or reply. Offsets are stored, which is what makes the two-way highlight links possible.

**Every boundary is validated with Zod:** the request body, the model's output (structured output plus a second Zod parse), the API response in the browser, and the sessionStorage contents when restoring a tab.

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
| `lib/rules.ts`, `lib/vague-terms.ts`, `lib/dates.ts`, `lib/project-type.ts` | Rule layer |
| `lib/quote-check.ts` | Exact and normalised quote matching with offsets |
| `lib/checklists.ts`, `lib/merge.ts` | Per-type checklists and the Missing merge |
| `lib/questions.ts` | Question selection, grouping, priority and limits |
| `lib/brief.ts`, `lib/readiness.ts` | Brief, checklist, message text and readiness verdict |
| `lib/schemas.ts` | All Zod schemas |
| `lib/api-client.ts`, `lib/use-briefready.ts` | Browser fetch with timeout and error kinds; app state |
| `components/` | UI |
| `tests/unit`, `tests/route`, `tests/e2e` | Vitest unit and route tests, Playwright test |
| `tests/fixtures`, `scripts/eval.ts`, `scripts/score.ts`, `scripts/record.ts` | Labelled requests and conversations, 16 hand-written answers, the eval with its scoring rules, and the recorder for live answers |
