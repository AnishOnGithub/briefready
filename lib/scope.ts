import { extractAdditions } from "./additions";
import { findField } from "./checklists";
import { currencyNamed, moneyIn, moneyLabel, NO_CURRENCY } from "./currency";
import { dateText, extractDates, longDate, type DateHit } from "./dates";
import { extractFeatures, extractPages, extractPlatforms, sentenceAround, type FeatureKey } from "./features";
import { mergeChecklist } from "./merge";
import { extractMoney, type MoneyHit } from "./money";
import { hinglishRemovals } from "./removals";
import { maskAiOrders } from "./rules";
import type { Category, ProjectType, ReviewItem, ScopeAlert, Span } from "./types";

/**
 * What a client message changes about a brief that was already agreed. Rules only: every value is
 * read by the same parsers as the review and compared with the agreed one, so a repeated point is
 * not a change, and nothing is sent to an AI.
 */

const GENERIC: ReadonlySet<FeatureKey> = new Set(["other", "admin", "upload", "export", "search", "contact_form", "tracking"]);
const FILLER = new Set("a an the our my your their to and or of for on in with by at from is be can able also please add need want would like online see view get have should must customers people users members clients patients students they we i you it so that this one some any more now new all each".split(" "));
const words = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length > 1 && !FILLER.has(w))
      .map((w) => w.replace(/(?:ies)$/, "y").replace(/(?<!s)s$/, "").replace(/(?:ing|ment)$/, "")),
  );
const alike = (a: string, b: string) => {
  const [x, y] = [words(a), words(b)];
  const shared = [...x].filter((w) => y.has(w)).length;
  return shared > 0 && shared >= Math.min(x.size, y.size) / 2;
};

const isFeature = (i: ReviewItem) => i.category === "features" || i.checklistField === "features" || i.checklistField === "core_features" || Boolean(i.feature);
const said = (i: ReviewItem) => (i.changedFrom ? i.text : (i.quote ?? i.text));

function matchFeature(agreed: ReviewItem[], key: FeatureKey | undefined, quote: string): ReviewItem | undefined {
  const features = agreed.filter(isFeature);
  return (
    // "Track their order" shares a word with "online order", but following an order is new work.
    features.find((i) => alike(`${said(i)} ${i.text}`, quote) && !(key === "tracking" && (i.feature ?? extractFeatures(said(i))[0]?.key) === "ordering")) ??
    features.find((i) => {
      if (!key || GENERIC.has(key)) return false;
      return (i.feature ?? extractFeatures(said(i))[0]?.key) === key;
    })
  );
}

/* ---------- values ---------- */

const PLATFORM = (s: string) => [...new Set([.../\bboth\b/i.test(s) ? ["ios", "android"] : [], ...(/\b(?:ios|iphones?|ipads?|apple)\b/i.test(s) ? ["ios"] : []), ...(/\bandroid\b/i.test(s) ? ["android"] : [])])].sort();
const PLATFORM_NAME: Record<string, string> = { ios: "iPhone", android: "Android" };
const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
export function pageCount(s: string): number | undefined {
  if (/\b(?:one|single)[- ]pager?\b/i.test(s)) return 1;
  const m = s.match(/\b(\d{1,3}|[a-z]+)[ -](?:[a-z]+ )?pages?\b/i)?.[1].toLowerCase();
  if (!m) return undefined;
  const n = /^\d/.test(m) ? Number(m) : NUMBER_WORDS.indexOf(m);
  return n > 0 ? n : undefined;
}
const amount = (m: MoneyHit) => String(m.max ?? m.min ?? "");
const sameMoney = (a: MoneyHit, b: MoneyHit) => amount(a) === amount(b) && (a.min === b.min || a.min === undefined || b.min === undefined) && (!a.currency || !b.currency || a.currency === b.currency);

/* ---------- which amounts and dates are about this project ---------- */

