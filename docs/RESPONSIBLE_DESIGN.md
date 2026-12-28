# Responsible design

BriefReady reads other people's messages and influences what a freelancer promises and charges. These are the rules it follows.

## It never presents a guess as a fact

- A point is Confirmed only if its quote is found in the client's words. Code checks this, not the AI, and the eval fails if one slips through.
- The brief states Confirmed points only. An Unclear point is shown with what is still to be confirmed, and a topic nobody mentioned says "To be confirmed".
- What the user confirms is marked "(confirmed by you)", and what the user fills in is marked "(added by you)", so it is not passed off as the client's words.
- In a conversation the freelancer's own messages are never evidence.
- When the AI and the rules disagree, the point says so. The app does not quietly pick a side.

## The person decides

- Every label can be changed, and the user's changes win over a new analysis.
- Scope alerts are suggestions: nothing enters the brief until it is accepted.
- The app never contacts the client. Messages are copied, read and sent by the user.
- The change-request note is neutral. It lists what changed and asks whether that is right; it does not accuse or pressure.

## Privacy

- The quick check sends nothing. The choice is remembered, so a private choice stays private.
- The screen says before the text is sent that Google may use free-tier text to improve its products and that people may read it, and asks users not to paste confidential details.
- Emails and phone numbers are masked by default. Names, addresses and company details are not, and the user should remove those.
- There is no database, account or tracking. Logs hold lengths, timings and error codes, never text.
- The client whose message is pasted has not been asked. Freelancers should treat it as they would treat forwarding it, and follow their contract and local law.

## Honest about money and quality

- The plans say that payments are not switched on. There is no card form, countdown or fake discount, and reaching the daily limit never blocks a review.
- Test data is labelled as written for the project. Hand-written answers are never counted as AI accuracy, and the two are reported on separate lines.

## Misuse and mistakes

- A pasted message may contain instructions to an AI. It is wrapped as data, fake tags are removed, and the rules skip such lines. An invented amount that is really in the text still passes the quote check, so users should read the message themselves.
- Pasted text is always shown as text, never run as HTML.
- A review can miss things. The footer says that every review is a draft.

## Access

- Works by keyboard and with a screen reader, in both themes, from 320 px wide. Meaning never depends on colour alone.
- The language is plain, and errors say what happened and what to do next.
- It reads English, with a little Hinglish. Other languages get a weaker review: see [LIMITATIONS.md](LIMITATIONS.md).
