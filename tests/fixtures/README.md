# Test data

| Folder | What it holds |
|---|---|
| `requests/` | Client requests **written for this project**, each `"source": "written"` |
| `requests/online-store/` | Six written requests for online stores, labelled before that project type was built |
| `requests/real/` | Real client messages with names and contact details removed, each `"source": "real-anonymised"`. Empty until some are added |
| `threads/` | Written conversations with the scope changes a careful reader would expect to be warned about |
| `risk/` | Ten written requests with the scope risk level and warning signs a careful reader would give them, labelled before the rule existed |
| `client-owned/` | Sixteen written requests, seven of them in Hinglish: in twelve the client handles SEO, maintenance, hosting or content, or does not need it; in four these are only named. Labelled before the rule existed |
| `files/` | One written request as `.txt`, `.md`, `.docx` and `.pdf`, and a PDF that holds only a picture |
| `recorded/` | Hand-written answers in the shape a model must return, for the first 16 requests and request 47. **No model produced them** |
| `recorded-live/` | Real answers from an AI provider, saved by `npm run eval -- --record` with provider, model and date |
| `served/` | Finished AI reviews of the same requests, as a running copy of the site returned them, saved by `scripts/record-served.ts`. The token counts come from that site's own log |

Written requests are never described as real ones, and hand-written answers are never mixed with live ones in a result.

## How requests are labelled

`expected` has one entry for each checklist topic of the project type:

- **confirmed**: the text gives an answer you could price against. `quote` is the evidence. A budget without a currency (“50k”, “3 lakh”) is not such an answer: it is **unclear**. That has been the rule since 28 December 2026. Eight budgets labelled confirmed before then were relabelled, and the budget of request 48, which was not scored, now is.
- **unclear**: the text touches the topic, but the answer is vague, approximate, partial or hedged.
- **missing**: the text says nothing about it. Asking "how much would it cost?" is not a budget.

Payment terms, revision rounds and ownership were added to every request on 28 December 2026. Clients hardly ever mention them, so nearly all of those labels are **missing**. They are scored in a row of their own: counted with the rest they would lift every score without the app having improved.

`features` lists the things the product must do, in the client's words. Hedged ones are `unclear`.
`budget` and `date` hold the value a correct reading gives. For a festival, `date` is the next occurrence, which the app may only suggest.
`notScored` names topics two careful people could label differently. They are left out of the scores rather than guessed.

A request with `me` is a chat export, and `me` is the freelancer's name in it. It is read as a conversation, so only the client's messages count.

Conversations list who wrote each message (media placeholders such as `<Media omitted>` are not messages), after how many messages the brief is agreed, and each change that follows: its type, the message, the client's words, and the value before and after.

All dates are read as if today were 21 December 2026.

`"holdout": true` marks a third of the newer requests. The rules were not tuned on them: only their totals are looked at, and they are reported separately.

The labels were written by the same author as the code, by reading each text before running anything on it. That still favours the app compared with labels from strangers.

## How scope risk is labelled

`signs` lists the warning signs in the request: `small_job` ("quick", "small job", "should be easy"), `simple_many` ("simple" with four or more features), `exposure`, `unlimited`, `clone` ("like Amazon"), `anyone_can` ("my nephew can do it"), `urgent`, `rush_no_budget` (a festival or ASAP deadline and no budget), `low_budget` (five or more features for very little money), `no_budget_no_deadline` and `many_unclear` (more Unclear points than Confirmed ones). `level` follows from their number: low (0 or 1), medium (2), high (3 or more).

## How the client's own tasks are labelled

A topic is **confirmed** when the client says who handles it (`value` is `client`) or that it is not needed (`not_needed`), and `quote` is the whole statement. It must then stand under Out of scope as “Not included”, and no question may ask about it. A topic that is only named (“SEO”, “basic SEO setup”), asked about (“should we handle SEO ourselves?”) or hedged (“maybe we will…”) is **unclear**. They are scored apart from the other requests, because they were written to test one rule.

## Adding a real message

1. Replace names, companies, places that identify someone, emails, phone numbers and links.
2. Save it as `requests/real/<number>-<short-name>.json` with `"source": "real-anonymised"` and the same fields as the others.
3. Run `npm test`: it checks the format, that every quote is in the text, and that no email address or phone number was left in.
