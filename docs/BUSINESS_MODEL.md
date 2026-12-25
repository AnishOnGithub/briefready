# Business model

A proposal, not a running business. No payment is taken, there are no accounts, and no one has been asked yet whether they would pay these prices.

## Who pays, and for what

Freelancers and small studios lose money in two places: quoting a request they misread, and doing extra work that slipped in after the agreement. The free quick check helps with the first. Pro is for the second, and for people who quote often.

| | Free | Pro | Team |
|---|---|---|---|
| Price | ₹0 | ₹499 a month | ₹1,499 a month, up to 5 people |
| Quick check and all outputs | ✓ | ✓ | ✓ |
| AI review and flags | 3 a day | Unlimited | Unlimited |
| Conversations, scope alerts, change notes | – | ✓ | ✓ |
| Shared checklists, team briefs, seats | – | – | Roadmap |

One change request that gets paid instead of absorbed should cover more than a year of Pro.

## What an AI review costs

**This is an estimate.** `npm run eval -- --record` saves the real token counts, and `docs/EVAL_RESULTS.md` will show the cost per request once it has been run with a key.

| | Assumed | At Gemini's paid price for `gemini-3.5-flash-lite` |
|---|---|---|
| Input | 3,000 tokens (the prompt is about 8,000 characters, plus the answer format) | $0.30 per million → $0.0009 |
| Output, with thinking | 1,000 to 3,000 tokens (hand-written answers average 2,150 characters) | $2.50 per million → $0.0025 to $0.0075 |
| **One review** | | **about $0.003 to $0.008, or ₹0.30 to ₹0.75 at ₹90 to the dollar** |

A Pro user who runs 200 AI reviews a month would cost ₹60 to ₹150. "Unlimited" would need a fair-use limit.

The quick check, scope alerts, versions and notes run in the user's browser and cost nothing, however often they are used. That is what makes a useful free plan affordable.

## Before charging anyone

1. Move to Gemini's paid tier, so that client text is not used to improve Google's products and visitors in the EEA, the UK and Switzerland can use the AI review.
2. Add accounts: the daily limit is only a count in the browser today.
3. Measure the AI review's accuracy on real messages.
4. Ask 10 to 20 freelancers what they would pay. Hosting, payment fees, tax and support are not in the numbers above.
