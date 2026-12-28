# Features

What BriefReady does and where to find it. Everything is open during the preview; **Pro** marks what would be paid later.

## Start screen

| Feature | How |
|---|---|
| **Preview access** | On by default until 31 December 2026, so a new visitor has no daily limit on AI reviews. The switch stays visible. Off, it shows the Free plan: 3 AI reviews a day, counted in this browser |
| **Quick check** (Free) | Rules read the text in your browser. Nothing is sent. Works offline once the page is open |
| **Full AI review** (Pro) | Gemini reads the text, and the rules check its work. Off, with the reason, when the server has no key or the AI is not offered in your country |
| **Single message** | Up to 8,000 characters. Vague words are listed as you type |
| **Conversation** (Pro) | Up to 40 messages and 20,000 characters: a WhatsApp export, an email chain, or lines starting with a name |
| **Correct the split** | Say which person you are, mark a message as Client or Me, split it, or merge it into the one above |
| **Upload file** | `.txt`, `.md`, `.docx` or `.pdf`, up to 2 MB. It is read in your browser and its text is put in the box, after anything already there, for you to check. A scanned PDF has no text to read, and the app says so |
| **Mask emails & phone numbers** | On by default. They are replaced before the text leaves the browser |
| **Samples** | Three requests and one conversation |
| **Example** | On wider screens, a short request is marked up beside the headline, from what the rules really return. **Replay** shows it again and **Try this example** puts it in the box |
| **See what's new in Round 3** | A four-step tour that runs the real review on a sample conversation, agrees the brief and checks a new message. You press Next; Exit brings your own work back |
| **Not a project request?** | Text with no sign of a project gets a notice instead of a page of Missing points. **Analyse anyway** goes ahead |

## Review

| Feature | How |
|---|---|
| **Labels** | *Confirmed*: stated clearly. *Unclear*: mentioned, but too vague to price. *Missing*: not mentioned |
| **Budget without a currency** | "Budget 60000" or "50-60k tak" is Unclear, "Currency not stated", in both kinds of review. Rupees are suggested where lakh, crore or k stands among Hindi or Hinglish words, and still asked about: "Is that ₹50,000–60,000, or another currency?" A currency named anywhere in the exchange settles it |
| **Quotes** | Every Confirmed and Unclear point shows the client's words. Hover it to see them in the source, or click a highlight to jump to its point. A Confirmed point always has a quote that was found in the text |
| **Questions to send** | The three most urgent questions next to the request, with **Copy as message** and links to all questions and the draft brief |
| **Readiness** | Whether you can quote yet and how many points block the quote. With nothing blocking but more than two details open it says "Enough for a rough quote" |
| **Scope risk** | One line, such as "Scope risk: high · 5 warning signs", that opens to the list: a clone request ("like Amazon"), "quick" or "should be easy", unlimited changes, work for exposure, a rush, a festival or ASAP deadline with no budget, many features for little money, no budget and no deadline, or more Unclear points than Confirmed. Low is 0–1 signs, medium 2, high 3 or more. It is advice from fixed rules for you only: it blocks nothing and is in no export. The amounts that count as low are the author's own judgement, in `lib/risk-config.ts` |
| **How it was tested** | A line under the results with the numbers of the last eval, linked to the full results |
| **Assumed years** | "15 March" becomes "15 March 2027 (year assumed)" until the client confirms it |
| **Check this** (Pro) | On an AI review, points where the AI and the rules disagree, or where the label does not fit the words. Hover, focus or press it for the reason, then keep the label or change it |
| **Timeline** | In a conversation, the client's latest answer wins and the earlier ones stay visible: "ASAP" (message 1) → "15 March" (message 4) |
| **Your changes** | Edit, relabel, delete (with **Undo**), add, reset. They survive a new analysis, a merged reply and a refresh. What you confirm yourself appears in the brief as "(confirmed by you)" |
| **Fill in the brief** | Select a "To be confirmed" field or an unclear value in the Brief tab and type what was agreed. It becomes a Confirmed point marked "Added by you", and nothing about that topic is asked any more. Delete the point to undo it |
| **Contract basics** | Every checklist asks for the advance and payment schedule (it blocks the quote), the number of revision rounds, and who owns the final and source files |
| **Project type** | Website, online store, mobile app, web app, branding, content or other. It decides the checklist, and you can change it |
| **Client replied?** | Paste the answer. Points it settles become Confirmed, quoted from the reply. Answers may stand under our questions or carry only their number ("1. Home, Shop and Contact"). A new deadline or budget replaces the old one, which stays visible. Another reply is added to the ones before it |

