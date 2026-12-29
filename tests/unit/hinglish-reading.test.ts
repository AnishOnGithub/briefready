import { describe, expect, it } from "vitest";
import { AnswerCache } from "@/lib/ai/cache";
import { analyze } from "@/lib/analyze";
import { extractFeatures } from "@/lib/features";
import { extractMoney, moneyText } from "@/lib/money";
import type { ModelOutput } from "@/lib/types";
import { fakeProvider } from "../helpers/ai";

const NOW = () => Date.parse("2026-12-29T06:00:00Z");
const read = (text: string) => analyze({ text }, { provider: null, now: NOW });
const points = async (text: string, label: string) => (await read(text)).items.filter((i) => i.label === label).map((i) => i.text);

describe("what Hinglish words must never confirm", () => {
  it("a time is not a feature", async () => {
    const app = await points("Ek app chahiye. Students login kar sake. June tak ho jaye toh accha", "confirmed");
    expect(app).toEqual(["Mobile app", "Login"]);
    expect(await points("Website banani hai. Republic Day se pehle live ho jaye", "confirmed")).toEqual(["Website"]);
  });
  it("a website the client turns down is not what is made", async () => {
    expect((await points("mujhe website nahi chahiye, sirf ek landing page chahiye", "confirmed"))[0]).toBe("Landing page");
  });
  it.each(["Website chahiye. Payment gateway chahiye, par baad mein.", "Website chahiye. chat support bhi chahiye shayad"])("“%s” leaves the feature open", async (text) => {
    const r = await read(text);
    expect(r.items.filter((i) => i.category === "features" && i.label !== "missing").map((i) => i.label)).toEqual(["unclear"]);
  });
  it("“iOS aur Android” is both", async () => expect(await points("app chahiye, iOS aur Android dono", "confirmed")).toContain("Platforms: iOS and Android"));
  it("“mobile friendly” says nothing about taste", async () => expect((await read("website mobile friendly banana hai")).vagueTerms).toEqual([]));
});

describe("amounts in Hinglish", () => {
  it.each([
    ["budget 40 hazaar tak hai", undefined, 40000, null, "up to 40 thousand"],
    ["budget 20-25 hazar", 20000, 25000, null, "20–25 thousand"],
    ["Budget 2 se 3 lakh", 200000, 300000, null, "2–3 lakh"],
    ["budget do teen lakh", 200000, 300000, null, "2–3 lakh"],
    ["Budget pachas hazaar", 50000, 50000, null, "50 thousand"],
    ["5000 rupaye de sakta hu", 5000, 5000, "INR", "5000 rupees"],
    ["बजट 50,000 रुपये है", 50000, 50000, "INR", "50,000 रुपये"],
    ["1.5 lakh se zyada nahi", undefined, 150000, null, "up to 1.5 lakh"],
    ["budget 25000 se kam", undefined, 25000, null, "up to 25000"],
    ["budget twenty five thousand pounds", 25000, 25000, "GBP", "25 thousand pounds"],
  ])("%s", (text, min, max, currency, label) => {
    const [m, ...more] = extractMoney(text);
    expect(more).toEqual([]);
    expect([m.min, m.max, m.currency, moneyText(m)]).toEqual([min, max, currency, label]);
  });
  it("keeps what an amount is for", () => expect(extractMoney("per article 800 rs")[0].raw).toBe("per article 800 rs"));
  it.each(["delivery 5 se 7 din", "budget kam hai, 10 log aayenge", "budget two hundred thousand", "please do 2 thousand things"])("“%s” holds no amount it is sure of", (text) => expect(extractMoney(text)).toEqual([]));
});

describe("dates in Hinglish", () => {
  it.each(["3 mahine mein chahiye", "kal tak chahiye", "agle hafte tak chahiye", "Republic Day se pehle chahiye", "दिवाली से पहले चाहिए"])("“website, %s” is an open deadline, not a missing one", async (text) => {
    const r = await read(`Website chahiye. ${text}`);
    expect(r.items.filter((i) => i.checklistField === "deadline").map((i) => i.label)).toEqual(["unclear"]);
  });
  it("“returns 7 din mein” is not a deadline", async () => {
    expect((await read("online store chahiye. returns 7 din mein")).items.find((i) => i.checklistField === "deadline")?.label).toBe("missing");
  });
});

