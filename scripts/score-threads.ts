import { analyze } from "../lib/analyze";
import { detectChanges, pageCount } from "../lib/scope";
import { extractDates } from "../lib/dates";
import { extractMoney } from "../lib/money";
import { parseThread } from "../lib/thread";
import type { ScopeAlert } from "../lib/types";
import { REF_TIME, type ThreadFixture } from "./fixtures";
import { covers } from "./score";

export interface ThreadScore {
  id: string;
  authorsOk: boolean;
  expected: ThreadFixture["expected"]["changes"];
  alerts: ScopeAlert[];
  /** Alerts that match a labelled change, with the change and whether quote and values are right. */
  matched: Array<{ alert: ScopeAlert; quoteOk: boolean; valuesOk: boolean }>;
}

const value = (what: string, s: string | undefined) => {
  if (s === undefined) return undefined;
  if (what === "deadline") return extractDates(s, new Date(REF_TIME))[0]?.iso ?? s;
  if (what === "budget") return String(extractMoney(`budget ${s}`)[0]?.max ?? s);
  if (what === "pages") return String(pageCount(s) ?? s);
  if (what === "platforms") return s.toLowerCase().replace("iphone", "ios").split(/ and |, /).sort().join(", ");
  return s;
};

/** Agree the brief after the labelled number of messages, then read the rest one by one, as the app does. */
export async function scoreThread(t: ThreadFixture): Promise<ThreadScore> {
  const { messages } = parseThread(t.text, t.me);
  const authorsOk = messages.map((m) => m.author).join() === t.expected.authors.join();
  const agreed = messages.slice(0, t.expected.agreeAfter);
  const alerts: ScopeAlert[] = [];
  if (agreed.some((m) => m.author === "client")) {
    const review = await analyze({ text: "", messages: agreed, projectType: t.projectType }, { provider: null, now: () => REF_TIME });
    messages.slice(t.expected.agreeAfter).forEach((m, i, later) => {
      if (m.author === "client") alerts.push(...detectChanges(review.items, m, new Date(REF_TIME), [...agreed, ...later][agreed.length + i - 1]?.author === "me" ? [...agreed, ...later][agreed.length + i - 1].text : ""));
    });
  }
  const left = [...t.expected.changes];
  const matched: ThreadScore["matched"] = [];
  for (const a of alerts) {
    const text = messages.find((m) => m.id === a.messageId)!.text;
    const same = left.filter((c) => c.type === a.type && c.what === a.what && messages[c.message]?.id === a.messageId);
    const hit = same.find((c) => covers(text, c.quote, a.span)) ?? (a.what === "feature" ? undefined : same[0]);
    if (!hit) continue;
    left.splice(left.indexOf(hit), 1);
    matched.push({
      alert: a,
      quoteOk: covers(text, hit.quote, a.span) && Boolean(hit.hedged) === Boolean(a.hedged),
      valuesOk: (hit.before === undefined || value(a.what, a.before) === hit.before) && (hit.after === undefined || value(a.what, a.after) === hit.after),
    });
  }
  return { id: t.id, authorsOk, expected: t.expected.changes, alerts, matched };
}
