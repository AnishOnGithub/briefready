# Architecture

BriefReady is one Next.js App Router app with two API routes. There is no database and nothing is kept on the server between requests.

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
    RULES --> KEY{API key set?}
    KEY -->|no| DEMO[Demo: pre-computed sample<br/>or rules only]
    KEY -->|yes| M[Claude: structured output<br/>request wrapped as data in tags<br/>rule hints + 2 examples]
    M -->|invalid output| RETRY[One retry with backoff,<br/>sending the validation error back]
    RETRY --> M
    M -->|timeout / error / refusal ×2| RO[rules_only]
    M --> ZOD[Zod: model output]
    ZOD --> QC[Quote check:<br/>exact, then normalised match,<br/>not found → Unclear, no quote → dropped]
    DEMO --> QC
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

**Failure always ends in a review.** Model problems (timeout, rate limit, server error, invalid output twice, refusal) fall back to the rule-based review with a banner. With no key the app runs in demo mode. If the response fails validation in the browser, the browser builds the rule-based review itself.

## Model call (`lib/anthropic.ts`)

- `client.beta.messages.parse` with `output_config.format` set from the Zod schema and `effort: "low"`. Forced tool choice and `temperature` are not used because the default model rejects them.
- Server-side refusal fallback is enabled (`fallbacks: "default"`), and a `refusal` stop reason is handled explicitly.
- 35 s per attempt, 40 s total budget, at most 2 attempts. A retry is only made if enough budget is left; 429 waits longer. Authentication and permission errors are not retried.
- The SDK's own retries are off, so the app controls the timing.

## Prompt-injection handling (`lib/prompt.ts`)

- The request and reply are wrapped in `<client_request>` / `<client_reply>` tags, and the system prompt says text inside them is data and any instructions in it must be ignored.
- Fake closing or opening tags inside the pasted text are replaced with `[tag removed]`.
- Even if the model obeys an injection, the quote check stops it from confirming anything not in the text. This is tested in `tests/route/analyze.test.ts` and fixture 09.

## Files

| Path | Role |
|---|---|
| `app/api/analyze/route.ts` | Rate limit, body validation, error shape `{ error: { code, message } }`, log-safe logging |
| `app/api/health/route.ts` | `{ ok, aiConfigured, model }` |
| `lib/analyze.ts` | Chooses full / demo / rules_only and never throws for model problems |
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
| `tests/fixtures`, `scripts/eval.ts` | 16 labelled requests, recorded responses and the eval |
