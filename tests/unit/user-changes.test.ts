import { describe, expect, it } from "vitest";
import { briefText, buildBrief, BY_YOU, confirmedByUser } from "@/lib/brief";
import type { ReviewItem } from "@/lib/types";

const base: ReviewItem = { id: "m-1", category: "budget", label: "confirmed", text: "Budget: £3,000", quote: "£3,000", source: "model", checklistField: "budget" };

describe("points the user confirmed are never passed off as the client's words", () => {
  it("a point confirmed from the client's quote is not marked", () => {
    expect(confirmedByUser(base)).toBe(false);
    expect(briefText(base)).toBe("Budget: £3,000");
  });

  it("a Missing point the user moved to Confirmed is marked 'confirmed by you'", () => {
    const moved: ReviewItem = { ...base, label: "confirmed", changedFrom: { label: "missing", text: "Budget" } };
    expect(confirmedByUser(moved)).toBe(true);
    expect(briefText(moved)).toBe(`Budget: £3,000 ${BY_YOU}`);
    const brief = buildBrief([moved], "website");
    const row = brief.sections.find((s) => s.category === "budget")!.rows[0];
    expect(row.values).toEqual([`Budget: £3,000 ${BY_YOU}`]);
  });

  it("points the user added and confirmed are marked; a text edit alone is not", () => {
    expect(confirmedByUser({ ...base, source: "user", quote: undefined })).toBe(true);
    expect(confirmedByUser({ ...base, text: "Budget: £3,000 + VAT", changedFrom: { label: "confirmed", text: "Budget: £3,000" } })).toBe(false);
  });
});