## Outputs

| Tab | What you get |
|---|---|
| **Brief** | Built from Confirmed points. Unclear points are shown with what to confirm ("50–60k · to confirm: the currency"). Only what the client never mentioned says "To be confirmed" |
| **Out of scope** (last section of the brief) | Things clients often assume are included, by project type, such as photography or domain renewal. What the client did mention is left out. The AI review can add up to three, tagged "AI suggestion". One that repeats a topic of the checklist, such as shipping or GST for a store, is left out. Mark each one **Not included**, **Included** (it becomes a deliverable "added by you") or take it off the list. Undecided ones are exported as a question: "To confirm: is SEO beyond the basic setup included?" |
| **Checklist** | Confirmed deliverables and features, to tick off |
| **Questions** | At most eight, most urgent first, each linked to the points it settles. Two topics share a question only when they belong together, such as delivery and returns. What does not fit in eight stays in the brief as "To be confirmed". **Copy as message** adds a greeting and a sign-off, friendly or formal |
| **Versions** | Every version you marked as agreed, with what was added, changed and removed |
| **Alerts** (Pro) | What later messages change about the agreed brief |

**Copy all**, **Download .md** and **Print or save as PDF** are in the toolbar.

**Your details** (in the menu) puts your name, business, email or phone, website and logo (PNG or SVG, up to 200 KB) in the header and footer of the printed brief and the .md download. **Client name**, above the brief, adds "Prepared for …" and the date. Print is A4 with the footer on every page, and holds nothing of the app itself. With no details set, both stay as plain as before. What you copy is always the brief alone. With a business or your name set, "(added by you)" reads "(added by Rao Studio)" there, because the reader is your client.

**Share read-only brief** (in Export) makes a link that carries the brief itself after the `#`, compressed. Browsers never send that part, so it reaches no server and is stored nowhere. A sent link can't be taken back.

- You are told first that anyone with the link can read it. The original request and the quotes are left out unless you tick them. An unclear value still shows the client's own word, as in the brief.
- The client sees the brief, answers the open questions and presses **Copy my answers**, then pastes them into an email or chat. Nothing typed there is saved or sent.
- Paste the answers into **Client replied?** as they are: our questions are taken out before the reply is read.
- Over about 2,000 characters the app says so and offers **Copy brief** instead.

## After the agreement

1. **Mark brief as agreed** saves version 1 in this tab. It needs at least one Confirmed point.
2. Paste each new client message under **New client message?**
3. An alert shows the client's words, the value before and after, and what it means for your quote:

| Alert | Example |
|---|---|
| Added | "Can you also add an online shop?" |
| Added, not decided | "Maybe a photo gallery" |
| Changed | Deadline 15 March 2027 → 1 March 2027. Budget ₹50,000–60,000 → ₹80,000, or 50–60k → 80k when nobody named a currency. Also pages and platforms |
| Removed | "We don't need the contact form", "drop the blog", "admin panel ki zarurat nahi hai", "blog hata do" |

4. Put each change into the brief or dismiss it. Repeating an agreed point raises no alert, and nor does anything you wrote yourself.
5. **Copy change-request note** gives you a short, polite message that lists the changes.
6. Agree again to save version 2.

## My checklist

Your own standard points, in the menu: a title, a short question, the project types it applies to, the section of the brief and whether it blocks the quote.

- Every matching review gets those that are switched on, tagged **Your checklist**, with their question and a row in the brief. They come first among questions of the same weight.
- A title that a built-in topic already covers ("Budget", "Revision rounds") is not added twice.
- If the client's text names the topic, the point is Unclear with their words. It is never Confirmed until you say so.
- Three examples come with it, switched off, to switch on, edit or delete.
- **Export** and **Import** move the list between devices as a small JSON file. Up to 30 points, kept in this browser.

## Recent reviews

Off by default. Switch on **Keep my reviews on this device** in the menu, and each review (request, points, edits, versions, alerts) is saved in this browser as you work.

- **Recent reviews**, from the clock in the header or the menu, lists up to 20: title, date, share confirmed and open alerts. Open, rename, delete, or delete all. The 21st pushes out the oldest.
- Another client's request is a review of its own. Editing the same request, or merging a reply, stays in the same one.
- Masked emails and phone numbers are masked in storage too.
- Switching it off asks whether to delete what is saved.
- If the browser's storage is full or blocked, the app says so once and carries on without saving.

## Everywhere

Light and dark themes, phone, tablet and desktop layouts, full keyboard use (press **?** for the shortcuts), and no motion if your system asks for less or you switch on **Reduce motion** in the shortcuts window.
