# Limitations

## Quality

- **The AI review finds more features than the rules, and labels slightly worse.** In 54 live reviews it found 124 of 125 stated features and gave the right label for 95% of topics, against 98% for the rules. Its commonest mistake now is calling something Confirmed that is only partly settled, such as "live before March 15" with no year.
- **Unclear is the AI's weakest label.** Of 77 points that should be Unclear, it said Confirmed for 14, most often a deadline or a wish about the look.
- **"Check this" catches some mistakes, not most.** Over 54 live reviews it marked 10 of the 29 wrong labels (34%). A point without the flag can still be wrong.
- **One answer per request was measured.** The AI answers differently each time.
- **No real client request has been tested yet.** All test data was written for this project, and the rules were improved while looking at most of it. Expect lower scores on real messages. On requests held back from tuning, the rules found 71% of the features.
- **Online stores are new.** On the six requests written before the store rules, the first run labelled 85% of topics correctly and found 9 of 13 features. Those misses are fixed, but new wording will bring new ones. A marketplace with many sellers, or a mix of shop and app, may get the wrong type: change it under the results.
- **The check for "not a project request" can be wrong.** It is a set of rules that looks for a project word, a feature, a budget or a date. A real request with none of them gets the notice, so **Analyse anyway** is always there. Junk that names a website gets a normal review.
- **The quick check misses unusual wording.** It says Missing or Unclear when it is not sure.
- **Scope alerts come from rules alone.** They cover added and removed features and changes to the deadline, budget, page count and platforms. A change of tone, content or responsibility raises no alert. Read the message as well.
- **A scope alert can be missing or wrong.** The first time the current kind of rules met six new conversations, they found 8 of 9 changes and raised 6 false alarms. Those are fixed, but new wording will bring new ones. An addition that shares a word with an agreed feature can be taken for a repeat.
- **A slightly wrong AI quote is matched to the closest passage.** The words shown are always the client's, but the title above them is the AI's. Such points say "Check this".
- **An invented fact that is in the text passes the quote check.** The app cannot know that a client did not mean what they wrote.

- **Short answers are matched by the question or its number.** "Yes" to a question about two topics leaves both Unclear, and so does a bare number once the list of questions has changed.

## Language

- English, with day-first dates (`03/04/27` is 3 April). A date without a year gets the next one that comes, marked "(year assumed)". Common Hinglish phrases are understood: deadlines ("diwali se pehle", "3 mahine mein"), budgets ("50-60k tak", "2 se 3 lakh", "pachas hazaar"), features ("chahiye", "add karna hai", "fees online pay ho") and removals ("ki zarurat nahi", "nahi chahiye", "hata do", "mat daalo", "skip kar do"). Other wording is missed, for example a removal with the verb first ("nahi chahiye blog"), a swap ("photo gallery ki jagah video gallery"), and a date moved without naming the new one ("deadline 10 din aage badha do").
- **What the client does themselves is read only when said plainly**: “We will handle SEO ourselves”, “hosting is on our side”, “maintenance not needed”, “content hum khud likhenge”. With a “maybe”, an “if”, a question, or a request for the same thing elsewhere in the text, the topic stays Unclear. It works for topics someone can take over or leave out, such as SEO, hosting, maintenance, content, photos, shipping or data entry, not for the budget, the deadline or the main goal. “We will handle hosting” also settles the question about the domain, which shares a checklist topic with it.
- **The AI review calls a bare name Unclear only for certain topics**: those a client can also take over or leave out, such as SEO, hosting, maintenance and content. “Also SEO and hosting” is Unclear there. A quote that says anything more, such as “SEO for Pune”, keeps the label the AI gave it.
- Hindi in its own script is accepted without errors. The quick check reads the project type, an amount in रुपये and Diwali or Holi from it, and most other topics come out as Missing. The full AI review reads it.

## Conversations

- Up to 40 messages and 20,000 characters.
- Who wrote what is a guess for WhatsApp and email. Check it before analysing.
- Images, voice notes and attachments are not read.
- An email chain with interleaved replies, or an unusual quoting style, may need splitting by hand.

## Limits of the app

- **One project at a time, in one tab.** Closing the tab loses the review, the versions and the alerts, unless **Keep my reviews on this device** is on. It is off by default.
- **Preview access ends as a default on 31 December 2026.** From 1 January 2027 a new visitor gets 3 AI reviews a day until they switch it on, which stays free.
- "Agreed" is your own note. The client does not sign anything.
- **Names are not masked,** only emails and phone numbers.
- The plan limit is a count in the browser and is easy to reset. It is a demo.
- The limit of 10 requests a minute and the answer cache live in each server instance, so they protect against accidents, not abuse.
- The free Gemini tier has its own limits. When they are reached, reviews are rule-based until they reset.
- An AI call that takes the full 35 seconds leaves no time for a second try.
- Scope risk is a rule of thumb. Its thresholds are the author's judgement, tried on ten written requests, not measured on real projects.
- A read-only link can't be taken back, and can be changed by whoever holds it: it is for reading, not proof of what was agreed.
- Uploads: no text recognition for scans, and the columns of a PDF may come out in the wrong order. That is why the text is shown for checking first.
- **A budget's currency is a guess when rupees are suggested**, so it is always asked. "3 lakh" in plain English gets no suggestion: it could be taka or Pakistani rupees.
- **At most eight questions.** When more is open, the least important questions are left out. Their topics still say "To be confirmed" in the brief.
- Print was checked in Chromium only, and the automated browser tests run in Chromium only.
