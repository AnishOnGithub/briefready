import { describe, expect, it } from "vitest";
import { detectVagueTerms } from "@/lib/vague-terms";

describe("detectVagueTerms", () => {
  it("finds the classic vague words with offsets and reasons", () => {
    const t = "Build a modern website quickly.";
    const hits = detectVagueTerms(t);
    expect(hits.map((h) => h.term)).toEqual(["modern", "quickly"]);
    expect(t.slice(hits[1].span.start, hits[1].span.end)).toBe("quickly");
    expect(hits[1].why).toBe("'quickly' has no date");
    expect(hits[1].category).toBe("timeline");
  });

  it("prefers the longest phrase and does not double count", () => {
    const hits = detectVagueTerms("Please deliver as soon as possible");
    expect(hits).toHaveLength(1);
    expect(hits[0].term).toBe("as soon as possible");
  });

  it("respects word boundaries", () => {
    expect(detectVagueTerms("The cleaning company")).toHaveLength(0);
    expect(detectVagueTerms("somewhere and someone")).toHaveLength(0);
  });

  it("only treats 'around' as vague before a number", () => {
    expect(detectVagueTerms("a menu around the shop")).toHaveLength(0);
    expect(detectVagueTerms("budget around £15,000")[0].term).toBe("around");
  });

  it("is case-insensitive and keeps the text as written", () => {
    expect(detectVagueTerms("ASAP please")[0].term).toBe("ASAP");
  });

  it("ignores sign-off lines like 'Best,'", () => {
    expect(detectVagueTerms("Thanks!\n\nBest,\nTom")).toHaveLength(0);
    expect(detectVagueTerms("Best wishes, Tom")).toHaveLength(0);
    expect(detectVagueTerms("We want the best booking flow")).toHaveLength(1);
  });

  it("matches multi-word terms across line breaks", () => {
    expect(detectVagueTerms("as soon\nas possible")[0].span).toEqual({ start: 0, end: 19 });
  });
});
