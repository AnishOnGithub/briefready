# Design

The goal was a quiet, precise tool in the class of Linear, Stripe and Vercel: the client's words and the points are the interface, and everything else stays out of the way.

## Before and after

| Before | After |
|---|---|
| ![Old start screen](screenshots/before/empty.png) | ![New start screen](screenshots/start.png) |
| ![Old review](screenshots/before/review.png) | ![New review](screenshots/review.png) |
| ![Old questions tab](screenshots/before/questions.png) | ![New questions drawer on a tablet](screenshots/tablet-questions.png) |
| <img src="screenshots/before/mobile-dark.png" alt="Old review on a phone" width="260"> | <img src="screenshots/phone-alerts-dark.png" alt="New alerts on a phone" width="260"> |

More: [splitting a conversation](screenshots/conversation.png), [scope alerts](screenshots/alerts-dark.png), [plans](screenshots/plans.png), ["Check this"](screenshots/check-this.png). The last one shows a hand-written example answer, not one from an AI, and says so on the screen.

## What changed

- **Three columns on a desktop:** the source, the review, and the outputs. What the client said and what you will send are both visible while you review.
- **Two columns and a drawer on a tablet, three tabs on a phone.** Same content, same order.
- **The tool comes first.** The start screen is the input, not a sales page.
- **One colour for actions.** Green, amber and red mean Confirmed, Unclear and Missing (and Added, Changed and Removed), and are never the only sign: each has a word or an icon.

## System

All values are tokens in `app/globals.css`. Tailwind's own colours, sizes and radii are switched off, so nothing else can creep in.

| | |
|---|---|
| Type | Newsreader (serif) for the client's words, Geist Sans for everything BriefReady says, Geist Mono for line numbers and counts. Sizes 12, 13, 14, 16, 20, 28, 40 |
| Shape | 8 px cards, 6 px buttons and inputs, round chips, 1 px borders. Shadows only on things that float |
| Spacing | A 4 px grid |
| Motion | 120, 220 and 420 ms, plus one spring for things that change place. It shows what just changed: a card moves to its new group, an old value is crossed out. Off when the system asks for reduced motion, or with **Reduce motion** in the shortcuts window. No animation library: `lib/motion.ts` and `components/ui/flip.tsx` use the browser's own |
| Components | `components/ui/`: button, field, switch, segmented control, tabs, badge, card, dialog and drawer, popover, tooltip, menu, skeleton, empty state, key hint |

Deliberately absent: gradients, glass effects, emoji as icons, stock pictures, marketing sections, and a second accent colour.

## Checks

- Every text and background pair is tested for WCAG AA contrast in both themes (`tests/unit/design-tokens.test.ts`).
- axe finds no serious problem on any screen, in either theme (`tests/e2e/shell.spec.ts`).
- Nothing runs off the side at 320, 390, 1024 or 1440 px, and the page does not jump while it loads.
- Lighthouse scores are in [TESTING.md](TESTING.md).
