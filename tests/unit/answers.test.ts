import { describe, expect, it } from "vitest";
import { matchAnswers, withAnswers } from "@/lib/answers";
import { carryOver } from "@/lib/carry-over";
import { answersIn, withoutOurQuestions } from "@/lib/our-words";
import { buildResult } from "@/lib/pipeline";
import { buildQuestions } from "@/lib/questions";
import { runRules } from "@/lib/rules";
import { joinReplies, NEXT_REPLY } from "@/lib/timeline";

const REQUEST = "We need a website for our pottery studio with a contact form and a blog. Something modern. Launch by 30 June 2027. Budget £3,000.";
const NOW = Date.parse("2026-12-28T12:00:00Z");
const review = (reply?: string) => buildResult({ sources: { request: REQUEST, reply }, rules: runRules(REQUEST, new Date(NOW)), mode: "rules_only", startedAt: NOW }).items;
const first = review();
const questions = buildQuestions(first, "website", []);
/** As the app does it: our own questions are not part of what the client said. */
const merge = (raw: string, changed = false) => {
  const reply = withoutOurQuestions(raw, questions.map((q) => q.text));
  return withAnswers(review(reply), matchAnswers(raw, questions, first, "website", changed), "website", { request: REQUEST, reply });
};
const topic = (items: ReturnType<typeof review>, field: string) => items.filter((i) => i.checklistField === field).map((i) => [i.label, i.text]);
const asks = (part: string) => questions.find((q) => q.text.includes(part))!.text;
const number = (part: string) => questions.findIndex((q) => q.text.includes(part)) + 1;

describe("a short answer is read with its question", () => {
  it("under the question, as pasted from a read-only link or an email", () => {
    const items = merge(`1. ${asks("Which pages")}\nHome, Shop and Contact\n\nThanks, Mina`);
    expect(topic(items, "pages")).toEqual([["confirmed", "Page list: Home, Shop and Contact"]]);
    expect(items.find((i) => i.checklistField === "pages")).toMatchObject({ quote: "Home, Shop and Contact", origin: "reply", quoteVerified: true });
  });

  it("on the same line, and by number alone", () => {
    expect(topic(merge(`${asks("Which pages")} Home and Shop`), "pages")).toEqual([["confirmed", "Page list: Home and Shop"]]);
    const items = merge(`${number("Which pages")}. Home, Shop and Contact\n${number("main thing")}. Sell more pots online\n${number("connect to any tools")}. no`);
    expect(topic(items, "pages")).toEqual([["confirmed", "Page list: Home, Shop and Contact"]]);
    expect(topic(items, "purpose")).toEqual([["confirmed", "Main goal: Sell more pots online"]]);
    expect(topic(items, "integrations")).toEqual([["confirmed", "Tools it must connect to: no"]]);
    expect(items.some((i) => i.category === "features" && /pots/.test(i.text))).toBe(false);
  });

  it("stays Unclear when the answer is open, says only yes to “which”, or covers two topics", () => {
    for (const a of ["not sure yet", "yes", "You decide", "something simple"]) expect(topic(merge(`${number("Which pages")}. ${a}`), "pages")[0][0], a).toBe("unclear");
    for (const f of ["cms", "hosting_domain"]) expect(topic(merge(`${number("update the site themselves")}. yes`), f)[0][0]).toBe("unclear");
  });

  it("a number alone is only a guess once the list may have changed", () => {
    const [page] = merge(`${number("Which pages")}. Home and Shop`, true).filter((i) => i.checklistField === "pages");
    expect(page).toMatchObject({ label: "unclear", reason: expect.stringMatching(/^Matched by its number/) });
  });

  it("an empty answer, prose with numbers and numbers out of order say nothing", () => {
    expect(topic(merge(`${asks("Which pages")}\n-`), "pages")[0][0]).toBe("missing");
    expect(answersIn("3. c\n1. a", []).numbered).toEqual([]);
    expect(answersIn("We have 3. maybe 4 people", []).numbered).toEqual([]);
  });

  it("is still there when the same texts are analysed again", () => {
    const reply = `${number("Which pages")}. Home and Shop`;
    const again = carryOver({ previous: merge(reply), next: review(reply), deleted: [], type: "website", request: REQUEST, reply });
    expect(topic(again, "pages")).toEqual([["confirmed", "Page list: Home and Shop"]]);
  });
});

describe("replies build on each other", () => {
  it("a new deadline replaces the request's, which stays as its history", () => {
    const items = review("Can we launch by 14 February 2027 instead?\nBudget is £3,000.");
    expect(topic(items, "deadline")).toEqual([["confirmed", "By 14 February 2027"]]);
    expect(items.find((i) => i.checklistField === "deadline")!.history).toEqual([{ quote: "by 30 June 2027" }]);
    expect(items.filter((i) => i.checklistField === "budget")).toHaveLength(1);
    expect(items.find((i) => i.checklistField === "budget")!.history).toBeUndefined();
  });

  it("a second reply is added to the first, and its answers win", () => {
    const both = joinReplies("Launch by 14 February 2027. Budget is £2,500.", "Actually launch by 1 March 2027.");
    expect(both).toBe(`Launch by 14 February 2027. Budget is £2,500.${NEXT_REPLY}Actually launch by 1 March 2027.`);
    const items = review(both);
    expect(topic(items, "deadline")).toEqual([["confirmed", "By 1 March 2027"]]);
    expect(topic(items, "budget")).toEqual([["confirmed", "Budget: £2,500"]]);
  });

  it("the same reply again, corrected, takes the place of the old one", () => {
    expect(joinReplies("Five pages, live by 14 February.", "Five pages, live by 14 February. Budget £2,500.")).toBe("Five pages, live by 14 February. Budget £2,500.");
    expect(joinReplies(undefined, "Five pages.")).toBe("Five pages.");
  });

  it("a hedged remark never replaces a clear answer", () => {
    expect(topic(review("Maybe we could spend around £5k."), "budget")).toContainEqual(["confirmed", "Budget: £3,000"]);
  });
});
