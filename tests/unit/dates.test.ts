import { describe, expect, it } from "vitest";
import { deadlinePhrase, extractDates } from "@/lib/dates";

const REF = new Date("2026-12-21T12:00:00Z");

describe("extractDates", () => {
  it("extracts a specific date with exact offsets", () => {
    const t = "We'd like the app live before 1 March 2027.";
    const [d] = extractDates(t, REF);
    expect(d.iso).toBe("2027-03-01");
    expect(d.specific).toBe(true);
    expect(d.relative).toBe(false);
    expect(t.slice(d.span.start, d.span.end)).toBe(d.text);
  });

  it("reads day/month order the UK way", () => {
    const [d] = extractDates("Deadline 03/02/2027", REF);
    expect(d.iso).toBe("2027-02-03");
  });

  it("flags relative dates", () => {
    const [d] = extractDates("Can we launch next Friday?", REF);
    expect(d.relative).toBe(true);
  });

  it("finds nothing in text without dates", () => {
    expect(extractDates("Build a modern website quickly", REF)).toHaveLength(0);
  });

  it("includes the deadline word in the phrase", () => {
    const t = "live before 1 March 2027";
    const [d] = extractDates(t, REF);
    expect(deadlinePhrase(t, d).quote).toBe("before 1 March 2027");
  });
});