describe("what people do, in Hinglish", () => {
  it.each([
    ["customer apna slot book kare", ["slot book kare"]],
    ["fees online pay ho", ["fees online pay ho"]],
    ["donation lene ka option ho", ["donation lene ka option"]],
    ["online cake order chahiye", ["online cake order"]],
    ["order ho gaya", []],
    ["30 hazaar mein ho jayega kya?", []],
  ])("%s", (text, want) => expect(extractFeatures(text).map((f) => f.quote)).toEqual(want));
  it("names them in the English order", async () => {
    const r = await read("school ke liye website, fees online pay ho, notice board ho.");
    expect(r.items.filter((i) => i.category === "features" && i.label === "confirmed").map((i) => i.text)).toEqual(["Pay fees online", "Notice board"]);
    expect(r.questions.map((q) => q.text)).toContain("Besides paying fees online and the notice board, what else should the site do?");
  });
  it("writes “logging in”", async () => {
    expect((await read("App chahiye. login chahiye")).questions.some((q) => q.text.startsWith("Besides logging in,"))).toBe(true);
  });
  it("twenty reels a month are content, an app with reels is an app", async () => {
    expect((await read("instagram ke liye 20 reels har mahine chahiye")).projectType).toBe("content");
    expect((await read("instagram jaisa app chahiye, login, chat, reels")).projectType).toBe("mobile_app");
  });
});

describe("who supplies what, in Hinglish", () => {
  it.each([
    ["photos hum denge, content aap likhna", "content_owner", "photos hum denge, content aap likhna"],
    ["Photos hum bhej denge", "content_owner", "Photos hum bhej denge"],
    ["logo hai mere paas", "brand_refs", "logo hai mere paas"],
  ])("%s", async (text, field, quote) => {
    expect((await read(`Website chahiye. ${text}.`)).items.find((i) => i.checklistField === field)).toMatchObject({ label: "confirmed", quote });
  });
  it("“logo nahi hai” confirms no logo", async () => {
    expect((await read("Website chahiye. logo nahi hai mere paas")).items.find((i) => i.checklistField === "brand_refs")?.label).not.toBe("confirmed");
  });
});

describe("the same care in an AI review", () => {
  type Item = ModelOutput["items"][number];
  const item = (over: Partial<Item>): Item => ({ ref: "i1", category: "timeline", label: "confirmed", text: "", quote: null, reason: null, checklistField: null, from: "request", ...over });
  const review = (text: string, items: Item[], questions: ModelOutput["questions"] = []) =>
    analyze({ text }, { provider: fakeProvider({ projectType: "website", summary: "", items, questions }), cache: new AnswerCache(), now: NOW });

  it("a day without a year is not a Confirmed deadline", async () => {
    const r = await review("website chahiye, 15 march tak live karna hai", [item({ text: "Live by 15 March", quote: "15 march tak live karna hai", checklistField: "deadline" })]);
    expect(r.items.find((i) => i.checklistField === "deadline")).toMatchObject({ label: "unclear", reason: expect.stringContaining("No year is given") });
  });
  it("a full date stays Confirmed", async () => {
    const r = await review("website chahiye, deadline 20 Feb 2027", [item({ text: "Deadline 20 Feb 2027", quote: "deadline 20 Feb 2027", checklistField: "deadline" })]);
    expect(r.items.find((i) => i.checklistField === "deadline")?.label).toBe("confirmed");
  });
  it("“40 hazaar” without a currency is not a Confirmed budget", async () => {
    const r = await review("website chahiye, budget 40 hazaar tak hai", [item({ category: "budget", text: "Budget up to 40,000", quote: "budget 40 hazaar tak hai", checklistField: "budget" })]);
    expect(r.items.find((i) => i.checklistField === "budget")).toMatchObject({ label: "unclear", reason: expect.stringContaining("probably ₹") });
  });
  it("asks about rounds of changes once", async () => {
    const r = await review("20 reels har mahine chahiye", [item({ ref: "i1", category: "deliverables", text: "20 reels", quote: "20 reels" })], [{ priority: 2, text: "How many revision rounds are included for each reel?", resolves: ["i1"] }]);
    expect(r.questions.filter((q) => /rounds/.test(q.text)).length).toBeLessThanOrEqual(1);
  });
  it("writes “A kirana app”", async () => {
    const r = await review("ek kirana app chahiye", [item({ category: "deliverables", text: "An ek kirana app", quote: "ek kirana app" })]);
    expect(r.items[0].text).toBe("A kirana app");
  });
});
