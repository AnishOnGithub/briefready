import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readEvalSummary, type EvalSummary } from "@/lib/eval-summary";
import { proofLine } from "@/lib/proof";
import { loadFixtures } from "@/scripts/fixtures";

const base: EvalSummary = { written: 47, real: 0, confirmedWithoutQuote: 0, aiReviewed: 47, aiFeatures: { found: 111, of: 111 } };

describe("the proof line", () => {
  it("says what was tested, and on what kind of requests", () => {
    expect(proofLine(base)).toBe("Tested on 47 written requests: 0 confirmed points without a quote · AI review found 100% of features");
  });
  it("never rounds up, and says when the AI saw only some of them", () => {
    expect(proofLine({ ...base, written: 54, aiFeatures: { found: 110, of: 111 } })).toBe("Tested on 54 written requests: 0 confirmed points without a quote · AI review found 99% of features in the 47 it was run on");
  });
  it("does not hide a bad result, and leaves the AI out when there is none", () => {
    expect(proofLine({ ...base, confirmedWithoutQuote: 1, aiReviewed: 0, aiFeatures: { found: 0, of: 0 } })).toBe("Tested on 47 written requests: 1 confirmed point without a quote");
  });
  it("counts real requests apart from written ones", () => {
    expect(proofLine({ ...base, real: 2, aiReviewed: 49 })).toContain("Tested on 47 written requests and 2 real ones:");
  });
});

describe("the summary file", () => {
  it("matches the requests in the repository: run npm run eval after adding one", () => {
    const f = loadFixtures();
    expect(readEvalSummary()).toMatchObject({ written: f.filter((x) => x.source === "written").length, real: f.filter((x) => x.source !== "written").length, confirmedWithoutQuote: 0 });
  });
  it("is null when the file is missing, so the line is hidden", () => {
    expect(readEvalSummary(() => readFileSync("/nowhere/eval-summary.json", "utf8"))).toBeNull();
  });
});