const ABOUT_BUDGET = /\b(?:budget\w*|spend\w*|afford|go (?:up |down )?to|stretch|can (?:do|pay|manage)|pay you|cap|price|cost|mein (?:ho|kar|bana)\w*|me ho\b)\b/i;
const SOMEONE_ELSE = /\b(?:cousin|friend|brother|sister|neighbou?r|competitor|someone|other (?:quote|agency|studio)|another (?:quote|agency|studio)|last (?:year|time)|paid|charged)\b/i;
const ABOUT_DEADLINE = /\b(?:live|launch\w*|ready|deadline|need(?:ed|s)?|done|finish\w*|deliver\w*|by|before|no later than|mov(?:e|ed|ing)|instead|tak|chahiye|go-?live|date|online|up)\b/i;
const NOT_A_DEADLINE = /\b(?:away|holiday|vacation|travel\w*|out of (?:the )?office|meeting|call|invoice|deposit|opened|founded|born)\b|\b(?:i|we)(?:['’]ll| will| can) (?:sign|pay|send|get back|reply|confirm|call|let you know)\b/i;
const ASKED_BUDGET = /\b(?:budget|spend|price range)\b/i;
const ASKED_DATE = /\b(?:when|date|deadline|by what|kab)\b/i;

const sentence = (text: string, at: Span) => {
  const s = sentenceAround(text, at.start);
  return text.slice(s.start, Math.max(s.end, at.end));
};

const EFFECT: Record<string, string> = {
  feature_added: "New feature after agreement: likely needs a revised quote",
  feature_maybe: "A possible extra, not decided: ask before you plan or price it",
  feature_removed: "Feature dropped after agreement: check whether the price changes",
  deadline_earlier: "Less time than agreed: check the plan and any rush cost",
  deadline_later: "More time than agreed: check your schedule and payment dates",
  deadline_new: "No date was agreed: check this one fits your plan",
  deadline_sooner: "The client wants it earlier, with no date: ask which date they mean",
  budget_down: "Lower budget than agreed: check what still fits",
  budget_up: "Higher budget than agreed: note what it is meant to cover",
  budget_new: "No budget was agreed: check it covers the brief",
  pages_up: "More pages than agreed: likely needs a revised quote",
  pages_down: "Fewer pages than agreed: check whether the price changes",
  platforms_up: "Another platform after agreement: likely needs a revised quote",
  platforms_down: "Fewer platforms than agreed: check whether the price changes",
};

const REMOVE = [
  /(?:\b(?:we|i)\s+)?\b(?:(?:don['’]?t|do not|won['’]?t|will not)\s+(?:actually\s+)?(?:need|want|require)|no longer (?:need|want|require))\s+([^.,;!?\n]{3,70}?)(?=\s*(?:[.,;!?\n]|$)|\s+(?:because|as|since|but)\b)/gi,
  /\b(?:(?:let['’]?s|please|we can|you can)\s+)?(?:drop|remove|skip|leave out|scrap|take out|forget about)\s+([^.,;!?\n]{3,70}?)(?=\s*(?:[.,;!?\n]|$)|\s+(?:because|as|since|but|and)\b)/gi,
];
const SOONER = /\b(?:(?:need|want|have) (?:it|this) (?:sooner|earlier|faster)|bring (?:it|the (?:launch|deadline|date)) forward|(?:sooner|earlier) than (?:planned|agreed|we said)|jaldi (?:chahiye|karna|kar do|kardo|de do|dena|banao|bana do))\b/i;

/** Alerts for one client message, in reading order. `asked` is what the user wrote just before it. */
export function detectChanges(agreed: ReviewItem[], message: { id: string; text: string }, today: Date, asked = ""): ScopeAlert[] {
  const text = maskAiOrders(message.text);
  // "Shipping: Handled by the client" is no feature: asking for it later is a change.
  const settled = agreed.filter((i) => i.label === "confirmed" && !i.owned);
  const out: ScopeAlert[] = [];
  const add = (type: ScopeAlert["type"], what: ScopeAlert["what"], span: Span, effect: string, more: Partial<ScopeAlert> = {}) =>
    out.push({ id: `${message.id}-${what}-${span.start}`, type, what, messageId: message.id, quote: message.text.slice(span.start, span.end), span, effect: EFFECT[effect], status: "open", ...more });
  const of = (field: string) => agreed.filter((i) => i.checklistField === field && i.label !== "missing");

  // Removed features. Their words are not read as anything else.
  const gone: Span[] = [];
  const dropped = [
    ...REMOVE.flatMap((re) => [...text.matchAll(re)].map((m) => ({ target: m[1].replace(/\b(?:any ?more|any longer|after all|for now)\b/gi, "").trim(), span: { start: m.index, end: m.index + m[0].length } }))),
    ...hinglishRemovals(text),
  ];
  for (const { target, span } of dropped) {
    const hit = matchFeature(settled, extractFeatures(`users can ${target}. With ${target}`)[0]?.key, target);
    gone.push(span);
    if (hit && !out.some((a) => a.itemId === hit.id)) add("removed", "feature", span, "feature_removed", { before: hit.text, itemId: hit.id });
  }
  const kept = settled.filter((i) => !out.some((a) => a.itemId === i.id));
  const isGone = (s: Span) => gone.some((g) => g.start < s.end && s.start < g.end);

  // Deadline.
  const dates = extractDates(text, today).filter((d) => d.iso && !d.anchor && !d.relative && !isGone(d.span));
  const deadline = dates.find((d) => !NOT_A_DEADLINE.test(sentence(text, d.span)) && (ABOUT_DEADLINE.test(sentence(text, d.span)) || ASKED_DATE.test(asked)));
  const oldDates = of("deadline").flatMap((i) => extractDates(said(i), today).map((d) => ({ i, d }))).filter((x): x is { i: ReviewItem; d: DateHit & { iso: string } } => Boolean(x.d.iso));
  if (deadline && !oldDates.some((o) => o.d.iso === deadline.iso)) {
    const before = oldDates.at(-1);
    const start = deadlineStart(text, deadline.span.start);
    const span = { start, end: deadline.span.end };
    if (before) add("changed", "deadline", span, deadline.iso! < before.d.iso ? "deadline_earlier" : "deadline_later", { before: longDate(before.d.iso), after: dateText(deadline), itemId: before.i.id });
    else add("added", "deadline", span, "deadline_new", { after: dateText(deadline), itemId: of("deadline")[0]?.id });
  } else if (!deadline) {
    const m = text.match(SOONER);
    if (m) add("changed", "deadline", { start: m.index!, end: m.index! + m[0].length }, "deadline_sooner", { before: oldDates.at(-1) ? longDate(oldDates.at(-1)!.d.iso) : undefined, hedged: true });
  }

  // Budget.
  const money = extractMoney(text).find((b) => !isGone(b.span) && !SOMEONE_ELSE.test(sentence(text, b.span)) && (ABOUT_BUDGET.test(sentence(text, b.span)) || ASKED_BUDGET.test(asked)));
  const oldMoney = of("budget").flatMap((i) => { const m = moneyIn(said(i)); return m ? [{ i, m }] : []; });
  if (money && !oldMoney.some((o) => sameMoney(o.m, money))) {
    const before = oldMoney.at(-1);
    // "make it 80k" after an agreed "₹50,000" means rupees. Two bare figures stay bare.
    const agreedIn = before?.m.currency ?? currencyNamed(of("budget").map((i) => `${i.text} ${said(i)}`).join("\n"));
    const after = moneyLabel(money, money.currency ?? agreedIn);
    if (before) add("changed", "budget", money.span, Number(amount(money)) < Number(amount(before.m)) ? "budget_down" : "budget_up", { before: moneyLabel(before.m, agreedIn), after, itemId: before.i.id });
    else add("added", "budget", money.span, "budget_new", { after, itemId: of("budget")[0]?.id });
  }

  // Page count.
  const pages = extractPages(text);
  const newCount = pages && pageCount(pages.quote);
  const oldPages = of("pages").flatMap((i) => { const n = pageCount(said(i)); return n ? [{ i, n }] : []; }).at(-1);
  if (pages && newCount && oldPages && oldPages.n !== newCount) add("changed", "pages", pages.span, newCount > oldPages.n ? "pages_up" : "pages_down", { before: `${oldPages.n} pages`, after: `${newCount} pages`, itemId: oldPages.i.id });

  // Platforms.
  const platforms = extractPlatforms(text);
  const oldPlatforms = of("platforms").at(-1);
  if (platforms && oldPlatforms) {
    const [was, now] = [PLATFORM(said(oldPlatforms)), PLATFORM(platforms.quote)];
    const all = [...new Set([...was, ...now])].sort();
    const name = (p: string[]) => p.map((x) => PLATFORM_NAME[x]).join(" and ");
    if (all.length > was.length) add("changed", "platforms", platforms.span, "platforms_up", { before: name(was), after: name(all), itemId: oldPlatforms.id });
  }

  // New features.
  const rest = gone.reduce((t, g) => t.slice(0, g.start) + " ".repeat(g.end - g.start) + t.slice(g.end), text);
  for (const f of additions(rest)) {
    if (matchFeature(kept, f.key, f.quote)) continue;
    add("added", "feature", f.span, f.hedged ? "feature_maybe" : "feature_added", { feature: f.key, ...(f.hedged ? { hedged: true } : {}) });
  }
  return out.sort((a, b) => a.span.start - b.span.start);
}

/** Known features, and whatever the client asks to add. Where both read the same words, the longer name wins. */
function additions(text: string): Array<{ key: FeatureKey; quote: string; span: Span; hedged: boolean }> {
  const known = extractFeatures(text);
  const asked = extractAdditions(text);
  const touches = (a: Span, b: Span) => a.start < b.end && b.start < a.end;
  const named = asked.flatMap((a) => {
    const same = known.filter((k) => touches(k.span, a.span));
    // "add a virtual tour" and "virtual tour" are the same thing.
    if (same.some((k) => k.span.end > a.span.end) || same.length > 1) return [];
    return [{ ...a, key: same[0]?.key ?? ("other" as const), hedged: a.hedged || Boolean(same[0]?.hedged) }];
  });
  const all = [...known.filter((k) => !named.some((a) => touches(k.span, a.span))), ...named];
  return all.filter((k) => {
    const from = sentenceAround(text, k.span.start).start;
    // "Could you send me the login for the staging site?" is about the work.
    if (/\b(?:send|share|give|forward|email)\s+(?:me|us)\s+(?:the|your|our|my|a copy)\b/i.test(text.slice(from, k.span.start + 1))) return false;
    // "How will the login work?", "login kaise hoga?": a question about it, not a wish for it.
    if (/^\s*(?:(?:and|also|so|ok|okay|hi)[\s,]+)*how\s+(?:will|would|does|do|is|are|did)\b/i.test(text.slice(from, k.span.start)) || /^\s+(?:page |system |wala |ka |ki )?(?:kaise|kaisa|kaisi|kab)\b/i.test(text.slice(k.span.end))) return false;
    // "A question box where students can post questions": the second half says what the first is for.
    return !(["other", "search"].includes(k.key) && all.some((a) => a.span.start >= from && a.span.end < k.span.start && /^(?:\s\w+)?\s+(?:so|where)\b[^,]*$/i.test(text.slice(a.span.end, k.span.start)) && !/\band\b/i.test(text.slice(a.span.end, k.span.start))));
  });
}

function deadlineStart(text: string, at: number): number {
  const m = text.slice(Math.max(0, at - 16), at).match(/\b(?:by|before|on|until)\s+(?:the\s+)?$/i);
  return m ? at - m[0].length : at;
}

/** Features the client takes back later in the same conversation, before anything is agreed. */
export function takenBack(items: ReviewItem[], text: string): Array<{ id: string; quote: string }> {
  return detectChanges(items, { id: "x", text }, new Date(0))
    .filter((a) => a.type === "removed" && a.itemId)
    .map((a) => ({ id: a.itemId!, quote: a.quote }));
}

/** The same change said twice needs one alert. */
export const isRepeat = (a: ScopeAlert, others: ScopeAlert[]) =>
  others.some((o) => o.status !== "dismissed" && o.what === a.what && o.type === a.type && (a.what === "feature" ? (a.itemId ? a.itemId === o.itemId : alike(a.quote, o.quote)) : a.after === o.after));

const ITEM: Record<Exclude<ScopeAlert["what"], "feature">, { category: Category; text: (a: ScopeAlert) => string }> = {
  deadline: { category: "timeline", text: (a) => a.after ?? a.quote },
  budget: { category: "budget", text: (a) => `Budget: ${a.after}` },
  pages: { category: "deliverables", text: (a) => a.after ?? a.quote },
  platforms: { category: "deliverables", text: (a) => `Platforms: ${a.after}` },
};

/** Put an accepted change into the review. The new point quotes the message; the old value stays as its history. */
export function applyAlert(items: ReviewItem[], a: ScopeAlert, type: ProjectType): ReviewItem[] {
  const base = { id: `l-${a.id}`.slice(0, 64), quote: a.quote, span: a.span, quoteVerified: true, source: "rules" as const, origin: "later" as const, messageId: a.messageId };
  let next: ReviewItem[];
  if (a.type === "removed") next = items.filter((i) => i.id !== a.itemId);
  else if (a.what === "feature") {
    const field = findField(type, "features") ? "features" : findField(type, "core_features") ? "core_features" : undefined;
    const text = a.quote.charAt(0).toUpperCase() + a.quote.slice(1);
    next = [...items, { ...base, category: "features", label: a.hedged ? "unclear" : "confirmed", text, reason: a.hedged ? "Raised after the agreement, not decided" : undefined, checklistField: field, feature: a.feature }];
  } else if (!a.after) {
    // "We need it sooner": the agreed value no longer holds, and there is no new one yet.
    next = items.map((i) => (i.id === a.itemId ? { ...i, label: "unclear", reason: `Message ${a.messageId.replace(/\D/g, "")}: “${a.quote}”. Ask for the new value` } : i));
  } else {
    const old = items.filter((i) => i.checklistField === a.what && i.label !== "missing");
    const history = [...old.flatMap((i) => i.history ?? []), ...old.map((i) => ({ quote: i.changedFrom ? i.text : (i.quote ?? i.text), messageId: i.messageId }))].slice(-20);
    next = [...items.filter((i) => i.checklistField !== a.what), { ...base, category: ITEM[a.what].category, ...(a.what === "budget" && !currencyNamed(a.after) ? { label: "unclear" as const, reason: NO_CURRENCY } : { label: "confirmed" as const }), text: ITEM[a.what].text(a), checklistField: a.what, ...(history.length ? { history } : {}) }];
  }
  return mergeChecklist(next, type);
}

const LINE: Record<ScopeAlert["what"], (a: ScopeAlert) => string> = {
  feature: (a) => (a.type === "removed" ? `Removed: ${a.before}` : `${a.hedged ? "Possible addition" : "Added"}: ${a.quote}`),
  deadline: (a) => (a.after ? `Deadline: ${a.before ? `${a.before} → ` : ""}${a.after}` : `Deadline: earlier than ${a.before ?? "planned"} (“${a.quote}”)`),
  budget: (a) => `Budget: ${a.before ? `${a.before} → ` : ""}${a.after}`,
  pages: (a) => `Pages: ${a.before} → ${a.after}`,
  platforms: (a) => `Platforms: ${a.before} → ${a.after}`,
};

/** A short, polite message to the client about what changed since the agreement. */
export function changeRequestNote(alerts: ScopeAlert[], version: number): string {
  const live = alerts.filter((a) => a.status !== "dismissed");
  const one = live.length === 1;
  return [
    "Hi,",
    "",
    `Thanks for your message. Compared with the brief we agreed (version ${version}), I see ${one ? "one change" : `${live.length} changes`}:`,
    "",
    ...live.map((a) => `- ${LINE[a.what](a)}`),
    "",
    `Before I go ahead, I’ll check what ${one ? "this means" : "these mean"} for the price and the schedule and send you an updated quote.${live.some((a) => a.hedged) ? " For the points that are not decided yet, please tell me whether you want them in this project." : ""}`,
    "",
    `Have I understood ${one ? "it" : "everything"} correctly?`,
  ].join("\n");
}
