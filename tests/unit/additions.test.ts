import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { detectChanges } from "@/lib/scope";
import { REF_TIME } from "@/scripts/fixtures";

const today = new Date(REF_TIME);
const AGREED = "We need a 5 page website with a blog and a contact form. Budget is £2,000 and it should be live by 1 May 2027.";
const alerts = async (text: string) => detectChanges((await analyze({ text: AGREED }, { provider: null, now: () => REF_TIME })).items, { id: "m2", text }, today);
const seen = async (text: string) => (await alerts(text)).map((a) => `${a.type}${a.hedged ? " maybe" : ""}: ${a.quote}`);

describe("additions asked for as a question or a request", () => {
  it.each([
    ["Could we also add online cake ordering?", ["added: online cake ordering"]],
    ["Can you add a store finder?", ["added: store finder"]],
    ["can u pls add a recipe page", ["added: recipe page"]],
    ["We'd also like a price calculator.", ["added: price calculator"]],
    ["We’d also like to have a members area on the site.", ["added: members area"]],
    ["I would love to include a team directory.", ["added: team directory"]],
    ["Add a cookie banner too.", ["added: cookie banner"]],
    ["add a map of our branches too", ["added: map of our branches"]],
    ["One more thing: a donation counter.", ["added: donation counter"]],
    ["One more thing, we need a job board as well", ["added: job board"]],
    ["Would it be possible to add a press area?", ["added: press area"]],
    ["Can we have a photo slideshow and a store finder please?", ["added: photo slideshow", "added: store finder"]],
    ["Customers need a way to report a problem.", ["added: report a problem"]],
    ["We'd also like customers to upload a photo.", ["added: upload a photo"]],
    ["Sir recipe section bhi chahiye", ["added: recipe section"]],
    ["Would you be able to add an events board?", ["added: events board"]],
    ["Our regulars keep asking for a loyalty card.", ["added: loyalty card"]],
    ["Can you include a suggestion box where visitors can post ideas?", ["added: suggestion box"]],
    ["Maybe we could add a guest book?", ["added maybe: guest book"]],
  ])("%s", async (text, want) => expect(await seen(text)).toEqual(want));

  it("reads an addition, a new budget and a removal in one message", async () => {
    expect(await seen("Could we also add online cake ordering? And our budget is now £2,200. We don't need the contact form anymore.")).toEqual([
      "added: online cake ordering",
      "changed: £2,200",
      "removed: We don't need the contact form anymore",
    ]);
  });

  it.each([
    "Can you add me to the invoice?",
    "Could you add Priya to the group chat?",
    "Could we have a call on Monday?",
    "Can we also add the blog we talked about?",
    "We'd also like to thank you for the quick reply.",
    "We'd like to know when you start.",
    "One more thing, thank you for your patience!",
    "Could you add a bit more space around the logo?",
    "Can you add our VAT number to the invoice?",
    "Can I get an update by Friday?",
    "Could you send the contract again?",
    "What about the invoice?",
    "Please don't add anything else for now.",
    "Can we have more time to decide?",
    "We need a way to speed this up.",
    "Can we get on a call tomorrow?",
    "Could we have a slightly darker blue?",
    "Could you send me the login for the test site?",
    "Can we have a chat next week, but not on Friday?",
    "My partner is asking for an invoice.",
    "Logo bhi chahiye aapko?",
    "We'd like our staff to be happy with it.",
  ])("no alert: %s", async (text) => expect(await seen(text)).toEqual([]));

  it("leaves platforms and page counts to their own rules", async () => {
    expect((await alerts("Can we add two more pages?")).filter((a) => a.what === "feature")).toEqual([]);
    expect((await alerts("Could we also add Android?")).filter((a) => a.what === "feature")).toEqual([]);
  });
});
