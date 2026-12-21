import { describe, expect, it } from "vitest";
import { dedupeItems, mergeChecklist } from "@/lib/merge";
import { getChecklist } from "@/lib/checklists";
import type { ReviewItem } from "@/lib/types";

const it_ = (o: Partial<ReviewItem>): ReviewItem => ({ id: "x", category: "deliverables", label: "confirmed", text: "t", source: "model", ...o });

describe("mergeChecklist", () => {
  it("adds every uncovered field as Missing", () => {
    const out = mergeChecklist([], "website");
    expect(out.map((i) => i.checklistField)).toEqual(getChecklist("website").map((f) => f.key));
    expect(out.every((i) => i.label === "missing" && i.source === "checklist")).toBe(true);
  });

  it("does not add Missing for a field covered by a Confirmed or Unclear item", () => {
    const out = mergeChecklist(
      [it_({ id: "a", category: "timeline", label: "confirmed", text: "Live before 1 March 2027", checklistField: "deadline" }),
       it_({ id: "b", category: "budget", label: "unclear", text: "Budget around £15k" })],
      "website",
    );
    expect(out.find((i) => i.checklistField === "deadline" && i.label === "missing")).toBeUndefined();
    expect(out.find((i) => i.id === "c-budget")).toBeUndefined();
  });

  it("does not let a keyword in another category cover a field", () => {
    const out = mergeChecklist([it_({ category: "features", text: "Booking managed by staff before class" })], "website");
    expect(out.find((i) => i.id === "c-deadline")).toBeDefined();
  });

  it("de-duplicates against model-found Missing items for the same field", () => {
    const out = mergeChecklist([it_({ id: "m", label: "missing", category: "budget", text: "No budget given", checklistField: "budget" })], "website");
    expect(out.filter((i) => i.checklistField === "budget")).toHaveLength(1);
    expect(out.find((i) => i.checklistField === "budget")!.id).toBe("m");
  });

  it("re-runs for a new project type and drops the old type's checklist items", () => {
    const web = mergeChecklist([], "website");
    const brand = mergeChecklist(web, "design_branding");
    expect(brand.find((i) => i.checklistField === "hosting_domain")).toBeUndefined();
    expect(brand.find((i) => i.checklistField === "assets")).toBeDefined();
  });

  it("never re-adds a field the user deleted", () => {
    const out = mergeChecklist([], "website", new Set(["seo"]));
    expect(out.find((i) => i.checklistField === "seo")).toBeUndefined();
  });
});

describe("dedupeItems", () => {
  it("removes same label/category/text duplicates", () => {
    expect(dedupeItems([it_({ id: "a", text: "A website" }), it_({ id: "b", text: "a website." })])).toHaveLength(1);
  });
});
