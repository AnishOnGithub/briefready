import { describe, expect, it } from "vitest";
import { analyze } from "@/lib/analyze";
import { moneyIn, moneyLabel } from "@/lib/currency";
import { applyAlert, changeRequestNote, detectChanges } from "@/lib/scope";

const NOW = Date.parse("2026-12-29T06:00:00Z");
const review = (text: string) => analyze({ text }, { provider: null, now: () => NOW });

describe("amounts as written in alerts and notes", () => {
  it.each([
    ["50-60k tak", "INR", "₹50,000–60,000"],
    ["50-60k tak", null, "50–60k"],
    ["80k tak", "INR", "up to ₹80,000"],
    ["2-3 lakh", "INR", "₹2–3 lakh"],
    ["under 1L", "INR", "up to ₹1 lakh"],
    ["1.2 crore", "INR", "₹1.2 crore"],
    ["£1,800", "GBP", "£1,800"],
    ["$2k", "USD", "$2,000"],
    ["around £15k", "GBP", "around £15,000"],
    ["£1,000 per month", "GBP", "£1,000 per month"],
  ] as const)("%s (%s) → %s", (raw, currency, label) => expect(moneyLabel(moneyIn(raw)!, currency)).toBe(label));

  const change = async (agreed: string, later: string) => {
    const { items } = await review(agreed);
    const [alert] = detectChanges(items, { id: "m2", text: later }, new Date(NOW));
    return { items, alert };
  };

  it("the reported message: no filler words, and the client's own words stay as the quote", async () => {
    const { items, alert } = await change("bhai ek ecommerce site chahiye. budget 50-60k tak.", "bhai budget ab 80k kar dete hain");
    expect(alert).toMatchObject({ before: "50–60k", after: "80k", quote: "80k" });
    expect(changeRequestNote([alert], 1)).toContain("- Budget: 50–60k → 80k");
    // Taken over, it is still a figure without a currency.
    expect(applyAlert(items, alert, "online_store").find((i) => i.checklistField === "budget")).toMatchObject({ label: "unclear", text: "Budget: 80k", reason: "Currency not stated" });
  });

  it("with a currency on one side, both show it", async () => {
    const { items, alert } = await change("ek ecommerce site chahiye. budget ₹50-60k tak.", "budget ab 80k kar dete hain");
    expect(alert).toMatchObject({ before: "₹50,000–60,000", after: "₹80,000" });
    expect(applyAlert(items, alert, "online_store").find((i) => i.checklistField === "budget")).toMatchObject({ label: "confirmed", text: "Budget: ₹80,000" });
  });
});
